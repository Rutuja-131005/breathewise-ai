import type { WeatherResponse } from '../../src/types/breathewise.js';
import { TtlCache } from '../utils/cache.js';
import { HttpError } from '../utils/errors.js';
import { fetchWithTimeout, sanitizeText, toFiniteOrNull } from '../utils/validation.js';

const weatherCache = new TtlCache<WeatherResponse>(200);
const WEATHER_TTL_MS = 10 * 60 * 1000; // 10 minutes

interface OpenMeteoWeatherPayload {
  timezone?: string;
  current?: {
    time?: string;
    temperature_2m?: number | null;
    relative_humidity_2m?: number | null;
    wind_speed_10m?: number | null;
    weather_code?: number | null;
  };
}

const WMO_WEATHER_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  56: 'Light freezing drizzle',
  57: 'Dense freezing drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Light freezing rain',
  67: 'Heavy freezing rain',
  71: 'Slight snowfall',
  73: 'Moderate snowfall',
  75: 'Heavy snowfall',
  77: 'Snow grains',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  85: 'Slight snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail',
  99: 'Thunderstorm with heavy hail',
};

function describeWeatherCode(code: number | null): string {
  if (code === null) return 'Condition unavailable';
  return WMO_WEATHER_LABELS[code] ?? `Weather code ${code}`;
}

export function clearWeatherCache(): void {
  weatherCache.clear();
}

export async function fetchWeather(
  latitude: number,
  longitude: number,
  options?: { bypassCache?: boolean }
): Promise<WeatherResponse> {
  const cacheKey = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;

  if (!options?.bypassCache) {
    const cached = weatherCache.get(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }
  }

  return weatherCache.coalesce(cacheKey, async () => {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
      timezone: 'GMT',
    });

    const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;

    let response: globalThis.Response;
    try {
      response = await fetchWithTimeout(url, 8000);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new HttpError(504, 'Open-Meteo Weather API request timed out.');
      }
      throw new HttpError(502, 'Could not connect to Open-Meteo Weather API.');
    }

    if (response.status === 429) {
      throw new HttpError(
        429,
        'Open-Meteo Weather rate limit exceeded. Please try again shortly.'
      );
    }

    if (!response.ok) {
      throw new HttpError(502, `Open-Meteo Weather API returned HTTP ${response.status}.`);
    }

    let data: OpenMeteoWeatherPayload;
    try {
      data = (await response.json()) as OpenMeteoWeatherPayload;
    } catch {
      throw new HttpError(502, 'Open-Meteo Weather API returned malformed JSON.');
    }

    const current = data?.current;
    if (!current || typeof current !== 'object') {
      throw new HttpError(
        502,
        'Open-Meteo Weather API returned no current weather measurements.'
      );
    }

    const weatherCode =
      typeof current.weather_code === 'number' && Number.isFinite(current.weather_code)
        ? current.weather_code
        : null;

    const rawTime = typeof current.time === 'string' ? sanitizeText(current.time, 40) : '';
    const observedAt = rawTime
      ? rawTime.endsWith('Z')
        ? rawTime
        : `${rawTime}Z`
      : null;

    const result: WeatherResponse = {
      provider: 'Open-Meteo Weather API',
      fetchedAt: new Date().toISOString(),
      observedAt,
      timezone: sanitizeText(data.timezone, 32) || 'GMT',
      cached: false,
      temperatureC: toFiniteOrNull(current.temperature_2m),
      relativeHumidityPct: toFiniteOrNull(current.relative_humidity_2m),
      windSpeedKmh: toFiniteOrNull(current.wind_speed_10m),
      weatherCode,
      weatherCondition: describeWeatherCode(weatherCode),
    };

    weatherCache.set(cacheKey, result, WEATHER_TTL_MS);
    return result;
  });
}
