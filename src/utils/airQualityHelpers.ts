import type {
  ActivityPreference,
  CityLocation,
  CommutePreference,
  CookingSetup,
  HouseholdSensitivity,
  UserPreferences,
} from '../types/airQuality';

export const PRESET_CITIES: CityLocation[] = [
  {
    id: 'delhi',
    name: 'New Delhi',
    admin1: 'Delhi',
    country: 'India',
    latitude: 28.6139,
    longitude: 77.209,
    timezone: 'Asia/Kolkata',
  },
  {
    id: 'lahore',
    name: 'Lahore',
    admin1: 'Punjab',
    country: 'Pakistan',
    latitude: 31.5497,
    longitude: 74.3436,
    timezone: 'Asia/Karachi',
  },
  {
    id: 'beijing',
    name: 'Beijing',
    admin1: 'Beijing',
    country: 'China',
    latitude: 39.9042,
    longitude: 116.4074,
    timezone: 'Asia/Shanghai',
  },
  {
    id: 'london',
    name: 'London',
    admin1: 'England',
    country: 'United Kingdom',
    latitude: 51.5074,
    longitude: -0.1278,
    timezone: 'Europe/London',
  },
  {
    id: 'los-angeles',
    name: 'Los Angeles',
    admin1: 'California',
    country: 'United States',
    latitude: 34.0522,
    longitude: -118.2437,
    timezone: 'America/Los_Angeles',
  },
  {
    id: 'tokyo',
    name: 'Tokyo',
    admin1: 'Tokyo',
    country: 'Japan',
    latitude: 35.6762,
    longitude: 139.6503,
    timezone: 'Asia/Tokyo',
  },
];

export const DEFAULT_PREFERENCES: UserPreferences = {
  commute: 'public-transit',
  activity: 'morning-outdoors',
  household: 'family-children',
  cooking: 'gas-with-exhaust',
  hasAirPurifier: false,
  householdNotes: '',
};

const PREFS_STORAGE_KEY = 'nabhantara_user_preferences_v1';
const CITY_STORAGE_KEY = 'nabhantara_selected_city_v1';

export function loadSavedPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadSavedCity(): CityLocation {
  try {
    const raw = localStorage.getItem(CITY_STORAGE_KEY);
    if (!raw) return PRESET_CITIES[0];
    const parsed = JSON.parse(raw) as Partial<CityLocation>;
    if (
      typeof parsed.name === 'string' &&
      typeof parsed.latitude === 'number' &&
      typeof parsed.longitude === 'number'
    ) {
      return parsed as CityLocation;
    }
    return PRESET_CITIES[0];
  } catch {
    return PRESET_CITIES[0];
  }
}

export function saveCity(city: CityLocation): void {
  try {
    localStorage.setItem(CITY_STORAGE_KEY, JSON.stringify(city));
  } catch {
    // Ignore storage errors
  }
}

export interface AqiScaleDescriptor {
  label: string;
  range: string;
  summary: string;
  textColor: string;
  surfaceBg: string;
  borderColor: string;
  barColor: string;
}

export const US_AQI_SCALE_BANDS: AqiScaleDescriptor[] = [
  {
    label: 'Good',
    range: '0–50',
    summary: 'Low ambient pollution burden for general outdoor activity.',
    textColor: 'text-[#244936]',
    surfaceBg: 'bg-[#DCE5D3]',
    borderColor: 'border-[#244936]/25',
    barColor: '#244936',
  },
  {
    label: 'Moderate',
    range: '51–100',
    summary: 'Acceptable overall; unusually sensitive individuals may notice mild irritation.',
    textColor: 'text-[#4D5E2A]',
    surfaceBg: 'bg-[#E9ECD6]',
    borderColor: 'border-[#6E803D]/30',
    barColor: '#6E803D',
  },
  {
    label: 'Unhealthy for Sensitive Groups',
    range: '101–150',
    summary: 'Children, older adults, and people with asthma or heart conditions should shorten heavy outdoor exertion.',
    textColor: 'text-[#854D0E]',
    surfaceBg: 'bg-[#F7E8CC]',
    borderColor: 'border-[#B45309]/30',
    barColor: '#B45309',
  },
  {
    label: 'Unhealthy',
    range: '151–200',
    summary: 'Everyone should scale back prolonged or vigorous outdoor exertion and favor cleaner indoor air.',
    textColor: 'text-[#9A3412]',
    surfaceBg: 'bg-[#F5DDD2]',
    borderColor: 'border-[#C2410C]/35',
    barColor: '#C2410C',
  },
  {
    label: 'Very Unhealthy',
    range: '201–300',
    summary: 'Significant urban smog alert; move exercise indoors, seal drafts, and filter indoor air where possible.',
    textColor: 'text-[#881337]',
    surfaceBg: 'bg-[#F2D5DC]',
    borderColor: 'border-[#9F1239]/35',
    barColor: '#9F1239',
  },
  {
    label: 'Hazardous',
    range: '301–500',
    summary: 'Severe pollution episode; avoid non-essential outdoor exposure and prioritize indoor filtration.',
    textColor: 'text-[#581C3C]',
    surfaceBg: 'bg-[#E8CBD7]',
    borderColor: 'border-[#701A45]/40',
    barColor: '#701A45',
  },
];

export function getUsAqiDescriptor(aqi: number | null): AqiScaleDescriptor {
  if (aqi === null || !Number.isFinite(aqi)) {
    return {
      label: 'Unavailable',
      range: 'N/A',
      summary: 'US AQI reading is currently unavailable for this coordinate.',
      textColor: 'text-[#4A5D52]',
      surfaceBg: 'bg-[#E8EDE1]',
      borderColor: 'border-[#244936]/15',
      barColor: '#8B9D91',
    };
  }
  if (aqi <= 50) return US_AQI_SCALE_BANDS[0];
  if (aqi <= 100) return US_AQI_SCALE_BANDS[1];
  if (aqi <= 150) return US_AQI_SCALE_BANDS[2];
  if (aqi <= 200) return US_AQI_SCALE_BANDS[3];
  if (aqi <= 300) return US_AQI_SCALE_BANDS[4];
  return US_AQI_SCALE_BANDS[5];
}

export function getEuropeanAqiLabel(eaqi: number | null): string {
  if (eaqi === null || !Number.isFinite(eaqi)) return 'Unavailable';
  if (eaqi <= 20) return 'Good (0–20)';
  if (eaqi <= 40) return 'Fair (21–40)';
  if (eaqi <= 60) return 'Moderate (41–60)';
  if (eaqi <= 80) return 'Poor (61–80)';
  if (eaqi <= 100) return 'Very Poor (81–100)';
  return 'Extremely Poor (>100)';
}

export function formatNumeric(value: number | null, decimals = 1): string {
  if (value === null || !Number.isFinite(value)) return 'Unavailable';
  return Number.isInteger(value) && decimals === 0
    ? String(value)
    : value.toFixed(decimals);
}

export function formatHourShort(isoString: string): string {
  // Open-Meteo returns local timestamps like "2026-11-27T14:00"
  const match = isoString.match(/T(\d{2}):(\d{2})/);
  if (match) {
    return `${match[1]}:${match[2]}`;
  }
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatDayHour(isoString: string): string {
  const match = isoString.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (match) {
    const monthIdx = Number(match[2]) - 1;
    const day = Number(match[3]);
    const monthLabel = MONTH_SHORT[monthIdx] ?? match[2];
    return `${monthLabel} ${day}, ${match[4]}:${match[5]}`;
  }
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export const POLLUTANT_ENCYCLOPEDIA = [
  {
    id: 'PM2.5' as const,
    name: 'Fine Particulate Matter (PM2.5)',
    sizeNote: 'Diameter ≤ 2.5 micrometres',
    whatItMeans:
      'Microscopic airborne particles and liquid droplets small enough to travel deep into the lower lungs and enter small airways.',
    winterSmogRole:
      'Primary driver of winter haze. Cold night temperatures and calm winds trap vehicle exhaust, solid-fuel heating smoke, and secondary particles near ground level.',
    dailyActivityImpact:
      'High PM2.5 increases breathing effort during brisk walks, outdoor runs, and school commutes, and easily infiltrates indoors through unsealed windows or gaps.',
  },
  {
    id: 'PM10' as const,
    name: 'Coarse Particulate Matter (PM10)',
    sizeNote: 'Diameter ≤ 10 micrometres',
    whatItMeans:
      'Inhalable coarse particles including road dust, construction debris, pollen, brake/tire wear, and larger smoke particles.',
    winterSmogRole:
      'Accumulates along busy urban corridors during dry, low-wind winter days when traffic continuously resuspends settled street dust.',
    dailyActivityImpact:
      'Irritates eyes, nose, and throat during roadside errands or cycling, and settles indoors as household dust carried on shoes and coats.',
  },
  {
    id: 'NO2' as const,
    name: 'Nitrogen Dioxide (NO2)',
    sizeNote: 'Combustion gas · Traffic marker',
    whatItMeans:
      'A reactive reddish-brown gas formed when fossil fuels burn at high temperatures in vehicle engines, power plants, and gas stoves.',
    winterSmogRole:
      'Peaks during morning and evening rush hours and near poorly ventilated gas cooking appliances; contributes to secondary particulate formation.',
    dailyActivityImpact:
      'Concentrations are highest directly beside congested roads and intersections, making side-street walking routes and kitchen exhaust fans especially effective.',
  },
  {
    id: 'O3' as const,
    name: 'Ground-Level Ozone (O3)',
    sizeNote: 'Secondary photochemical gas',
    whatItMeans:
      'Not emitted directly; forms when sunlight reacts with nitrogen oxides (NOx) and volatile organic compounds from traffic, solvents, and fuels.',
    winterSmogRole:
      'Typically peaks in sunny afternoons rather than cold foggy mornings, though sunny high-pressure winter days can still elevate afternoon ozone.',
    dailyActivityImpact:
      'Can trigger airway tightness during strenuous midday or late-afternoon outdoor exercise on bright, low-wind days.',
  },
];

export const COMMUTE_LABELS: Record<CommutePreference, string> = {
  'walking-cycling': 'Walking / Cycling',
  'public-transit': 'Public Transit (Metro / Bus)',
  'personal-vehicle': 'Personal Car / Motorbike',
  'remote-home': 'Work or Study from Home',
  mixed: 'Mixed Daily Commute',
};

export const ACTIVITY_LABELS: Record<ActivityPreference, string> = {
  'morning-outdoors': 'Morning Outdoor Exercise',
  'afternoon-outdoors': 'Afternoon / Evening Outdoors',
  'mostly-indoors': 'Mostly Indoor Routine',
  'family-school-runs': 'Family & School Runs',
};

export const HOUSEHOLD_LABELS: Record<HouseholdSensitivity, string> = {
  'family-children': 'Family with Children',
  'older-adults-sensitive': 'Older Adults / Sensitive Breathing',
  'shared-apartment': 'Shared Urban Apartment',
  general: 'General Adult Household',
};

export const COOKING_LABELS: Record<CookingSetup, string> = {
  'electric-induction': 'Electric / Induction',
  'gas-with-exhaust': 'Gas Stove with Exhaust Hood',
  'gas-no-exhaust': 'Gas Stove without Exhaust',
  'mixed-solid-fuel': 'Mixed / Solid Fuel',
};
