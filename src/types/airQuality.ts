export type AppModule =
  | 'monitor'
  | 'intelligence'
  | 'assistant'
  | 'indoor'
  | 'routines';

export interface CityLocation {
  id: number | string;
  name: string;
  admin1?: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  population?: number;
}

export interface HourlyAirPoint {
  time: string;
  usAqi: number | null;
  europeanAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  o3: number | null;
  temperatureC: number | null;
  humidityPct: number | null;
  windSpeedKmh: number | null;
}

export interface WhoComparisonMetric {
  pollutant: 'PM2.5' | 'PM10' | 'NO2' | 'O3';
  formula: string;
  averagingPeriod: '24-hour mean' | '8-hour daily max mean';
  observedAverage: number | null;
  unit: 'µg/m³';
  whoGuideline2021: number;
  ratioToGuideline: number | null;
  validHoursCount: number;
  requiredHours: number;
  status: 'below-guideline' | 'above-guideline' | 'unavailable';
  note: string;
}

export interface VentilationWindow {
  startTime: string;
  endTime: string;
  avgPm25: number | null;
  avgUsAqi: number | null;
  avgWindKmh: number | null;
  rationale: string;
}

export interface AirQualityReport {
  location: {
    name: string;
    country?: string;
    admin1?: string;
    latitude: number;
    longitude: number;
    timezone: string;
  };
  provenance: {
    airQualitySource: string;
    weatherSource: string;
    measurementType: 'Model-based atmospheric forecast & reanalysis';
    stationDisclaimer: string;
    fetchedAt: string;
    observationTime: string;
    cached: boolean;
  };
  current: {
    usAqi: number | null;
    europeanAqi: number | null;
    pm25: number | null;
    pm10: number | null;
    no2: number | null;
    o3: number | null;
    temperatureC: number | null;
    humidityPct: number | null;
    windSpeedKmh: number | null;
    windDirectionDeg: number | null;
    surfacePressureHpa: number | null;
  };
  trend: {
    direction: 'rising' | 'improving' | 'steady' | 'unavailable';
    summary: string;
    next12hAvgPm25: number | null;
    baselinePm25: number | null;
    bestWindow: VentilationWindow | null;
  };
  whoComparisons: WhoComparisonMetric[];
  hourly: HourlyAirPoint[];
}

export type CommutePreference =
  | 'walking-cycling'
  | 'public-transit'
  | 'personal-vehicle'
  | 'remote-home'
  | 'mixed';

export type ActivityPreference =
  | 'morning-outdoors'
  | 'afternoon-outdoors'
  | 'mostly-indoors'
  | 'family-school-runs';

export type HouseholdSensitivity =
  | 'family-children'
  | 'older-adults-sensitive'
  | 'shared-apartment'
  | 'general';

export type CookingSetup =
  | 'electric-induction'
  | 'gas-with-exhaust'
  | 'gas-no-exhaust'
  | 'mixed-solid-fuel';

export interface UserPreferences {
  commute: CommutePreference;
  activity: ActivityPreference;
  household: HouseholdSensitivity;
  cooking: CookingSetup;
  hasAirPurifier: boolean;
  householdNotes: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  followUps?: string[];
}

export interface GuidanceItem {
  category: string;
  title: string;
  action: string;
  whyItHelps: string;
  conditionDependency: string;
}

export interface PersonalizedGuidanceResponse {
  generatedAt: string;
  conditionSummary: string;
  outdoorPrecaution: string;
  indoorWellness: GuidanceItem[];
  sustainableRoutines: GuidanceItem[];
  cached: boolean;
}
