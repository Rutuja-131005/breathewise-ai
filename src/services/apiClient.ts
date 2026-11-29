import type {
  AirQualityResponse,
  AqiScale,
  ChatRequest,
  ChatResponse,
  CommuteCalculationRequest,
  CommuteCalculationResult,
  EnvironmentBundle,
  RecommendationBundle,
  RecommendationExplanationResponse,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../types/breathewise';

class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function requestJson<T>(
  url: string,
  options?: RequestInit & { timeoutMs?: number }
): Promise<T> {
  const controller = new AbortController();
  const timeoutMs = options?.timeoutMs ?? 15000;
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers ?? {}),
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
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError(
        'The request timed out. Please check your connection and retry.',
        408
      );
    }
    throw new ApiError(
      'Network error while communicating with the BreatheWise server.',
      0
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export async function searchCities(query: string): Promise<{
  results: SelectedLocation[];
  cached: boolean;
}> {
  const params = new URLSearchParams({ q: query });
  return requestJson(`/api/geocode?${params.toString()}`, { timeoutMs: 10000 });
}

export async function fetchEnvironmentData(
  location: SelectedLocation,
  options?: { refresh?: boolean }
): Promise<EnvironmentBundle> {
  const params = new URLSearchParams({
    lat: String(location.latitude),
    lon: String(location.longitude),
    city: location.name,
    country: location.country,
    countryCode: location.countryCode,
  });
  if (location.admin1) params.set('admin1', location.admin1);
  if (options?.refresh) params.set('refresh', 'true');

  return requestJson(`/api/environment?${params.toString()}`, { timeoutMs: 12000 });
}

export async function fetchRecommendations(payload: {
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  profile: UserProfile | null;
  preferredScale: AqiScale;
}): Promise<RecommendationBundle> {
  return requestJson('/api/recommendations', {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: 10000,
  });
}

export async function explainRecommendations(payload: {
  location: SelectedLocation | null;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  profile: UserProfile | null;
  preferredScale: AqiScale;
}): Promise<RecommendationExplanationResponse> {
  return requestJson('/api/recommendations/explain', {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: 25000,
  });
}

export async function calculateCommuteImpact(
  payload: CommuteCalculationRequest
): Promise<CommuteCalculationResult> {
  return requestJson('/api/commute/calculate', {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: 10000,
  });
}

export async function sendAssistantMessage(
  payload: ChatRequest
): Promise<ChatResponse> {
  return requestJson('/api/chat', {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: 25000,
  });
}
