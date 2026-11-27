import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Droplets,
  LocateFixed,
  MapPin,
  RefreshCw,
  Search,
  Thermometer,
  Wind,
} from 'lucide-react';
import type { AirQualityReport, AppModule, CityLocation } from '../types/airQuality';
import {
  formatDayHour,
  formatHourShort,
  formatNumeric,
  getEuropeanAqiLabel,
  getUsAqiDescriptor,
  PRESET_CITIES,
  US_AQI_SCALE_BANDS,
} from '../utils/airQualityHelpers';
import { HourlyTrendChart } from './HourlyTrendChart';

interface AirMonitorViewProps {
  selectedCity: CityLocation;
  report: AirQualityReport | null;
  loading: boolean;
  error: string | null;
  onSelectCity: (city: CityLocation) => void;
  onRefresh: () => void;
  onNavigateModule: (module: AppModule) => void;
}

export const AirMonitorView: React.FC<AirMonitorViewProps> = ({
  selectedCity,
  report,
  loading,
  error,
  onSelectCity,
  onRefresh,
  onNavigateModule,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<CityLocation[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearchError(null);
      setDropdownOpen(false);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as { results?: CityLocation[]; error?: string };
        if (!res.ok) {
          setSearchError(data.error || 'City lookup failed.');
          setSuggestions([]);
        } else {
          setSuggestions(data.results ?? []);
          setDropdownOpen(true);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setSearchError('Network error while searching cities.');
        setSuggestions([]);
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable.');
      return;
    }
    setGeoLoading(true);
    setGeoError(null);
    setDropdownOpen(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLoading(false);
        onSelectCity({
          id: `geo-${pos.coords.latitude.toFixed(3)}-${pos.coords.longitude.toFixed(3)}`,
          name: 'Current Coordinates',
          country: 'Local Position',
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
        });
      },
      () => {
        setGeoLoading(false);
        setGeoError('Location permission denied or unavailable. Please search for your city.');
      },
      { timeout: 8000 }
    );
  };

  const aqiDesc = getUsAqiDescriptor(report?.current.usAqi ?? null);

  return (
    <div className="space-y-8">
      {/* Observatory Hero & City Search */}
      <section className="min-w-0 rounded-xl border border-[#244936]/15 bg-[#DCE5D3]/55 p-5 sm:p-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between lg:gap-6">
          <div className="min-w-0 max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-[#244936]/80">
              Urban Air Quality Intelligence Platform
            </p>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#172D21] sm:text-3xl lg:text-4xl">
              See the Air. Understand the Impact. Breathe Better.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#2F4A3B] sm:text-base">
              Monitor hourly pollution forecasts, inspect winter smog dispersion weather, and translate readings into practical family routines.
            </p>
          </div>

          <div className="w-full min-w-0 lg:max-w-md" ref={searchBoxRef}>
            <label htmlFor="city-search-input" className="block text-xs font-medium text-[#244936]">
              Search city or urban area
            </label>
            <div className="relative mt-1.5 flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#244936]/60"
                  aria-hidden="true"
                />
                <input
                  id="city-search-input"
                  type="text"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={dropdownOpen && (searching || suggestions.length > 0 || Boolean(searchError))}
                  aria-controls="city-search-listbox"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => {
                    if (suggestions.length > 0) setDropdownOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && suggestions.length > 0) {
                      e.preventDefault();
                      onSelectCity(suggestions[0]);
                      setSearchQuery('');
                      setDropdownOpen(false);
                    } else if (e.key === 'Escape') {
                      setDropdownOpen(false);
                    }
                  }}
                  placeholder="Search e.g. New Delhi, Lahore, London..."
                  className="min-h-[44px] w-full rounded-lg border border-[#244936]/25 bg-[#FCF9F2] pl-9 pr-3 text-base text-[#172D21] placeholder:text-[#4A5D52]/70 sm:pr-4 sm:text-sm"
                />
              </div>
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={geoLoading}
                title="Use my current coordinates"
                aria-label="Use my current location"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#244936]/25 bg-[#FCF9F2] px-3 text-xs font-medium text-[#244936] hover:bg-[#DCE5D3] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <LocateFixed className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{geoLoading ? 'Locating...' : 'Locate'}</span>
              </button>
            </div>

            {/* Autocomplete dropdown */}
            {dropdownOpen && (searching || suggestions.length > 0 || searchError) && (
              <div className="relative z-20">
                <div
                  id="city-search-listbox"
                  className="absolute left-0 right-0 mt-1.5 max-h-72 overflow-y-auto rounded-lg border border-[#244936]/20 bg-[#FCF9F2] shadow-lg"
                >
                  {searching && (
                    <div className="px-4 py-3 text-xs text-[#4A5D52]">Searching Open-Meteo directory...</div>
                  )}
                  {searchError && (
                    <div className="px-4 py-3 text-xs text-[#9A3412]">{searchError}</div>
                  )}
                  {!searching && !searchError && suggestions.length === 0 && (
                    <div className="px-4 py-3 text-xs text-[#4A5D52]">No matching cities found.</div>
                  )}
                  {!searching && suggestions.length > 0 && (
                    <ul role="listbox" aria-label="Matching cities" className="divide-y divide-[#244936]/10">
                      {suggestions.map((city) => (
                        <li key={city.id}>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectCity(city);
                              setSearchQuery('');
                              setDropdownOpen(false);
                            }}
                            className="flex min-h-[44px] w-full flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-4 py-2.5 text-left text-sm hover:bg-[#DCE5D3]/60 transition-colors cursor-pointer"
                          >
                            <span className="font-medium text-[#172D21]">
                              {city.name}
                              {city.admin1 ? `, ${city.admin1}` : ''} · {city.country}
                            </span>
                            <span className="font-mono text-xs tabular-nums text-[#4A5D52]">
                              {city.latitude.toFixed(2)}, {city.longitude.toFixed(2)}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
            {geoError && <p className="mt-1.5 text-xs text-[#9A3412]">{geoError}</p>}
          </div>
        </div>

        {/* Quick curated urban switcher */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#244936]/10 pt-4">
          <span className="mr-1 text-xs font-medium text-[#3F5949]">Quick cities:</span>
          {PRESET_CITIES.map((city) => {
            const active =
              Math.abs(city.latitude - selectedCity.latitude) < 0.05 &&
              Math.abs(city.longitude - selectedCity.longitude) < 0.05;
            return (
              <button
                key={city.id}
                type="button"
                onClick={() => onSelectCity(city)}
                className={`min-h-[44px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer sm:min-h-[36px] ${
                  active
                    ? 'bg-[#244936] text-[#F5F0E3]'
                    : 'bg-[#FCF9F2]/80 text-[#244936] hover:bg-[#FCF9F2]'
                }`}
              >
                {city.name}
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Station Provenance Bar (Zero-pill unboxed metadata) */}
      <div className="flex flex-col gap-3 border-b border-[#244936]/15 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#3F5949]">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#244936]" aria-hidden="true" />
          <strong className="text-sm font-semibold text-[#172D21]">
            {selectedCity.name}
            {selectedCity.admin1 ? `, ${selectedCity.admin1}` : ''}
            {selectedCity.country ? ` · ${selectedCity.country}` : ''}
          </strong>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {selectedCity.latitude.toFixed(2)}°, {selectedCity.longitude.toFixed(2)}°
          </span>
          {report && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums break-words">
                Observed {formatDayHour(report.provenance.observationTime)} ({report.location.timezone})
              </span>
              <span aria-hidden="true">·</span>
              <span>{report.provenance.measurementType}</span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-1.5 self-start rounded-md border border-[#244936]/20 bg-[#FCF9F2] px-3.5 py-1.5 text-xs font-medium text-[#244936] hover:bg-[#DCE5D3]/60 transition-colors cursor-pointer shrink-0 disabled:opacity-60 sm:min-h-[36px] sm:self-auto sm:px-3"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{loading ? 'Updating...' : 'Refresh'}</span>
        </button>
      </div>

      {/* Loading / Error states */}
      {loading && !report && (
        <div className="rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-8 text-center sm:p-10">
          <p className="font-display text-lg font-medium text-[#172D21]">
            Fetching atmospheric forecast for {selectedCity.name}...
          </p>
          <p className="mt-1 text-sm text-[#4A5D52]">
            Retrieving hourly particulate, gas, and meteorological readings from Open-Meteo.
          </p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-[#9A3412]/30 bg-[#F5DDD2] p-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#7C2D12]">Unable to load live air quality data</p>
            <p className="mt-0.5 text-sm text-[#7C2D12]/90">{error}</p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="min-h-[44px] self-start rounded-lg bg-[#7C2D12] px-4 py-2 text-xs font-medium text-[#F5F0E3] hover:bg-[#5E210C] cursor-pointer shrink-0 sm:min-h-[40px] sm:self-auto"
          >
            Retry Request
          </button>
        </div>
      )}

      {report && (
        <>
          {/* Primary Asymmetric Focal Telemetry Split */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
            {/* Primary AQI Focal Card */}
            <section className="flex min-w-0 flex-col justify-between rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-5 sm:p-6 lg:col-span-5">
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="text-xs font-medium tracking-wide text-[#4A5D52]">
                    US EPA AQI Scale (0–500)
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#4A5D52]">
                    EU AQI: {formatNumeric(report.current.europeanAqi, 0)} ({getEuropeanAqiLabel(report.current.europeanAqi)})
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-baseline gap-3 sm:gap-4">
                  <span className="font-mono text-4xl font-semibold tracking-tight tabular-nums text-[#172D21] sm:text-5xl">
                    {report.current.usAqi !== null ? Math.round(report.current.usAqi) : 'Unavailable'}
                  </span>
                  <span
                    className={`rounded-md border px-2.5 py-1 text-xs font-semibold sm:text-sm ${aqiDesc.surfaceBg} ${aqiDesc.textColor} ${aqiDesc.borderColor}`}
                  >
                    {aqiDesc.label} ({aqiDesc.range})
                  </span>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-[#2F4A3B]">{aqiDesc.summary}</p>
              </div>

              {/* Scale Bar */}
              <div className="mt-6">
                <div className="grid grid-cols-6 gap-1" aria-label="US AQI scale reference bands">
                  {US_AQI_SCALE_BANDS.map((band) => (
                    <div key={band.range} className="min-w-0 space-y-1">
                      <div
                        className="h-2 w-full rounded-sm"
                        style={{ backgroundColor: band.barColor }}
                        title={`${band.label}: ${band.range}`}
                      />
                      <span className="block font-mono text-[9px] tracking-tighter tabular-nums text-[#4A5D52] sm:text-[10px] sm:tracking-normal">
                        {band.range}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Weather conditions affecting winter smog */}
                <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#244936]/10 pt-4 min-[420px]:grid-cols-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs text-[#4A5D52]">
                      <Thermometer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Temp</span>
                    </div>
                    <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#172D21] sm:text-base">
                      {report.current.temperatureC !== null
                        ? `${formatNumeric(report.current.temperatureC, 1)} °C`
                        : 'Unavailable'}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs text-[#4A5D52]">
                      <Wind className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Wind (10m)</span>
                    </div>
                    <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#172D21] sm:text-base">
                      {report.current.windSpeedKmh !== null
                        ? `${formatNumeric(report.current.windSpeedKmh, 1)} km/h`
                        : 'Unavailable'}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs text-[#4A5D52]">
                      <Droplets className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Humidity</span>
                    </div>
                    <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#172D21] sm:text-base">
                      {report.current.humidityPct !== null
                        ? `${formatNumeric(report.current.humidityPct, 0)}%`
                        : 'Unavailable'}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Right Column: Pollutants Grid + Trend & Assistant Actions */}
            <div className="flex min-w-0 flex-col justify-between gap-6 lg:col-span-7">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {[
                  {
                    label: 'PM2.5 · Fine Particulates',
                    value: report.current.pm25,
                    unit: 'µg/m³',
                    who24h: report.whoComparisons.find((w) => w.pollutant === 'PM2.5'),
                  },
                  {
                    label: 'PM10 · Coarse Dust & Smoke',
                    value: report.current.pm10,
                    unit: 'µg/m³',
                    who24h: report.whoComparisons.find((w) => w.pollutant === 'PM10'),
                  },
                  {
                    label: 'NO2 · Nitrogen Dioxide',
                    value: report.current.no2,
                    unit: 'µg/m³',
                    who24h: report.whoComparisons.find((w) => w.pollutant === 'NO2'),
                  },
                  {
                    label: 'O3 · Ground-Level Ozone',
                    value: report.current.o3,
                    unit: 'µg/m³',
                    who24h: report.whoComparisons.find((w) => w.pollutant === 'O3'),
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-5"
                  >
                    <p className="text-xs font-medium text-[#4A5D52]">{item.label}</p>
                    <div className="mt-2 flex items-baseline gap-1.5">
                      <span className="font-mono text-3xl font-semibold tabular-nums text-[#172D21]">
                        {formatNumeric(item.value, 1)}
                      </span>
                      {item.value !== null && (
                        <span className="font-mono text-xs text-[#4A5D52]">{item.unit}</span>
                      )}
                    </div>
                    <p className="mt-2 font-mono text-xs tabular-nums text-[#3F5949]">
                      {item.who24h && item.who24h.observedAverage !== null
                        ? `${item.who24h.averagingPeriod}: ${item.who24h.observedAverage} µg/m³ (WHO 2021: ${item.who24h.whoGuideline2021})`
                        : 'Current hourly model estimate'}
                    </p>
                  </div>
                ))}
              </div>

              {/* Trend & Best Window Callout */}
              <section className="rounded-xl border border-[#244936]/15 bg-[#E8EDE1]/80 p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#244936]">
                      <Compass className="h-4 w-4" aria-hidden="true" />
                      <span>
                        12-Hour Trend:{' '}
                        {report.trend.direction === 'unavailable'
                          ? 'Unavailable'
                          : report.trend.direction.charAt(0).toUpperCase() +
                            report.trend.direction.slice(1)}
                      </span>
                    </div>
                    <p className="text-sm text-[#172D21]">{report.trend.summary}</p>
                    {report.trend.bestWindow && (
                      <p className="text-xs text-[#3F5949]">
                        Lowest modelled PM2.5 window (next 24h):{' '}
                        <strong className="font-mono tabular-nums text-[#172D21]">
                          {formatHourShort(report.trend.bestWindow.startTime)}–
                          {formatHourShort(report.trend.bestWindow.endTime)}
                        </strong>{' '}
                        ({report.trend.bestWindow.rationale})
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigateModule('assistant')}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#244936] px-4 py-2 text-xs font-medium text-[#F5F0E3] hover:bg-[#172D21] transition-colors whitespace-nowrap cursor-pointer sm:min-h-[40px]"
                    >
                      <span>Ask Air Assistant</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateModule('intelligence')}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#244936]/25 bg-[#FCF9F2] px-4 py-2 text-xs font-medium text-[#244936] hover:bg-[#DCE5D3] transition-colors whitespace-nowrap cursor-pointer sm:min-h-[40px]"
                    >
                      <span>WHO Comparison</span>
                    </button>
                  </div>
                </div>
              </section>
            </div>
          </div>

          {/* 48-Hour Hourly Forecast Chart */}
          <HourlyTrendChart hourly={report.hourly} bestWindow={report.trend.bestWindow} />

          {/* Explicit Model vs Physical Station Provenance Note */}
          <section className="rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-5 text-xs leading-relaxed text-[#3F5949]">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <strong className="text-sm font-semibold text-[#172D21]">
                Measurement Transparency &amp; Data Provenance
              </strong>
              <span className="font-mono tabular-nums">
                Fetched {new Date(report.provenance.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                {report.provenance.cached ? ' · Cached (15m window)' : ' · Live upstream fetch'}
              </span>
            </div>
            <p className="mt-2">
              <strong className="text-[#172D21]">Source:</strong> {report.provenance.airQualitySource} and{' '}
              {report.provenance.weatherSource}. {report.provenance.stationDisclaimer}
            </p>
          </section>
        </>
      )}
    </div>
  );
};
