import type { SelectedLocation } from '../../src/types/breathewise.js';
import { TtlCache } from '../utils/cache.js';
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

export async function searchLocations(rawQuery: string): Promise<{
  results: SelectedLocation[];
  cached: boolean;
}> {
  const query = sanitizeText(rawQuery, 80);
  if (query.length < 2 || !/[\p{L}\p{N}]/u.test(query)) {
    const err = new Error(
      'Please enter a valid city name (at least 2 letters or postal characters).'
    );
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const cacheKey = query.toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached) {
    return { results: cached, cached: true };
  }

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
      throw new Error('Location lookup timed out while contacting Open-Meteo Geocoding.');
    }
    throw new Error('Unable to reach Open-Meteo Geocoding service. Check network connectivity.');
  }

  if (response.status === 429) {
    throw new Error('Open-Meteo Geocoding rate limit reached. Please wait a moment and retry.');
  }

  if (!response.ok) {
    throw new Error(`Open-Meteo Geocoding returned status ${response.status}.`);
  }

  const data = (await response.json()) as OpenMeteoGeoPayload;
  const results: SelectedLocation[] = (data.results ?? [])
    .filter(
      (item): item is Required<Pick<OpenMeteoGeoResult, 'name' | 'latitude' | 'longitude'>> & OpenMeteoGeoResult =>
        typeof item.name === 'string' &&
        typeof item.latitude === 'number' &&
        typeof item.longitude === 'number'
    )
    .map((item) => ({
      name: item.name,
      admin1: item.admin1 || undefined,
      country: item.country || 'Unknown',
      countryCode: (item.country_code || '').toUpperCase(),
      latitude: Number(item.latitude.toFixed(4)),
      longitude: Number(item.longitude.toFixed(4)),
      timezone: item.timezone || undefined,
    }));

  geocodeCache.set(cacheKey, results, GEOCODE_TTL_MS);
  return { results, cached: false };
}
