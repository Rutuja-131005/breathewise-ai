import type { SelectedLocation } from '../../src/types/breathewise.js';
import { TtlCache } from '../utils/cache.js';
import { HttpError } from '../utils/errors.js';
import { fetchWithTimeout, sanitizeText } from '../utils/validation.js';

const geocodeCache = new TtlCache<SelectedLocation[]>(300);
const GEOCODE_TTL_MS = 60 * 60 * 1000; // 60 minutes

interface OpenMeteoGeoResult {
  name?: string;
  admin1?: string;
  country?: string;
  country_code?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
}

interface OpenMeteoGeoPayload {
  results?: OpenMeteoGeoResult[];
}

export function clearGeocodeCache(): void {
  geocodeCache.clear();
}

export async function searchLocations(rawQuery: string): Promise<{
  results: SelectedLocation[];
  cached: boolean;
}> {
  const query = sanitizeText(rawQuery, 80);
  if (query.length < 2 || !/[\p{L}\p{N}]/u.test(query)) {
    throw new HttpError(
      400,
      'Please enter a valid city name (at least 2 letters or postal characters).'
    );
  }

  const cacheKey = query.toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached) {
    return { results: cached, cached: true };
  }

  const results = await geocodeCache.coalesce(cacheKey, async () => {
    const params = new URLSearchParams({
      name: query,
      count: '8',
      language: 'en',
      format: 'json',
    });

    const endpoint = `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`;

    let response: globalThis.Response;
    try {
      response = await fetchWithTimeout(endpoint, 8000);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new HttpError(
          504,
          'Location lookup timed out while contacting Open-Meteo Geocoding.'
        );
      }
      throw new HttpError(
        502,
        'Unable to reach Open-Meteo Geocoding service. Check network connectivity.'
      );
    }

    if (response.status === 429) {
      throw new HttpError(
        429,
        'Open-Meteo Geocoding rate limit reached. Please wait a moment and retry.'
      );
    }

    if (!response.ok) {
      throw new HttpError(502, `Open-Meteo Geocoding returned status ${response.status}.`);
    }

    let data: OpenMeteoGeoPayload;
    try {
      data = (await response.json()) as OpenMeteoGeoPayload;
    } catch {
      throw new HttpError(502, 'Open-Meteo Geocoding returned malformed JSON.');
    }

    if (!data || typeof data !== 'object') {
      throw new HttpError(502, 'Open-Meteo Geocoding returned an invalid payload.');
    }

    const mapped: SelectedLocation[] = (Array.isArray(data.results) ? data.results : [])
      .filter(
        (
          item
        ): item is Required<Pick<OpenMeteoGeoResult, 'name' | 'latitude' | 'longitude'>> &
          OpenMeteoGeoResult =>
          Boolean(item) &&
          typeof item.name === 'string' &&
          typeof item.latitude === 'number' &&
          Number.isFinite(item.latitude) &&
          typeof item.longitude === 'number' &&
          Number.isFinite(item.longitude)
      )
      .map((item) => ({
        name: sanitizeText(item.name, 80),
        admin1: item.admin1 ? sanitizeText(item.admin1, 80) : undefined,
        country: item.country ? sanitizeText(item.country, 80) : 'Unknown',
        countryCode: sanitizeText(item.country_code || '', 6).toUpperCase(),
        latitude: Number(item.latitude.toFixed(4)),
        longitude: Number(item.longitude.toFixed(4)),
        timezone: item.timezone ? sanitizeText(item.timezone, 64) : undefined,
      }));

    geocodeCache.set(cacheKey, mapped, GEOCODE_TTL_MS);
    return mapped;
  });

  return { results, cached: false };
}
