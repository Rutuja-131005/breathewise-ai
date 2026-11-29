import type {
  FilterMaintenanceState,
  ImpactRecord,
  SelectedLocation,
  UserProfile,
} from '../types/breathewise';

const PROFILE_KEY = 'breathewise_profile_v1';
const IMPACT_KEY = 'breathewise_impact_records_v1';
const FILTER_KEY = 'breathewise_hepa_filter_v1';
const LOCATION_KEY = 'breathewise_selected_location_v1';

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const PRESET_CITIES: SelectedLocation[] = [
  {
    name: 'New Delhi',
    admin1: 'Delhi',
    country: 'India',
    countryCode: 'IN',
    latitude: 28.6139,
    longitude: 77.209,
    timezone: 'Asia/Kolkata',
  },
  {
    name: 'Mumbai',
    admin1: 'Maharashtra',
    country: 'India',
    countryCode: 'IN',
    latitude: 19.076,
    longitude: 72.8777,
    timezone: 'Asia/Kolkata',
  },
  {
    name: 'Bengaluru',
    admin1: 'Karnataka',
    country: 'India',
    countryCode: 'IN',
    latitude: 12.9716,
    longitude: 77.5946,
    timezone: 'Asia/Kolkata',
  },
  {
    name: 'London',
    admin1: 'England',
    country: 'United Kingdom',
    countryCode: 'GB',
    latitude: 51.5074,
    longitude: -0.1278,
    timezone: 'Europe/London',
  },
  {
    name: 'New York',
    admin1: 'New York',
    country: 'United States',
    countryCode: 'US',
    latitude: 40.7128,
    longitude: -74.006,
    timezone: 'America/New_York',
  },
];

export const DEFAULT_LOCATION: SelectedLocation = PRESET_CITIES[0];

export const DEFAULT_FILTER_STATE: FilterMaintenanceState = {
  hasPurifier: true,
  modelLabel: 'Bedroom True HEPA (H13)',
  installedDate: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  lifespanDays: 180,
  dailyHours: 10,
};

function safeReadJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteJson<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadProfile(): UserProfile | null {
  const data = safeReadJson<UserProfile>(PROFILE_KEY);
  if (!data || !data.location || typeof data.location.latitude !== 'number') {
    return null;
  }
  return data;
}

export function saveProfile(profile: UserProfile): boolean {
  saveSelectedLocation(profile.location);
  return safeWriteJson(PROFILE_KEY, profile);
}

export function clearProfile(): void {
  try {
    window.localStorage.removeItem(PROFILE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadSelectedLocation(): SelectedLocation {
  const saved = safeReadJson<SelectedLocation>(LOCATION_KEY);
  if (
    saved &&
    typeof saved.name === 'string' &&
    typeof saved.latitude === 'number' &&
    typeof saved.longitude === 'number'
  ) {
    return saved;
  }
  const profile = loadProfile();
  return profile?.location ?? DEFAULT_LOCATION;
}

export function saveSelectedLocation(location: SelectedLocation): boolean {
  return safeWriteJson(LOCATION_KEY, location);
}

export function loadImpactRecords(): ImpactRecord[] {
  const records = safeReadJson<ImpactRecord[]>(IMPACT_KEY);
  if (!Array.isArray(records)) return [];
  return records.filter(
    (item) =>
      item &&
      typeof item.id === 'string' &&
      typeof item.date === 'string' &&
      typeof item.co2AvoidedKg === 'number'
  );
}

export function saveImpactRecords(records: ImpactRecord[]): boolean {
  return safeWriteJson(IMPACT_KEY, records);
}

export function loadFilterState(): FilterMaintenanceState {
  const saved = safeReadJson<FilterMaintenanceState>(FILTER_KEY);
  if (
    saved &&
    typeof saved.installedDate === 'string' &&
    typeof saved.lifespanDays === 'number'
  ) {
    return saved;
  }
  return DEFAULT_FILTER_STATE;
}

export function saveFilterState(state: FilterMaintenanceState): boolean {
  return safeWriteJson(FILTER_KEY, state);
}
