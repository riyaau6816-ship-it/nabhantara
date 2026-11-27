import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const GEMINI_PRIMARY_MODEL = 'gemini-4-hydrogen';
const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const MAX_JSON_BODY_BYTES = 128 * 1024;
let primaryQuotaBlockedUntil = 0;

export interface ApiRequest extends IncomingMessage {
  query?: Record<string, unknown>;
  body?: unknown;
}

export interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (body: unknown) => unknown;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class TtlCache<T> {
  private store = new Map<string, CacheEntry<T>>();
  private maxEntries: number;

  constructor(maxEntries = 200) {
    this.maxEntries = maxEntries;
  }

  get(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}

const geocodeCache = new TtlCache<unknown>(200);
const airQualityCache = new TtlCache<Record<string, unknown>>(150);
const guidanceCache = new TtlCache<Record<string, unknown>>(150);

export function applyApiHeaders(res: ApiResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'no-store');
}

export function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void {
  applyApiHeaders(res);
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const statusTarget = res.status(statusCode);
    if (typeof statusTarget?.json === 'function') {
      statusTarget.json(payload);
      return;
    }
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export function enforceMethod(req: ApiRequest, res: ApiResponse, allowed: 'GET' | 'POST'): boolean {
  const method = (req.method ?? 'GET').toUpperCase();
  if (method !== allowed) {
    res.setHeader('Allow', allowed);
    sendJson(res, 405, { error: `Method ${method} not allowed. Use ${allowed}.` });
    return false;
  }
  return true;
}

function getQueryParam(req: ApiRequest, key: string): string | undefined {
  if (req.query && Object.prototype.hasOwnProperty.call(req.query, key)) {
    const raw = req.query[key];
    if (typeof raw === 'string') return raw;
    if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0];
  }
  if (req.url) {
    const parsed = new URL(req.url, 'http://localhost');
    const val = parsed.searchParams.get(key);
    return val ?? undefined;
  }
  return undefined;
}

class BodyReadError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

async function readJsonBody(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body !== undefined) {
    if (req.body === null) return {};
    if (typeof req.body === 'string') {
      if (!req.body.trim()) return {};
      try {
        const parsed = JSON.parse(req.body) as unknown;
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
      } catch {
        throw new BodyReadError(400, 'Invalid JSON request body.');
      }
    }
    if (Buffer.isBuffer(req.body)) {
      const str = req.body.toString('utf8');
      if (!str.trim()) return {};
      try {
        const parsed = JSON.parse(str) as unknown;
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
      } catch {
        throw new BodyReadError(400, 'Invalid JSON request body.');
      }
    }
    if (typeof req.body === 'object') {
      return req.body as Record<string, unknown>;
    }
    throw new BodyReadError(400, 'Unsupported request body format.');
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    totalBytes += buf.length;
    if (totalBytes > MAX_JSON_BODY_BYTES) {
      throw new BodyReadError(413, 'Request body exceeds 128 KB limit.');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    throw new BodyReadError(400, 'Invalid JSON request body.');
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isQuotaExhaustedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return msg.includes('RESOURCE_EXHAUSTED') || msg.includes('"code":429') || msg.includes('status: 429');
}

function isAuthKeyError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED');
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : '';
      const isTransient =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('DEADLINE_EXCEEDED') ||
        msg.includes('fetch failed');
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw lastError;
}

async function runWithModelFallback<T>(
  runner: (model: string, thinkingLevel: ThinkingLevel) => Promise<T>
): Promise<T> {
  const tryPrimary = Date.now() >= primaryQuotaBlockedUntil;
  if (tryPrimary) {
    try {
      return await withGeminiRetry(() => runner(GEMINI_PRIMARY_MODEL, ThinkingLevel.LOW));
    } catch (err) {
      if (!isQuotaExhaustedError(err)) {
        throw err;
      }
      primaryQuotaBlockedUntil = Date.now() + 15 * 60 * 1000;
      console.warn(
        `Gemini quota reached on ${GEMINI_PRIMARY_MODEL}; falling back to ${GEMINI_FALLBACK_MODEL}.`
      );
    }
  }
  return withGeminiRetry(() => runner(GEMINI_FALLBACK_MODEL, ThinkingLevel.MINIMAL));
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Number(value.toFixed(2));
  }
  return null;
}

function meanOfValid(values: Array<number | null>): { avg: number | null; count: number } {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (valid.length === 0) return { avg: null, count: 0 };
  const sum = valid.reduce((acc, v) => acc + v, 0);
  return { avg: Number((sum / valid.length).toFixed(1)), count: valid.length };
}

function max8HourRollingMean(values: Array<number | null>): { maxAvg: number | null; validHours: number } {
  const validCount = values.filter((v): v is number => v !== null && Number.isFinite(v)).length;
  if (values.length < 8) return { maxAvg: null, validHours: validCount };
  let best: number | null = null;
  for (let i = 0; i <= values.length - 8; i++) {
    const window = values.slice(i, i + 8);
    const valid = window.filter((v): v is number => v !== null && Number.isFinite(v));
    if (valid.length >= 6) {
      const avg = valid.reduce((a, b) => a + b, 0) / valid.length;
      if (best === null || avg > best) {
        best = avg;
      }
    }
  }
  return {
    maxAvg: best !== null ? Number(best.toFixed(1)) : null,
    validHours: validCount,
  };
}

function computeWhoComparisons(
  past24Hours: Array<{
    pm25: number | null;
    pm10: number | null;
    no2: number | null;
    o3: number | null;
  }>
) {
  const pm25Stats = meanOfValid(past24Hours.map((h) => h.pm25));
  const pm10Stats = meanOfValid(past24Hours.map((h) => h.pm10));
  const no2Stats = meanOfValid(past24Hours.map((h) => h.no2));
  const o3Stats = max8HourRollingMean(past24Hours.map((h) => h.o3));

  const buildDailyMetric = (
    pollutant: 'PM2.5' | 'PM10' | 'NO2',
    formula: string,
    stats: { avg: number | null; count: number },
    guideline: number,
    note: string
  ) => {
    const sufficient = stats.count >= 18 && stats.avg !== null;
    const observed = sufficient ? stats.avg : null;
    return {
      pollutant,
      formula,
      averagingPeriod: '24-hour mean',
      observedAverage: observed,
      unit: 'µg/m³',
      whoGuideline2021: guideline,
      ratioToGuideline: observed !== null ? Number((observed / guideline).toFixed(2)) : null,
      validHoursCount: stats.count,
      requiredHours: 18,
      status:
        observed === null
          ? 'unavailable'
          : observed <= guideline
            ? 'below-guideline'
            : 'above-guideline',
      note,
    };
  };

  const o3Sufficient = o3Stats.maxAvg !== null && o3Stats.validHours >= 18;
  const o3Observed = o3Sufficient ? o3Stats.maxAvg : null;

  return [
    buildDailyMetric(
      'PM2.5',
      'Fine particulate matter (≤ 2.5 µm)',
      pm25Stats,
      15,
      'WHO 2021 24-hour guideline is 15 µg/m³ (annual guideline: 5 µg/m³). Compared strictly against the 24-hour mean.'
    ),
    buildDailyMetric(
      'PM10',
      'Coarse particulate matter (≤ 10 µm)',
      pm10Stats,
      45,
      'WHO 2021 24-hour guideline is 45 µg/m³ (annual guideline: 15 µg/m³). Compared strictly against the 24-hour mean.'
    ),
    buildDailyMetric(
      'NO2',
      'Nitrogen dioxide',
      no2Stats,
      25,
      'WHO 2021 24-hour guideline is 25 µg/m³ (annual guideline: 10 µg/m³). Compared strictly against the 24-hour mean.'
    ),
    {
      pollutant: 'O3',
      formula: 'Ground-level ozone',
      averagingPeriod: '8-hour daily max mean',
      observedAverage: o3Observed,
      unit: 'µg/m³',
      whoGuideline2021: 100,
      ratioToGuideline: o3Observed !== null ? Number((o3Observed / 100).toFixed(2)) : null,
      validHoursCount: o3Stats.validHours,
      requiredHours: 18,
      status:
        o3Observed === null
          ? 'unavailable'
          : o3Observed <= 100
            ? 'below-guideline'
            : 'above-guideline',
      note: 'WHO 2021 8-hour daily maximum guideline is 100 µg/m³. Compared strictly against the highest 8-hour rolling mean.',
    },
  ];
}

function findClosestHourIndex(times: string[], targetIso: string | undefined): number {
  if (times.length === 0) return 0;
  if (!targetIso) return 0;
  const exactIdx = times.indexOf(targetIso);
  if (exactIdx !== -1) return exactIdx;
  const targetMs = Date.parse(targetIso);
  if (Number.isNaN(targetMs)) return 0;
  let closestIdx = 0;
  let smallestDiff = Infinity;
  for (let i = 0; i < times.length; i++) {
    const ms = Date.parse(times[i]);
    if (!Number.isNaN(ms)) {
      const diff = Math.abs(ms - targetMs);
      if (diff < smallestDiff) {
        smallestDiff = diff;
        closestIdx = i;
      }
    }
  }
  return closestIdx;
}

function computeTrendAndWindow(
  forecastSlice: Array<{
    time: string;
    pm25: number | null;
    usAqi: number | null;
    windSpeedKmh: number | null;
  }>
) {
  if (forecastSlice.length < 6) {
    return {
      direction: 'unavailable',
      summary: 'Insufficient hourly forecast points to determine a 12-hour dispersion trend.',
      next12hAvgPm25: null,
      baselinePm25: null,
      bestWindow: null,
    };
  }

  const baseline = meanOfValid(forecastSlice.slice(0, 3).map((p) => p.pm25));
  const next12h = meanOfValid(forecastSlice.slice(3, 15).map((p) => p.pm25));

  let direction: 'rising' | 'improving' | 'steady' | 'unavailable' = 'unavailable';
  let summary = 'Forecast trend unavailable due to missing PM2.5 series.';

  if (baseline.avg !== null && next12h.avg !== null) {
    const delta = next12h.avg - baseline.avg;
    const threshold = Math.max(2.5, baseline.avg * 0.12);
    if (delta > threshold) {
      direction = 'rising';
      summary = `Modelled PM2.5 is projected to rise over the next 12 hours (from ${baseline.avg} µg/m³ baseline to ${next12h.avg} µg/m³ average).`;
    } else if (delta < -threshold) {
      direction = 'improving';
      summary = `Modelled PM2.5 is projected to ease over the next 12 hours (from ${baseline.avg} µg/m³ baseline to ${next12h.avg} µg/m³ average).`;
    } else {
      direction = 'steady';
      summary = `Modelled PM2.5 remains relatively steady over the next 12 hours around ${next12h.avg} µg/m³.`;
    }
  }

  const next24 = forecastSlice.slice(0, 24);
  let bestWindow: {
    startTime: string;
    endTime: string;
    avgPm25: number | null;
    avgUsAqi: number | null;
    avgWindKmh: number | null;
    rationale: string;
  } | null = null;
  let lowestScore = Infinity;

  for (let i = 0; i <= next24.length - 3; i++) {
    const chunk = next24.slice(i, i + 3);
    const pmStats = meanOfValid(chunk.map((c) => c.pm25));
    const aqiStats = meanOfValid(chunk.map((c) => c.usAqi));
    const windStats = meanOfValid(chunk.map((c) => c.windSpeedKmh));
    if (pmStats.count === 3 && pmStats.avg !== null) {
      if (pmStats.avg < lowestScore) {
        lowestScore = pmStats.avg;
        const windText =
          windStats.avg !== null ? `with ~${windStats.avg} km/h wind dispersion` : 'based on modelled PM2.5 minimum';
        bestWindow = {
          startTime: chunk[0].time,
          endTime: chunk[2].time,
          avgPm25: pmStats.avg,
          avgUsAqi: aqiStats.avg,
          avgWindKmh: windStats.avg,
          rationale: `Lowest 3-hour modelled PM2.5 concentration (${pmStats.avg} µg/m³) in the next 24 hours, ${windText}.`,
        };
      }
    }
  }

  return {
    direction,
    summary,
    next12hAvgPm25: next12h.avg,
    baselinePm25: baseline.avg,
    bestWindow,
  };
}

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLength);
}

function validatePreferences(raw: unknown) {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const allowedCommutes = new Set(['walking-cycling', 'public-transit', 'personal-vehicle', 'remote-home', 'mixed']);
  const allowedActivity = new Set(['morning-outdoors', 'afternoon-outdoors', 'mostly-indoors', 'family-school-runs']);
  const allowedHousehold = new Set(['family-children', 'older-adults-sensitive', 'shared-apartment', 'general']);
  const allowedCooking = new Set(['electric-induction', 'gas-with-exhaust', 'gas-no-exhaust', 'mixed-solid-fuel']);

  return {
    commute: allowedCommutes.has(String(obj.commute)) ? String(obj.commute) : 'mixed',
    activity: allowedActivity.has(String(obj.activity)) ? String(obj.activity) : 'morning-outdoors',
    household: allowedHousehold.has(String(obj.household)) ? String(obj.household) : 'general',
    cooking: allowedCooking.has(String(obj.cooking)) ? String(obj.cooking) : 'gas-with-exhaust',
    hasAirPurifier: Boolean(obj.hasAirPurifier),
    householdNotes: sanitizeText(obj.householdNotes, 240),
  };
}

function formatContextForGemini(ctx: unknown, prefs: ReturnType<typeof validatePreferences>): string {
  const report = ctx && typeof ctx === 'object' ? (ctx as Record<string, unknown>) : {};
  const location = (report.location ?? {}) as Record<string, unknown>;
  const current = (report.current ?? {}) as Record<string, unknown>;
  const trend = (report.trend ?? {}) as Record<string, unknown>;
  const provenance = (report.provenance ?? {}) as Record<string, unknown>;
  const who = Array.isArray(report.whoComparisons) ? report.whoComparisons : [];

  const valOrUnavailable = (v: unknown, unit = '') =>
    typeof v === 'number' && Number.isFinite(v) ? `${v}${unit ? ' ' + unit : ''}` : 'Unavailable';

  const whoLines = who
    .map((item) => {
      const m = item as Record<string, unknown>;
      return `- ${String(m.pollutant)} (${String(m.averagingPeriod)}): ${valOrUnavailable(m.observedAverage, 'µg/m³')} vs WHO 2021 guideline ${String(m.whoGuideline2021)} µg/m³ (status: ${String(m.status)})`;
    })
    .join('\n');

  const bestWin =
    trend.bestWindow && typeof trend.bestWindow === 'object'
      ? (trend.bestWindow as Record<string, unknown>)
      : null;

  return [
    `LOCATION: ${sanitizeText(location.name, 80)}${location.country ? ', ' + sanitizeText(location.country, 60) : ''} (${location.latitude}, ${location.longitude}, TZ: ${sanitizeText(location.timezone, 40)})`,
    `DATA SOURCE & PROVENANCE: ${sanitizeText(provenance.airQualitySource, 120)} | Type: ${sanitizeText(provenance.measurementType, 100)} | Observation Time: ${sanitizeText(provenance.observationTime, 40)}`,
    `CURRENT MODELLED AIR QUALITY:`,
    `- US AQI (0-500 EPA scale): ${valOrUnavailable(current.usAqi)}`,
    `- European AQI (0-100+ EEA scale): ${valOrUnavailable(current.europeanAqi)}`,
    `- PM2.5 (hourly): ${valOrUnavailable(current.pm25, 'µg/m³')}`,
    `- PM10 (hourly): ${valOrUnavailable(current.pm10, 'µg/m³')}`,
    `- NO2 (hourly): ${valOrUnavailable(current.no2, 'µg/m³')}`,
    `- O3 (hourly): ${valOrUnavailable(current.o3, 'µg/m³')}`,
    `CURRENT LOCAL WEATHER:`,
    `- Temperature: ${valOrUnavailable(current.temperatureC, '°C')}`,
    `- Relative Humidity: ${valOrUnavailable(current.humidityPct, '%')}`,
    `- Wind Speed (10m): ${valOrUnavailable(current.windSpeedKmh, 'km/h')}`,
    `- Surface Pressure: ${valOrUnavailable(current.surfacePressureHpa, 'hPa')}`,
    `TREND & WINDOW:`,
    `- Direction: ${sanitizeText(trend.direction, 30)} — ${sanitizeText(trend.summary, 240)}`,
    bestWin
      ? `- Best 3-hour lower-PM2.5 window in next 24h: ${sanitizeText(bestWin.startTime, 30)} to ${sanitizeText(bestWin.endTime, 30)} (avg PM2.5: ${valOrUnavailable(bestWin.avgPm25, 'µg/m³')}, avg wind: ${valOrUnavailable(bestWin.avgWindKmh, 'km/h')})`
      : `- Best 3-hour window: Unavailable`,
    `WHO 2021 MATCHING-PERIOD COMPARISONS (NOT instant safety thresholds):`,
    whoLines || '- Unavailable',
    `USER PERSONALIZATION PROFILE:`,
    `- Daily Commute: ${prefs.commute}`,
    `- Activity Preference: ${prefs.activity}`,
    `- Household Profile: ${prefs.household}`,
    `- Cooking Setup: ${prefs.cooking}`,
    `- Has HEPA Air Purifier: ${prefs.hasAirPurifier ? 'Yes' : 'No'}`,
    prefs.householdNotes ? `- Additional Household Notes: ${prefs.householdNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function handleHealth(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!enforceMethod(req, res, 'GET')) return;
  sendJson(res, 200, { ok: true, service: 'nabhantara-api' });
}

export async function handleGeocode(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!enforceMethod(req, res, 'GET')) return;

  const query = sanitizeText(getQueryParam(req, 'q'), 80);
  if (query.length < 2) {
    sendJson(res, 400, { error: 'Please enter at least 2 characters to search for a city.' });
    return;
  }

  const cacheKey = query.toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached) {
    sendJson(res, 200, { results: cached, cached: true });
    return;
  }

  try {
    const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
    url.searchParams.set('name', query);
    url.searchParams.set('count', '6');
    url.searchParams.set('language', 'en');
    url.searchParams.set('format', 'json');

    const upstream = await fetch(url.toString(), { signal: AbortSignal.timeout(8000) });
    if (!upstream.ok) {
      sendJson(res, 502, { error: `Geocoding service returned HTTP ${upstream.status}.` });
      return;
    }

    const data = (await upstream.json()) as {
      results?: Array<{
        id?: number;
        name?: string;
        admin1?: string;
        country?: string;
        latitude?: number;
        longitude?: number;
        timezone?: string;
        population?: number;
      }>;
    };

    const normalized = (data.results ?? [])
      .filter(
        (item) =>
          typeof item.name === 'string' &&
          typeof item.latitude === 'number' &&
          typeof item.longitude === 'number'
      )
      .map((item) => ({
        id: item.id ?? `${item.latitude},${item.longitude}`,
        name: item.name as string,
        admin1: item.admin1,
        country: item.country ?? 'Unknown',
        latitude: Number((item.latitude as number).toFixed(4)),
        longitude: Number((item.longitude as number).toFixed(4)),
        timezone: item.timezone,
        population: item.population,
      }));

    geocodeCache.set(cacheKey, normalized, 60 * 60 * 1000);
    sendJson(res, 200, { results: normalized, cached: false });
  } catch (err) {
    console.error('Geocode error:', err);
    sendJson(res, 502, { error: 'Unable to reach city geocoding service. Please try again.' });
  }
}

export async function handleAirQuality(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!enforceMethod(req, res, 'GET')) return;

  const rawLat = (getQueryParam(req, 'lat') ?? '').trim();
  const rawLon = (getQueryParam(req, 'lon') ?? '').trim();
  const lat = rawLat ? Number(rawLat) : NaN;
  const lon = rawLon ? Number(rawLon) : NaN;
  const cityName = sanitizeText(getQueryParam(req, 'name'), 80) || 'Selected Location';
  const country = sanitizeText(getQueryParam(req, 'country'), 60);
  const admin1 = sanitizeText(getQueryParam(req, 'admin1'), 60);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    sendJson(res, 400, { error: 'Valid latitude (-90 to 90) and longitude (-180 to 180) are required.' });
    return;
  }

  const roundedLat = Number(lat.toFixed(2));
  const roundedLon = Number(lon.toFixed(2));
  const cacheKey = `${roundedLat},${roundedLon}`;

  const cachedReport = airQualityCache.get(cacheKey);
  if (cachedReport) {
    const existingLocation = (cachedReport.location ?? {}) as Record<string, unknown>;
    const existingProvenance = (cachedReport.provenance ?? {}) as Record<string, unknown>;
    sendJson(res, 200, {
      ...cachedReport,
      location: {
        ...existingLocation,
        name: cityName,
        country: country || existingLocation.country,
        admin1: admin1 || existingLocation.admin1,
      },
      provenance: {
        ...existingProvenance,
        cached: true,
      },
    });
    return;
  }

  try {
    const aqUrl = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
    aqUrl.searchParams.set('latitude', String(lat));
    aqUrl.searchParams.set('longitude', String(lon));
    aqUrl.searchParams.set('current', 'us_aqi,european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone');
    aqUrl.searchParams.set('hourly', 'us_aqi,european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone');
    aqUrl.searchParams.set('past_days', '1');
    aqUrl.searchParams.set('forecast_days', '3');
    aqUrl.searchParams.set('timezone', 'auto');

    const wxUrl = new URL('https://api.open-meteo.com/v1/forecast');
    wxUrl.searchParams.set('latitude', String(lat));
    wxUrl.searchParams.set('longitude', String(lon));
    wxUrl.searchParams.set(
      'current',
      'temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,surface_pressure'
    );
    wxUrl.searchParams.set('hourly', 'temperature_2m,relative_humidity_2m,wind_speed_10m');
    wxUrl.searchParams.set('past_days', '1');
    wxUrl.searchParams.set('forecast_days', '3');
    wxUrl.searchParams.set('timezone', 'auto');

    const [aqResp, wxResp] = await Promise.all([
      fetch(aqUrl.toString(), { signal: AbortSignal.timeout(10000) }),
      fetch(wxUrl.toString(), { signal: AbortSignal.timeout(10000) }),
    ]);

    if (!aqResp.ok) {
      sendJson(res, 502, { error: `Open-Meteo Air Quality API returned HTTP ${aqResp.status}.` });
      return;
    }

    const aqData = (await aqResp.json()) as {
      timezone?: string;
      current?: {
        time?: string;
        us_aqi?: number;
        european_aqi?: number;
        pm2_5?: number;
        pm10?: number;
        nitrogen_dioxide?: number;
        ozone?: number;
      };
      hourly?: {
        time?: string[];
        us_aqi?: Array<number | null>;
        european_aqi?: Array<number | null>;
        pm2_5?: Array<number | null>;
        pm10?: Array<number | null>;
        nitrogen_dioxide?: Array<number | null>;
        ozone?: Array<number | null>;
      };
    };

    let wxData: {
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        wind_speed_10m?: number;
        wind_direction_10m?: number;
        surface_pressure?: number;
      };
      hourly?: {
        time?: string[];
        temperature_2m?: Array<number | null>;
        relative_humidity_2m?: Array<number | null>;
        wind_speed_10m?: Array<number | null>;
      };
    } = {};

    if (wxResp.ok) {
      wxData = (await wxResp.json()) as typeof wxData;
    }

    const times = aqData.hourly?.time ?? [];
    if (times.length === 0) {
      sendJson(res, 502, { error: 'Air quality service returned an empty hourly series.' });
      return;
    }

    const wxTimes = wxData.hourly?.time ?? [];
    const wxMap = new Map<string, { t: number | null; h: number | null; w: number | null }>();
    for (let i = 0; i < wxTimes.length; i++) {
      wxMap.set(wxTimes[i], {
        t: toFiniteNumber(wxData.hourly?.temperature_2m?.[i]),
        h: toFiniteNumber(wxData.hourly?.relative_humidity_2m?.[i]),
        w: toFiniteNumber(wxData.hourly?.wind_speed_10m?.[i]),
      });
    }

    const mergedHourly = times.map((time, idx) => {
      const wx = wxMap.get(time);
      return {
        time,
        usAqi: toFiniteNumber(aqData.hourly?.us_aqi?.[idx]),
        europeanAqi: toFiniteNumber(aqData.hourly?.european_aqi?.[idx]),
        pm25: toFiniteNumber(aqData.hourly?.pm2_5?.[idx]),
        pm10: toFiniteNumber(aqData.hourly?.pm10?.[idx]),
        no2: toFiniteNumber(aqData.hourly?.nitrogen_dioxide?.[idx]),
        o3: toFiniteNumber(aqData.hourly?.ozone?.[idx]),
        temperatureC: wx?.t ?? null,
        humidityPct: wx?.h ?? null,
        windSpeedKmh: wx?.w ?? null,
      };
    });

    const currentIdx = findClosestHourIndex(times, aqData.current?.time);
    const past24Start = Math.max(0, currentIdx - 23);
    const past24Slice = mergedHourly.slice(past24Start, currentIdx + 1);
    const forecastSlice = mergedHourly.slice(currentIdx, currentIdx + 48);

    const report = {
      location: {
        name: cityName,
        country: country || undefined,
        admin1: admin1 || undefined,
        latitude: Number(lat.toFixed(4)),
        longitude: Number(lon.toFixed(4)),
        timezone: aqData.timezone || 'UTC',
      },
      provenance: {
        airQualitySource: 'Open-Meteo Air Quality API (Copernicus CAMS & Global Atmospheric Models)',
        weatherSource: wxResp.ok
          ? 'Open-Meteo Weather Forecast API'
          : 'Weather context temporarily unavailable',
        measurementType: 'Model-based atmospheric forecast & reanalysis',
        stationDisclaimer:
          'Values represent gridded atmospheric model estimates (~10–40 km resolution), not direct readings from a physical roadside or rooftop monitoring station.',
        fetchedAt: new Date().toISOString(),
        observationTime: aqData.current?.time || times[currentIdx],
        cached: false,
      },
      current: {
        usAqi: toFiniteNumber(aqData.current?.us_aqi ?? mergedHourly[currentIdx]?.usAqi),
        europeanAqi: toFiniteNumber(aqData.current?.european_aqi ?? mergedHourly[currentIdx]?.europeanAqi),
        pm25: toFiniteNumber(aqData.current?.pm2_5 ?? mergedHourly[currentIdx]?.pm25),
        pm10: toFiniteNumber(aqData.current?.pm10 ?? mergedHourly[currentIdx]?.pm10),
        no2: toFiniteNumber(aqData.current?.nitrogen_dioxide ?? mergedHourly[currentIdx]?.no2),
        o3: toFiniteNumber(aqData.current?.ozone ?? mergedHourly[currentIdx]?.o3),
        temperatureC: toFiniteNumber(wxData.current?.temperature_2m ?? mergedHourly[currentIdx]?.temperatureC),
        humidityPct: toFiniteNumber(wxData.current?.relative_humidity_2m ?? mergedHourly[currentIdx]?.humidityPct),
        windSpeedKmh: toFiniteNumber(wxData.current?.wind_speed_10m ?? mergedHourly[currentIdx]?.windSpeedKmh),
        windDirectionDeg: toFiniteNumber(wxData.current?.wind_direction_10m),
        surfacePressureHpa: toFiniteNumber(wxData.current?.surface_pressure),
      },
      trend: computeTrendAndWindow(forecastSlice),
      whoComparisons: computeWhoComparisons(past24Slice),
      hourly: forecastSlice,
    };

    airQualityCache.set(cacheKey, report, 15 * 60 * 1000);
    sendJson(res, 200, report);
  } catch (err) {
    console.error('Air quality fetch error:', err);
    sendJson(res, 502, { error: 'Unable to fetch air quality data from Open-Meteo. Please try again.' });
  }
}

export async function handleAssistantChat(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!enforceMethod(req, res, 'POST')) return;

  const ai = getGeminiClient();
  if (!ai) {
    sendJson(res, 503, {
      error:
        'Gemini assistant is not configured. Please set GEMINI_API_KEY in your server or Vercel environment variables.',
    });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    if (err instanceof BodyReadError) {
      sendJson(res, err.statusCode, { error: err.message });
      return;
    }
    sendJson(res, 400, { error: 'Invalid request body.' });
    return;
  }

  const message = sanitizeText(body.message, 1000);
  if (!message) {
    sendJson(res, 400, { error: 'Please enter a question for the air quality assistant.' });
    return;
  }

  if (!body.airQualityContext || typeof body.airQualityContext !== 'object') {
    sendJson(res, 400, { error: 'Live air quality context is required before querying the assistant.' });
    return;
  }

  const prefs = validatePreferences(body.userPreferences);
  const contextText = formatContextForGemini(body.airQualityContext, prefs);

  const rawHistory = Array.isArray(body.history) ? body.history.slice(-8) : [];
  const formattedHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const item of rawHistory) {
    if (
      !item ||
      typeof item !== 'object' ||
      ((item as Record<string, unknown>).role !== 'user' &&
        (item as Record<string, unknown>).role !== 'assistant') ||
      typeof (item as Record<string, unknown>).content !== 'string'
    ) {
      continue;
    }
    const clean = sanitizeText((item as Record<string, unknown>).content, 1200);
    if (!clean) continue;
    const role: 'user' | 'model' =
      (item as Record<string, unknown>).role === 'assistant' ? 'model' : 'user';
    if (formattedHistory.length === 0 && role !== 'user') continue;
    if (formattedHistory.length > 0 && formattedHistory[formattedHistory.length - 1].role === role) {
      continue;
    }
    formattedHistory.push({ role, parts: [{ text: clean }] });
  }

  const systemInstruction = `You are NABHANTARA's Personal Urban Air Quality Assistant, helping families and communities navigate winter smog, urban pollution, indoor air quality, and sustainable daily routines.

STRICT SCIENTIFIC & GROUNDING RULES:
1. Base all numerical readings strictly on the VERIFIED LIVE DATA CONTEXT below. Never invent, guess, or alter any AQI, PM2.5, PM10, NO2, O3, or weather numbers. If a reading says "Unavailable", explicitly state that it is unavailable.
2. Clearly remember that Open-Meteo values are model-based atmospheric estimates, not physical ground monitoring-station sensors.
3. Never treat WHO 2021 guideline values as instant safety thresholds; always reference their matching averaging period (24-hour mean for PM2.5/PM10/NO2, 8-hour daily max for O3).
4. Never make clinical medical diagnoses or unsupported health/percentage claims (e.g., do not invent fake percentages like "reduces risk by 47%"). Speak in clear, practical, evidence-aligned everyday language.
5. Always explain WHY each recommendation helps (e.g., how cold calm air creates a winter boundary-layer inversion trapping particulates, why HEPA filtration lowers indoor fine particles, or how avoiding unnecessary cold-start driving cuts local NO2 and particulate precursors).
6. Tailor your tone and advice directly to the user's selected city, weather, commute preference, activity schedule, and household setup.
7. Keep responses well-structured, concise (around 150-240 words unless asked for detail), and easy for families to act on today. Do not use raw HTML.

VERIFIED LIVE DATA CONTEXT:
${contextText}`;

  try {
    const response = await runWithModelFallback(async (model, thinkingLevel) => {
      const chat = ai.chats.create({
        model,
        history: formattedHistory,
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel,
          },
        },
      });
      return chat.sendMessage({ message });
    });

    const reply = response.text?.trim();
    if (!reply) {
      sendJson(res, 502, { error: 'Gemini returned an empty response. Please try asking again.' });
      return;
    }

    sendJson(res, 200, {
      reply,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    if (isAuthKeyError(err)) {
      sendJson(res, 403, {
        error: 'Gemini API key was rejected. Please verify GEMINI_API_KEY in your server environment variables.',
      });
      return;
    }
    if (isQuotaExhaustedError(err)) {
      console.warn('Gemini chat quota exhausted across configured models.');
      sendJson(res, 429, {
        error:
          'Gemini API free-tier daily quota was reached. Wait for quota reset or use a billing-enabled API key to increase your quota.',
      });
      return;
    }
    console.error('Gemini chat error:', err);
    sendJson(res, 502, { error: 'Unable to reach Gemini Assistant right now. Please try again.' });
  }
}

export async function handleAssistantGuidance(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!enforceMethod(req, res, 'POST')) return;

  const ai = getGeminiClient();
  if (!ai) {
    sendJson(res, 503, {
      error:
        'Gemini guidance is not configured. Please set GEMINI_API_KEY in your server or Vercel environment variables.',
    });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    if (err instanceof BodyReadError) {
      sendJson(res, err.statusCode, { error: err.message });
      return;
    }
    sendJson(res, 400, { error: 'Invalid request body.' });
    return;
  }

  if (!body.airQualityContext || typeof body.airQualityContext !== 'object') {
    sendJson(res, 400, { error: 'Air quality context is required to generate tailored guidance.' });
    return;
  }

  const prefs = validatePreferences(body.userPreferences);
  const aqCtx = body.airQualityContext as Record<string, unknown>;
  const loc = (aqCtx.location ?? {}) as Record<string, unknown>;
  const prov = (aqCtx.provenance ?? {}) as Record<string, unknown>;

  const cacheKey = JSON.stringify({
    lat: loc.latitude,
    lon: loc.longitude,
    obs: prov.observationTime,
    prefs,
  });

  const cached = guidanceCache.get(cacheKey);
  if (cached) {
    sendJson(res, 200, { ...cached, cached: true });
    return;
  }

  const contextText = formatContextForGemini(aqCtx, prefs);

  const systemInstruction = `You are NABHANTARA's Urban Air Quality Guidance Engine.
Generate practical, family-ready guidance tailored strictly to the provided verified Open-Meteo data and user preferences.

RULES:
- Never fabricate air-quality numbers or medical claims. Only cite numbers present in the context.
- Never present WHO 2021 guidelines as instant safety cutoffs.
- Never invent unsupported statistics or fake percentages (e.g., do not write "cuts emissions by 32%"). Describe direct physical mechanisms and environmental impact clearly in words.
- For Indoor Air Wellness, provide 5 distinct items covering: (1) Dust & particulate reduction, (2) Ventilation timing tied to outdoor AQI & wind/weather, (3) Air purifier usage (adapted to whether user owns one or not), (4) Kitchen smoke & cooking pollution reduction (adapted to user's cooking setup), (5) Cleaner indoor daily habits.
- For Sustainable Daily Routines, provide 5 distinct items covering: (1) Walking & cycling suitability right now, (2) Public transport alternatives, (3) Reducing unnecessary vehicle usage & cold-start idling, (4) Sustainable household practices, (5) Low-emission daily activities.
- Explain clearly when indoor/outdoor choices depend on local weather (wind speed, winter inversion, humidity) and outdoor pollution levels.`;

  try {
    const response = await runWithModelFallback((model, thinkingLevel) =>
      ai.models.generateContent({
        model,
        contents: `Generate tailored air quality guidance for this city and household profile:\n\n${contextText}`,
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              conditionSummary: {
                type: Type.STRING,
                description:
                  '2-3 sentences summarizing current modelled air quality, weather dispersion factors (wind/temperature/humidity), and winter smog context using only verified numbers.',
              },
              outdoorPrecaution: {
                type: Type.STRING,
                description:
                  '2 sentences of practical outdoor activity precaution tailored to the user activity preference and household sensitivity.',
              },
              indoorWellness: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    title: { type: Type.STRING },
                    action: { type: Type.STRING },
                    whyItHelps: { type: Type.STRING },
                    conditionDependency: { type: Type.STRING },
                  },
                  required: ['category', 'title', 'action', 'whyItHelps', 'conditionDependency'],
                },
              },
              sustainableRoutines: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    title: { type: Type.STRING },
                    action: { type: Type.STRING },
                    whyItHelps: { type: Type.STRING },
                    conditionDependency: { type: Type.STRING },
                  },
                  required: ['category', 'title', 'action', 'whyItHelps', 'conditionDependency'],
                },
              },
            },
            required: ['conditionSummary', 'outdoorPrecaution', 'indoorWellness', 'sustainableRoutines'],
          },
        },
      })
    );

    const rawText = response.text?.trim();
    if (!rawText) {
      sendJson(res, 502, { error: 'Gemini returned an empty guidance payload.' });
      return;
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const result = {
      generatedAt: new Date().toISOString(),
      conditionSummary: String(parsed.conditionSummary ?? ''),
      outdoorPrecaution: String(parsed.outdoorPrecaution ?? ''),
      indoorWellness: Array.isArray(parsed.indoorWellness) ? parsed.indoorWellness : [],
      sustainableRoutines: Array.isArray(parsed.sustainableRoutines) ? parsed.sustainableRoutines : [],
      cached: false,
    };

    guidanceCache.set(cacheKey, result, 60 * 60 * 1000);
    sendJson(res, 200, result);
  } catch (err) {
    if (isAuthKeyError(err)) {
      sendJson(res, 403, {
        error: 'Gemini API key was rejected. Please verify GEMINI_API_KEY in your server environment variables.',
      });
      return;
    }
    if (isQuotaExhaustedError(err)) {
      console.warn('Gemini guidance quota exhausted across configured models.');
      sendJson(res, 429, {
        error:
          'Gemini API free-tier daily quota was reached. Wait for quota reset or use a billing-enabled API key to increase your quota.',
      });
      return;
    }
    console.error('Gemini guidance error:', err);
    sendJson(res, 502, { error: 'Unable to generate tailored Gemini guidance right now. Please retry.' });
  }
}
