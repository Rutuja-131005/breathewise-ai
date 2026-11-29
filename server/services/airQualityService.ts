import type {
  AirQualityResponse,
  AqiScaleInterpretation,
  HourlyAirQualityPoint,
} from '../../src/types/breathewise.js';
import {
  EU_AQI_THRESHOLDS,
  US_AQI_THRESHOLDS,
  interpretEuropeanAqi,
  interpretUsAqi,
} from '../../src/utils/aqiThresholds.js';
import { formatHourForTimezone } from '../../src/utils/formatting.js';
import { TtlCache } from '../utils/cache.js';
import { HttpError } from '../utils/errors.js';
import { fetchWithTimeout, sanitizeText, toFiniteOrNull } from '../utils/validation.js';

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
    options?: { countryCode?: string; timezone?: string; bypassCache?: boolean }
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

export function clearAirQualityCache(): void {
  aqCache.clear();
}

export { interpretEuropeanAqi, interpretUsAqi } from '../../src/utils/aqiThresholds.js';

function isTimestampStale(observedAt: string | null): boolean {
  if (!observedAt) return true;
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
    options?: { countryCode?: string; timezone?: string; bypassCache?: boolean }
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

    return aqCache.coalesce(cacheKey, async () => {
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
          throw new HttpError(504, 'Open-Meteo Air Quality API request timed out.');
        }
        throw new HttpError(502, 'Could not connect to Open-Meteo Air Quality API.');
      }

      if (response.status === 429) {
        throw new HttpError(
          429,
          'Open-Meteo Air Quality rate limit exceeded. Please try again shortly.'
        );
      }

      if (!response.ok) {
        throw new HttpError(
          502,
          `Open-Meteo Air Quality API returned HTTP ${response.status}.`
        );
      }

      let data: OpenMeteoAqPayload;
      try {
        data = (await response.json()) as OpenMeteoAqPayload;
      } catch {
        throw new HttpError(502, 'Open-Meteo Air Quality API returned malformed JSON.');
      }

      const current = data?.current;
      if (!current || typeof current !== 'object') {
        throw new HttpError(
          502,
          'Open-Meteo Air Quality API returned no current air-quality observations.'
        );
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

      const hourlyTimes = Array.isArray(data.hourly?.time) ? data.hourly.time : [];
      const nowIsoHour = new Date().toISOString().slice(0, 13);
      let startIdx = hourlyTimes.findIndex(
        (t) => typeof t === 'string' && t.slice(0, 13) >= nowIsoHour
      );
      if (startIdx < 0) startIdx = 0;

      const hourly: HourlyAirQualityPoint[] = [];
      for (let i = startIdx; i < Math.min(startIdx + 24, hourlyTimes.length); i++) {
        const rawTime = hourlyTimes[i];
        if (typeof rawTime !== 'string') continue;
        const isoTime = rawTime.endsWith('Z') ? rawTime : `${rawTime}Z`;
        hourly.push({
          time: isoTime,
          hourLabel: formatHourForTimezone(isoTime, options?.timezone),
          pm25: toFiniteOrNull(data.hourly?.pm2_5?.[i]),
          pm10: toFiniteOrNull(data.hourly?.pm10?.[i]),
          usAqi: toFiniteOrNull(data.hourly?.us_aqi?.[i]),
          europeanAqi: toFiniteOrNull(data.hourly?.european_aqi?.[i]),
          no2: toFiniteOrNull(data.hourly?.nitrogen_dioxide?.[i]),
          ozone: toFiniteOrNull(data.hourly?.ozone?.[i]),
        });
      }

      const rawObserved =
        typeof current.time === 'string' ? sanitizeText(current.time, 40) : '';
      const observedAt = rawObserved
        ? rawObserved.endsWith('Z')
          ? rawObserved
          : `${rawObserved}Z`
        : null;

      const result: AirQualityResponse = {
        provider: this.displayName,
        providerAdapter: this.id,
        fetchedAt: new Date().toISOString(),
        observedAt,
        timezone: sanitizeText(data.timezone, 32) || 'GMT',
        cached: false,
        stale: isTimestampStale(observedAt),
        latitude:
          typeof data.latitude === 'number' && Number.isFinite(data.latitude)
            ? data.latitude
            : latitude,
        longitude:
          typeof data.longitude === 'number' && Number.isFinite(data.longitude)
            ? data.longitude
            : longitude,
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
    });
  }
}

export const airQualityProvider: AirQualityProviderAdapter =
  new OpenMeteoAirQualityAdapter();
