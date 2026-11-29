import type {
  AqiScale,
  CommuteMethod,
  IndoorFacility,
  OutdoorActivity,
  SelectedLocation,
  UserProfile,
  WorkArrangement,
} from '../../src/types/breathewise.js';

const COMMUTE_METHODS: CommuteMethod[] = [
  'private_vehicle',
  'public_transit',
  'carpool',
  'cycling',
  'walking',
  'remote',
];

const WORK_ARRANGEMENTS: WorkArrangement[] = ['on_site', 'hybrid', 'remote'];

const OUTDOOR_ACTIVITIES: OutdoorActivity[] = [
  'jogging',
  'walking',
  'cycling',
  'kids_outdoor_play',
  'gardening',
];

const INDOOR_FACILITIES: IndoorFacility[] = [
  'hepa_purifier',
  'kitchen_exhaust',
  'ac_recirculation',
  'cross_ventilation',
  'sealed_windows',
];

const AQI_SCALES: AqiScale[] = ['us_aqi', 'european_aqi'];

export function sanitizeText(input: unknown, maxLength: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function toStrictFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return null;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

export function parseLatitude(value: unknown): number | null {
  const num = toStrictFiniteNumber(value);
  if (num === null || num < -90 || num > 90) return null;
  return Number(num.toFixed(4));
}

export function parseLongitude(value: unknown): number | null {
  const num = toStrictFiniteNumber(value);
  if (num === null || num < -180 || num > 180) return null;
  return Number(num.toFixed(4));
}

export function parseBoundedNumber(
  value: unknown,
  min: number,
  max: number
): number | null {
  const num = toStrictFiniteNumber(value);
  if (num === null || num < min || num > max) return null;
  return num;
}

export function validateLocation(raw: unknown): SelectedLocation | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = sanitizeText(obj.name, 80);
  const country = sanitizeText(obj.country, 80);
  const countryCode = sanitizeText(obj.countryCode, 6).toUpperCase();
  const latitude = parseLatitude(obj.latitude);
  const longitude = parseLongitude(obj.longitude);
  if (!name || latitude === null || longitude === null) return null;

  return {
    name,
    admin1: sanitizeText(obj.admin1, 80) || undefined,
    country: country || 'Unknown',
    countryCode: countryCode || '',
    latitude,
    longitude,
    timezone: sanitizeText(obj.timezone, 64) || undefined,
  };
}

export function validateUserProfile(raw: unknown): {
  profile: UserProfile | null;
  errors: string[];
} {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { profile: null, errors: ['User profile payload is missing or invalid.'] };
  }

  const obj = raw as Record<string, unknown>;
  const location = validateLocation(obj.location);
  if (!location) {
    errors.push('A valid city location with latitude and longitude is required.');
  }

  const householdSize = parseBoundedNumber(obj.householdSize, 1, 20);
  if (householdSize === null || !Number.isInteger(householdSize)) {
    errors.push('Household size must be a whole number between 1 and 20.');
  }

  const commuteMethod = COMMUTE_METHODS.includes(obj.commuteMethod as CommuteMethod)
    ? (obj.commuteMethod as CommuteMethod)
    : null;
  if (!commuteMethod) {
    errors.push('Invalid commute method.');
  }

  const commuteDistanceKm = parseBoundedNumber(obj.commuteDistanceKm, 0, 250);
  if (commuteDistanceKm === null) {
    errors.push('Commute distance must be between 0 and 250 km.');
  } else if (commuteMethod && commuteMethod !== 'remote' && commuteDistanceKm <= 0) {
    errors.push('One-way commute distance must be greater than 0 km for non-remote commutes.');
  }

  const workArrangement = WORK_ARRANGEMENTS.includes(obj.workArrangement as WorkArrangement)
    ? (obj.workArrangement as WorkArrangement)
    : null;
  if (!workArrangement) {
    errors.push('Invalid work arrangement.');
  }

  const outdoorPreferences = Array.isArray(obj.outdoorPreferences)
    ? Array.from(
        new Set(
          obj.outdoorPreferences.filter((item): item is OutdoorActivity =>
            OUTDOOR_ACTIVITIES.includes(item as OutdoorActivity)
          )
        )
      )
    : [];

  const indoorFacilities = Array.isArray(obj.indoorFacilities)
    ? Array.from(
        new Set(
          obj.indoorFacilities.filter((item): item is IndoorFacility =>
            INDOOR_FACILITIES.includes(item as IndoorFacility)
          )
        )
      )
    : [];

  const preferredAqiScale: AqiScale = AQI_SCALES.includes(obj.preferredAqiScale as AqiScale)
    ? (obj.preferredAqiScale as AqiScale)
    : 'us_aqi';

  if (errors.length > 0 || !location || householdSize === null || commuteDistanceKm === null || !commuteMethod || !workArrangement) {
    return { profile: null, errors };
  }

  return {
    profile: {
      location,
      householdSize,
      hasChildren: Boolean(obj.hasChildren),
      hasOlderAdults: Boolean(obj.hasOlderAdults),
      commuteMethod,
      commuteDistanceKm: Number(commuteDistanceKm.toFixed(1)),
      workArrangement,
      outdoorPreferences,
      indoorFacilities,
      preferredAqiScale,
      updatedAt: sanitizeText(obj.updatedAt, 40) || new Date().toISOString(),
    },
    errors: [],
  };
}

export async function fetchWithTimeout(
  url: string,
  timeoutMs = 8000
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'BreatheWise/1.0 (Open-Meteo Client)',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}
