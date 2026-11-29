import type {
  AirQualityResponse,
  AqiScale,
  CommuteCalculationRequest,
  CommuteMethod,
  EmissionFactors,
  HourlyAirQualityPoint,
  IndoorFacility,
  OutdoorActivity,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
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

function stripControlChars(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    out += code <= 0x1f || code === 0x7f ? ' ' : value[i];
  }
  return out;
}

export function sanitizeText(input: unknown, maxLength: number): string {
  if (typeof input !== 'string') return '';
  return stripControlChars(input)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function toFiniteOrNull(val: unknown, decimals = 1): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Number(val.toFixed(decimals));
  }
  return null;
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

  if (
    errors.length > 0 ||
    !location ||
    householdSize === null ||
    commuteDistanceKm === null ||
    !commuteMethod ||
    !workArrangement
  ) {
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

export function sanitizeEmissionFactorsInput(
  raw: unknown
): Partial<EmissionFactors> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const result: Partial<EmissionFactors> = {};
  const keys: Array<keyof EmissionFactors> = [
    'private_vehicle',
    'carpool',
    'public_transit',
    'cycling',
    'walking',
  ];
  for (const key of keys) {
    const val = parseBoundedNumber(obj[key], 0, 1000);
    if (val !== null) {
      result[key] = Number(val.toFixed(1));
    }
  }
  return result;
}

export function sanitizeAirQualityContextInput(
  raw: unknown
): CommuteCalculationRequest['airQualityContext'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const usAqi = obj.usAqi === null ? null : parseBoundedNumber(obj.usAqi, 0, 500);
  const pm25 = obj.pm25 === null ? null : parseBoundedNumber(obj.pm25, 0, 2000);
  const observedAt = sanitizeText(obj.observedAt, 40) || null;
  return { usAqi, pm25, observedAt };
}

function sanitizePollutantNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  return NaN;
}

/**
 * Sanitizes client-submitted AirQualityResponse snapshots for deterministic
 * evaluation while preserving out-of-range numeric markers so the engine's
 * validator can reject invalid readings rather than silently coercing them.
 */
export function sanitizeAirQualityPayload(raw: unknown): AirQualityResponse | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const pollutants =
    obj.pollutants && typeof obj.pollutants === 'object'
      ? (obj.pollutants as Record<string, unknown>)
      : {};
  const readPollutant = (key: string, defaultLabel: string) => {
    const p =
      pollutants[key] && typeof pollutants[key] === 'object'
        ? (pollutants[key] as Record<string, unknown>)
        : {};
    return {
      value: sanitizePollutantNumber(p.value),
      unit: sanitizeText(p.unit, 16) || 'µg/m³',
      label: sanitizeText(p.label, 48) || defaultLabel,
    };
  };

  const usObj =
    obj.usAqi && typeof obj.usAqi === 'object' ? (obj.usAqi as Record<string, unknown>) : {};
  const euObj =
    obj.europeanAqi && typeof obj.europeanAqi === 'object'
      ? (obj.europeanAqi as Record<string, unknown>)
      : {};

  const hourlyRaw = Array.isArray(obj.hourly) ? obj.hourly.slice(0, 48) : [];
  const hourly: HourlyAirQualityPoint[] = hourlyRaw
    .filter((pt): pt is Record<string, unknown> => Boolean(pt) && typeof pt === 'object')
    .map((pt) => ({
      time: sanitizeText(pt.time, 40),
      hourLabel: sanitizeText(pt.hourLabel, 24),
      pm25: toFiniteOrNull(pt.pm25),
      pm10: toFiniteOrNull(pt.pm10),
      usAqi: toFiniteOrNull(pt.usAqi),
      europeanAqi: toFiniteOrNull(pt.europeanAqi),
      no2: toFiniteOrNull(pt.no2),
      ozone: toFiniteOrNull(pt.ozone),
    }));

  return {
    provider: sanitizeText(obj.provider, 80) || 'Open-Meteo Air Quality API',
    providerAdapter:
      obj.providerAdapter === 'cpcb-adapter-ready' ? 'cpcb-adapter-ready' : 'open-meteo',
    fetchedAt: sanitizeText(obj.fetchedAt, 40) || new Date().toISOString(),
    observedAt: sanitizeText(obj.observedAt, 40) || null,
    timezone: sanitizeText(obj.timezone, 64) || 'GMT',
    cached: Boolean(obj.cached),
    stale: Boolean(obj.stale),
    latitude: parseLatitude(obj.latitude) ?? 0,
    longitude: parseLongitude(obj.longitude) ?? 0,
    usAqi: {
      scale: 'us_aqi',
      scaleName: sanitizeText(usObj.scaleName, 64) || 'US EPA AQI (via Open-Meteo)',
      provider: sanitizeText(usObj.provider, 64) || 'Open-Meteo Air Quality API',
      value: sanitizePollutantNumber(usObj.value),
      category: sanitizeText(usObj.category, 48) || 'Unavailable',
      severity:
        typeof usObj.severity === 'string'
          ? (sanitizeText(usObj.severity, 24) as AirQualityResponse['usAqi']['severity'])
          : 'unavailable',
      maxScaleLabel: sanitizeText(usObj.maxScaleLabel, 20) || '0–500',
      isOfficialIndiaCpcb: false,
      regionalNotice: sanitizeText(usObj.regionalNotice, 200) || undefined,
    },
    europeanAqi: {
      scale: 'european_aqi',
      scaleName: sanitizeText(euObj.scaleName, 64) || 'European AQI (via Open-Meteo)',
      provider: sanitizeText(euObj.provider, 64) || 'Open-Meteo Air Quality API',
      value: sanitizePollutantNumber(euObj.value),
      category: sanitizeText(euObj.category, 48) || 'Unavailable',
      severity:
        typeof euObj.severity === 'string'
          ? (sanitizeText(
              euObj.severity,
              24
            ) as AirQualityResponse['europeanAqi']['severity'])
          : 'unavailable',
      maxScaleLabel: sanitizeText(euObj.maxScaleLabel, 20) || '0–100+',
      isOfficialIndiaCpcb: false,
      regionalNotice: sanitizeText(euObj.regionalNotice, 200) || undefined,
    },
    pollutants: {
      pm25: readPollutant('pm25', 'PM2.5 Fine Particulates'),
      pm10: readPollutant('pm10', 'PM10 Coarse Particulates'),
      no2: readPollutant('no2', 'Nitrogen Dioxide (NO₂)'),
      ozone: readPollutant('ozone', 'Ground-Level Ozone (O₃)'),
      co: readPollutant('co', 'Carbon Monoxide (CO)'),
    },
    hourly,
    missingFields: Array.isArray(obj.missingFields)
      ? obj.missingFields.slice(0, 10).map((f) => sanitizeText(f, 32)).filter(Boolean)
      : [],
  };
}

export function sanitizeWeatherPayload(raw: unknown): WeatherResponse | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  return {
    provider: sanitizeText(obj.provider, 80) || 'Open-Meteo Weather API',
    fetchedAt: sanitizeText(obj.fetchedAt, 40) || new Date().toISOString(),
    observedAt: sanitizeText(obj.observedAt, 40) || null,
    timezone: sanitizeText(obj.timezone, 64) || 'GMT',
    cached: Boolean(obj.cached),
    temperatureC: sanitizePollutantNumber(obj.temperatureC),
    relativeHumidityPct: sanitizePollutantNumber(obj.relativeHumidityPct),
    windSpeedKmh: sanitizePollutantNumber(obj.windSpeedKmh),
    weatherCode:
      typeof obj.weatherCode === 'number' && Number.isFinite(obj.weatherCode)
        ? obj.weatherCode
        : null,
    weatherCondition: sanitizeText(obj.weatherCondition, 64) || 'Condition unavailable',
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
