import type {
  AirQualityResponse,
  AqiScaleInterpretation,
  HourlyAirQualityPoint,
} from '../../src/types/breathewise.js';
import { TtlCache } from '../utils/cache.js';
import { fetchWithTimeout } from '../utils/validation.js';

const aqCache = new TtlCache<AirQualityResponse>(200);
const AQ_TTL_MS = 10 * 60 * 1000; // 10 minutes
const STALE_THRESHOLD_MS = 90 * 60 * 1000; // 90 minutes

/**
 * Provider-adapter contract so a verified India CPCB AQI data adapter
 * can be registered in the future without changing downstream consumers.
 */
export interface AirQualityProviderAdapter {
  readonly id: 'open-meteo' | 'cpcb-adapter-ready';
  readonly displayName: string;
  fetchAirQuality(
    latitude: number,
    longitude: number,
    options?: { countryCode?: string; bypassCache?: boolean }
  ): Promise<AirQualityResponse>;
}

interface OpenMeteoAqPayload {
  latitude?: number;
  longitude?: number;
  timezone?: string;
  current?: {
    time?: string;
    pm2_5?: number | null;
    pm10?: number | null;
    nitrogen_dioxide?: number | null;
    ozone?: number | null;
    carbon_monoxide?: number | null;
    us_aqi?: number | null;
    european_aqi?: number | null;
  };
  hourly?: {
    time?: string[];
    pm2_5?: Array<number | null>;
    pm10?: Array<number | null>;
    nitrogen_dioxide?: Array<number | null>;
    ozone?: Array<number | null>;
    us_aqi?: Array<number | null>;
    european_aqi?: Array<number | null>;
  };
}

function toFiniteOrNull(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Number(val.toFixed(1));
  }
  return null;
}

export function interpretUsAqi(
  value: number | null,
  countryCode?: string
): AqiScaleInterpretation {
  const isIndia = (countryCode || '').toUpperCase() === 'IN';
  const regionalNotice = isIndia
    ? 'Displayed using Open-Meteo US AQI (0–500 scale), not India’s official CPCB National AQI. Architecture supports adding a verified CPCB adapter.'
    : undefined;

  if (value === null) {
    return {
      scale: 'us_aqi',
      scaleName: 'US EPA AQI (via Open-Meteo)',
      provider: 'Open-Meteo Air Quality API',
      value: null,
      category: 'Unavailable',
      severity: 'unavailable',
      maxScaleLabel: '0–500',
      isOfficialIndiaCpcb: false,
      regionalNotice,
    };
  }

  let category = 'Good';
  let severity: AqiScaleInterpretation['severity'] = 'good';

  if (value <= 50) {
    category = 'Good';
    severity = 'good';
  } else if (value <= 100) {
    category = 'Moderate';
    severity = 'moderate';
  } else if (value <= 150) {
    category = 'Unhealthy for Sensitive Groups';
    severity = 'sensitive';
  } else if (value <= 200) {
    category = 'Unhealthy';
    severity = 'unhealthy';
  } else if (value <= 300) {
    category = 'Very Unhealthy';
    severity = 'very_unhealthy';
  } else {
    category = 'Hazardous';
    severity = 'hazardous';
  }

  return {
    scale: 'us_aqi',
    scaleName: 'US EPA AQI (via Open-Meteo)',
    provider: 'Open-Meteo Air Quality API',
    value: Math.round(value),
    category,
    severity,
    maxScaleLabel: '0–500',
    isOfficialIndiaCpcb: false,
    regionalNotice,
  };
}

export function interpretEuropeanAqi(
  value: number | null,
  countryCode?: string
): AqiScaleInterpretation {
  const isIndia = (countryCode || '').toUpperCase() === 'IN';
  const regionalNotice = isIndia
    ? 'Displayed using Open-Meteo European AQI (0–100+ EEA scale), not India’s official CPCB National AQI.'
    : undefined;

  if (value === null) {
    return {
      scale: 'european_aqi',
      scaleName: 'European AQI (via Open-Meteo)',
      provider: 'Open-Meteo Air Quality API',
      value: null,
      category: 'Unavailable',
      severity: 'unavailable',
      maxScaleLabel: '0–100+',
      isOfficialIndiaCpcb: false,
      regionalNotice,
    };
  }

  let category = 'Good';
  let severity: AqiScaleInterpretation['severity'] = 'good';

  if (value <= 20) {
    category = 'Good';
    severity = 'good';
  } else if (value <= 40) {
    category = 'Fair';
    severity = 'moderate';
  } else if (value <= 60) {
    category = 'Moderate';
    severity = 'sensitive';
  } else if (value <= 80) {
    category = 'Poor';
    severity = 'unhealthy';
  } else if (value <= 100) {
    category = 'Very Poor';
    severity = 'very_unhealthy';
  } else {
    category = 'Extremely Poor';
    severity = 'hazardous';
  }

  return {
    scale: 'european_aqi',
    scaleName: 'European AQI (via Open-Meteo)',
    provider: 'Open-Meteo Air Quality API',
    value: Math.round(value),
    category,
    severity,
    maxScaleLabel: '0–100+',
    isOfficialIndiaCpcb: false,
    regionalNotice,
  };
}

function isTimestampStale(observedAt: string | null): boolean {
  if (!observedAt) return true;
  // Open-Meteo returns local ISO string without offset when timezone=auto or UTC with timezone=GMT.
  // We query timezone=GMT for reliable staleness comparison.
  const parsed = Date.parse(observedAt.endsWith('Z') ? observedAt : `${observedAt}Z`);
  if (!Number.isFinite(parsed)) return true;
  return Date.now() - parsed > STALE_THRESHOLD_MS;
}

class OpenMeteoAirQualityAdapter implements AirQualityProviderAdapter {
  readonly id = 'open-meteo' as const;
  readonly displayName = 'Open-Meteo Air Quality API (CAMS / Global Ensemble)';

  async fetchAirQuality(
    latitude: number,
    longitude: number,
    options?: { countryCode?: string; bypassCache?: boolean }
  ): Promise<AirQualityResponse> {
    const cacheKey = `${latitude.toFixed(3)},${longitude.toFixed(3)},${(options?.countryCode || '').toUpperCase()}`;

    if (!options?.bypassCache) {
      const cached = aqCache.get(cacheKey);
      if (cached) {
        return {
          ...cached,
          cached: true,
          stale: isTimestampStale(cached.observedAt),
        };
      }
    }

    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current:
        'pm2_5,pm10,nitrogen_dioxide,ozone,carbon_monoxide,us_aqi,european_aqi',
      hourly: 'pm2_5,pm10,nitrogen_dioxide,ozone,us_aqi,european_aqi',
      forecast_days: '2',
      timezone: 'GMT',
    });

    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?${params.toString()}`;

    let response: globalThis.Response;
    try {
      response = await fetchWithTimeout(url, 8000);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Open-Meteo Air Quality API request timed out.');
      }
      throw new Error('Could not connect to Open-Meteo Air Quality API.');
    }

    if (response.status === 429) {
      throw new Error('Open-Meteo Air Quality rate limit exceeded. Please try again shortly.');
    }

    if (!response.ok) {
      throw new Error(`Open-Meteo Air Quality API returned HTTP ${response.status}.`);
    }

    const data = (await response.json()) as OpenMeteoAqPayload;
    const current = data.current;

    if (!current) {
      throw new Error('Open-Meteo Air Quality API returned no current air-quality observations.');
    }

    const pm25 = toFiniteOrNull(current.pm2_5);
    const pm10 = toFiniteOrNull(current.pm10);
    const no2 = toFiniteOrNull(current.nitrogen_dioxide);
    const ozone = toFiniteOrNull(current.ozone);
    const co = toFiniteOrNull(current.carbon_monoxide);
    const usAqiRaw = toFiniteOrNull(current.us_aqi);
    const euAqiRaw = toFiniteOrNull(current.european_aqi);

    const missingFields: string[] = [];
    if (pm25 === null) missingFields.push('PM2.5');
    if (pm10 === null) missingFields.push('PM10');
    if (no2 === null) missingFields.push('NO2');
    if (ozone === null) missingFields.push('Ozone (O3)');
    if (co === null) missingFields.push('Carbon Monoxide (CO)');
    if (usAqiRaw === null) missingFields.push('US AQI');
    if (euAqiRaw === null) missingFields.push('European AQI');

    // Extract next 24 hourly forecast points starting near current UTC hour
    const hourlyTimes = data.hourly?.time ?? [];
    const nowIsoHour = new Date().toISOString().slice(0, 13); // YYYY-MM-DDTHH
    let startIdx = hourlyTimes.findIndex((t) => t.slice(0, 13) >= nowIsoHour);
    if (startIdx < 0) startIdx = 0;

    const hourly: HourlyAirQualityPoint[] = [];
    for (let i = startIdx; i < Math.min(startIdx + 24, hourlyTimes.length); i++) {
      const rawTime = hourlyTimes[i];
      hourly.push({
        time: rawTime.endsWith('Z') ? rawTime : `${rawTime}Z`,
        hourLabel: `${rawTime.slice(11, 16)} UTC`,
        pm25: toFiniteOrNull(data.hourly?.pm2_5?.[i]),
        pm10: toFiniteOrNull(data.hourly?.pm10?.[i]),
        usAqi: toFiniteOrNull(data.hourly?.us_aqi?.[i]),
        europeanAqi: toFiniteOrNull(data.hourly?.european_aqi?.[i]),
        no2: toFiniteOrNull(data.hourly?.nitrogen_dioxide?.[i]),
        ozone: toFiniteOrNull(data.hourly?.ozone?.[i]),
      });
    }

    const observedAt = current.time
      ? current.time.endsWith('Z')
        ? current.time
        : `${current.time}Z`
      : null;

    const result: AirQualityResponse = {
      provider: this.displayName,
      providerAdapter: this.id,
      fetchedAt: new Date().toISOString(),
      observedAt,
      timezone: data.timezone || 'GMT',
      cached: false,
      stale: isTimestampStale(observedAt),
      latitude: data.latitude ?? latitude,
      longitude: data.longitude ?? longitude,
      usAqi: interpretUsAqi(usAqiRaw, options?.countryCode),
      europeanAqi: interpretEuropeanAqi(euAqiRaw, options?.countryCode),
      pollutants: {
        pm25: { value: pm25, unit: 'µg/m³', label: 'PM2.5 Fine Particulates' },
        pm10: { value: pm10, unit: 'µg/m³', label: 'PM10 Coarse Particulates' },
        no2: { value: no2, unit: 'µg/m³', label: 'Nitrogen Dioxide (NO₂)' },
        ozone: { value: ozone, unit: 'µg/m³', label: 'Ground-Level Ozone (O₃)' },
        co: { value: co, unit: 'µg/m³', label: 'Carbon Monoxide (CO)' },
      },
      hourly,
      missingFields,
    };

    aqCache.set(cacheKey, result, AQ_TTL_MS);
    return result;
  }
}

export const airQualityProvider: AirQualityProviderAdapter =
  new OpenMeteoAirQualityAdapter();
