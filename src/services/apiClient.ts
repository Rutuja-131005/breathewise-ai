import type {
  AirQualityResponse,
  AqiScale,
  CommuteCalculationRequest,
  CommuteCalculationResult,
  EnvironmentBundle,
  RecommendationBundle,
  RecommendationExplanationResponse,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../types/breathewise';
import {
  directCalculateCommute,
  directFetchEnvironmentData,
  directGenerateRecommendations,
  directSearchCities,
} from './directFallback';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

async function requestJson<T>(
  url: string,
  options?: RequestInit & { timeoutMs?: number; externalSignal?: AbortSignal }
): Promise<T> {
  const controller = new AbortController();
  const timeoutMs = options?.timeoutMs ?? 15000;
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (options?.externalSignal) {
    if (options.externalSignal.aborted) {
      controller.abort();
    } else {
      options.externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const { timeoutMs: _t, externalSignal: _s, ...fetchOptions } = options ?? {};
    const response = await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(fetchOptions.headers ?? {}),
      },
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const errorMessage =
        (data && typeof data.error === 'string' && data.error) ||
        `Request failed with status ${response.status}.`;
      throw new ApiError(errorMessage, response.status);
    }

    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (isAbortError(err)) {
      if (timedOut) {
        throw new ApiError(
          'The request timed out. Please check your connection and retry.',
          408
        );
      }
      throw err;
    }
    throw new ApiError(
      'Network error while communicating with the BreatheWise server.',
      0
    );
  } finally {
    window.clearTimeout(timer);
    options?.externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function searchCities(
  query: string,
  options?: { signal?: AbortSignal }
): Promise<{
  results: SelectedLocation[];
  cached: boolean;
}> {
  const params = new URLSearchParams({ q: query });
  try {
    return await requestJson(`/api/geocode?${params.toString()}`, {
      timeoutMs: 10000,
      externalSignal: options?.signal,
    });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 0 || err.status >= 500)) {
      return directSearchCities(query, options);
    }
    throw err;
  }
}

export async function fetchEnvironmentData(
  location: SelectedLocation,
  options?: { refresh?: boolean; signal?: AbortSignal }
): Promise<EnvironmentBundle> {
  const params = new URLSearchParams({
    lat: String(location.latitude),
    lon: String(location.longitude),
    city: location.name,
    country: location.country,
    countryCode: location.countryCode,
  });
  if (location.admin1) params.set('admin1', location.admin1);
  if (location.timezone) params.set('timezone', location.timezone);
  if (options?.refresh) params.set('refresh', 'true');

  try {
    return await requestJson(`/api/environment?${params.toString()}`, {
      timeoutMs: 12000,
      externalSignal: options?.signal,
    });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 0 || err.status >= 500)) {
      return directFetchEnvironmentData(location, options);
    }
    throw err;
  }
}

export async function fetchRecommendations(
  payload: {
    airQuality: AirQualityResponse | null;
    weather: WeatherResponse | null;
    profile: UserProfile | null;
    preferredScale: AqiScale;
  },
  options?: { signal?: AbortSignal }
): Promise<RecommendationBundle> {
  try {
    return await requestJson('/api/recommendations', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 10000,
      externalSignal: options?.signal,
    });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 0 || err.status >= 500)) {
      return directGenerateRecommendations(payload);
    }
    throw err;
  }
}

export async function explainRecommendations(payload: {
  location: SelectedLocation | null;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  profile: UserProfile | null;
  preferredScale: AqiScale;
}): Promise<RecommendationExplanationResponse> {
  try {
    return await requestJson('/api/recommendations/explain', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 25000,
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw new ApiError(
        'The Gemini AI Explainer requires the Node.js backend server. Live air quality, weather, 24-hour forecasts, and rule recommendations are operating via direct Open-Meteo telemetry.',
        503
      );
    }
    throw err;
  }
}

export async function calculateCommuteImpact(
  payload: CommuteCalculationRequest,
  options?: { signal?: AbortSignal }
): Promise<CommuteCalculationResult> {
  try {
    return await requestJson('/api/commute/calculate', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 10000,
      externalSignal: options?.signal,
    });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 0 || err.status >= 500)) {
      return directCalculateCommute(payload);
    }
    throw err;
  }
}
