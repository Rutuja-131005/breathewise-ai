import type {
  AirQualityResponse,
  AqiScale,
  CommuteCalculationRequest,
  CommuteCalculationResult,
  EnvironmentBundle,
  HourlyAirQualityPoint,
  RecommendationBundle,
  RecommendationExplanationResponse,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../types/breathewise';
import {
  interpretEuropeanAqi,
  interpretUsAqi,
} from '../utils/aqiThresholds';
import { formatHourForTimezone } from '../utils/formatting';
import { calculateSustainableCommute } from '../../server/services/environmentalImpactService';
import { generateDeterministicRecommendations } from '../../server/services/recommendationService';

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

function toFiniteOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const num = Number(value.trim());
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

export async function directFetchAirQuality(
  location: SelectedLocation,
  options?: { signal?: AbortSignal }
): Promise<AirQualityResponse> {
  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: 'pm2_5,pm10,nitrogen_dioxide,ozone,carbon_monoxide,us_aqi,european_aqi',
    hourly: 'pm2_5,pm10,nitrogen_dioxide,ozone,us_aqi,european_aqi',
    forecast_days: '2',
    timezone: 'GMT',
  });

  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?${params.toString()}`;
  const response = await fetch(url, { signal: options?.signal });

  if (!response.ok) {
    throw new Error(`Open-Meteo Air Quality returned HTTP ${response.status}`);
  }

  const data = await response.json();
  const current = data?.current ?? {};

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
    (t: unknown) => typeof t === 'string' && t.slice(0, 13) >= nowIsoHour
  );
  if (startIdx < 0) startIdx = 0;

  const hourly: HourlyAirQualityPoint[] = [];
  for (let i = startIdx; i < Math.min(startIdx + 24, hourlyTimes.length); i++) {
    const rawTime = hourlyTimes[i];
    if (typeof rawTime !== 'string') continue;
    const isoTime = rawTime.endsWith('Z') ? rawTime : `${rawTime}Z`;
    hourly.push({
      time: isoTime,
      hourLabel: formatHourForTimezone(isoTime, location.timezone),
      pm25: toFiniteOrNull(data.hourly?.pm2_5?.[i]),
      pm10: toFiniteOrNull(data.hourly?.pm10?.[i]),
      usAqi: toFiniteOrNull(data.hourly?.us_aqi?.[i]),
      europeanAqi: toFiniteOrNull(data.hourly?.european_aqi?.[i]),
      no2: toFiniteOrNull(data.hourly?.nitrogen_dioxide?.[i]),
      ozone: toFiniteOrNull(data.hourly?.ozone?.[i]),
    });
  }

  const rawObserved = typeof current.time === 'string' ? current.time : '';
  const observedAt = rawObserved
    ? rawObserved.endsWith('Z')
      ? rawObserved
      : `${rawObserved}Z`
    : null;

  return {
    provider: 'Open-Meteo Air Quality API (Direct Feed)',
    providerAdapter: 'open-meteo',
    fetchedAt: new Date().toISOString(),
    observedAt,
    timezone: data.timezone || 'GMT',
    cached: false,
    stale: false,
    latitude: typeof data.latitude === 'number' ? data.latitude : location.latitude,
    longitude: typeof data.longitude === 'number' ? data.longitude : location.longitude,
    usAqi: interpretUsAqi(usAqiRaw, location.countryCode),
    europeanAqi: interpretEuropeanAqi(euAqiRaw, location.countryCode),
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
}

export async function directFetchWeather(
  location: SelectedLocation,
  options?: { signal?: AbortSignal }
): Promise<WeatherResponse> {
  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
    timezone: 'GMT',
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const response = await fetch(url, { signal: options?.signal });

  if (!response.ok) {
    throw new Error(`Open-Meteo Weather returned HTTP ${response.status}`);
  }

  const data = await response.json();
  const current = data?.current ?? {};

  const weatherCode =
    typeof current.weather_code === 'number' && Number.isFinite(current.weather_code)
      ? current.weather_code
      : null;

  const rawTime = typeof current.time === 'string' ? current.time : '';
  const observedAt = rawTime
    ? rawTime.endsWith('Z')
      ? rawTime
      : `${rawTime}Z`
    : null;

  return {
    provider: 'Open-Meteo Weather API (Direct Feed)',
    fetchedAt: new Date().toISOString(),
    observedAt,
    timezone: data.timezone || 'GMT',
    cached: false,
    temperatureC: toFiniteOrNull(current.temperature_2m),
    relativeHumidityPct: toFiniteOrNull(current.relative_humidity_2m),
    windSpeedKmh: toFiniteOrNull(current.wind_speed_10m),
    weatherCode,
    weatherCondition: describeWeatherCode(weatherCode),
  };
}

export async function directFetchEnvironmentData(
  location: SelectedLocation,
  options?: { signal?: AbortSignal }
): Promise<EnvironmentBundle> {
  const [aqResult, wxResult] = await Promise.allSettled([
    directFetchAirQuality(location, options),
    directFetchWeather(location, options),
  ]);

  const airQuality = aqResult.status === 'fulfilled' ? aqResult.value : null;
  const weather = wxResult.status === 'fulfilled' ? wxResult.value : null;

  const errors: EnvironmentBundle['errors'] = {};
  if (aqResult.status === 'rejected') {
    errors.airQuality =
      aqResult.reason instanceof Error
        ? aqResult.reason.message
        : 'Could not load air quality data from Open-Meteo.';
  }
  if (wxResult.status === 'rejected') {
    errors.weather =
      wxResult.reason instanceof Error
        ? wxResult.reason.message
        : 'Could not load weather data from Open-Meteo.';
  }

  return {
    location,
    airQuality,
    weather,
    errors,
  };
}

export async function directSearchCities(
  query: string,
  options?: { signal?: AbortSignal }
): Promise<{ results: SelectedLocation[]; cached: boolean }> {
  const params = new URLSearchParams({
    name: query.trim(),
    count: '8',
    language: 'en',
    format: 'json',
  });

  const url = `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`;
  const response = await fetch(url, { signal: options?.signal });

  if (!response.ok) {
    throw new Error(`Open-Meteo Geocoding returned HTTP ${response.status}`);
  }

  const data = await response.json();
  const rawResults = Array.isArray(data?.results) ? data.results : [];

  const results: SelectedLocation[] = rawResults.map(
    (item: Record<string, unknown>) => ({
      name: String(item.name || ''),
      latitude: Number(item.latitude),
      longitude: Number(item.longitude),
      admin1: item.admin1 ? String(item.admin1) : undefined,
      country: String(item.country || ''),
      countryCode: item.country_code ? String(item.country_code).toUpperCase() : undefined,
      timezone: item.timezone ? String(item.timezone) : undefined,
    })
  );

  return { results, cached: false };
}

export function directGenerateRecommendations(payload: {
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  profile: UserProfile | null;
  preferredScale: AqiScale;
}): RecommendationBundle {
  return generateDeterministicRecommendations(payload);
}

export function directCalculateCommute(
  payload: CommuteCalculationRequest
): CommuteCalculationResult {
  return calculateSustainableCommute(payload);
}

export function directExplainRecommendations(payload: {
  location: SelectedLocation | null;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  profile: UserProfile | null;
  preferredScale: AqiScale;
}): RecommendationExplanationResponse {
  const bundle = generateDeterministicRecommendations({
    airQuality: payload.airQuality,
    weather: payload.weather,
    profile: payload.profile,
    preferredScale: payload.preferredScale,
  });

  if (!bundle.reliable) {
    return {
      explanation: `Confident air-quality guidance is currently paused because live telemetry failed verification (${bundle.dataValidation.validationErrors.join(' ') || 'air quality data unavailable'}). Please retry once fresh readings arrive.`,
      model: 'deterministic-guard',
      scenario: bundle.scenario,
      scenarioTitle: bundle.scenarioTitle,
      safetyRulesEnforced: bundle.safetyRulesLocked,
      generatedAt: new Date().toISOString(),
    };
  }

  const cityLabel = payload.location
    ? `${payload.location.name}${payload.location.country ? `, ${payload.location.country}` : ''}`
    : 'your selected city';
  const aq = payload.airQuality;
  const activeAqi =
    payload.preferredScale === 'european_aqi' ? aq?.europeanAqi : aq?.usAqi;
  const pm25Val = aq?.pollutants.pm25.value;
  const windVal =
    bundle.dataValidation.weatherStatus === 'valid' ? payload.weather?.windSpeedKmh : null;

  const sensitiveNotes: string[] = [];
  if (payload.profile?.hasChildren) sensitiveNotes.push('children');
  if (payload.profile?.hasOlderAdults) sensitiveNotes.push('older adults');
  const householdTarget =
    sensitiveNotes.length > 0
      ? `for a household including ${sensitiveNotes.join(' and ')}`
      : `for a ${payload.profile?.householdSize ?? 1}-person household`;

  const topActions = bundle.sections
    .map((sec) => {
      const rec = sec.recommendations[0];
      return rec ? `- **${sec.label}:** ${rec.action} *(${rec.why_it_matters})*` : null;
    })
    .filter(Boolean)
    .join('\n');

  const dispersionText =
    windVal !== null && windVal !== undefined
      ? windVal < 7
        ? `Low wind (${windVal} km/h) indicates weak atmospheric dispersion, so pollutants can linger near street level.`
        : `Moderate/breezy wind (${windVal} km/h) helps disperse surface-level particulates.`
      : 'Weather dispersion modifiers were omitted where meteorological data was unavailable.';

  const explanation = [
    `### Household Air Briefing — ${cityLabel}`,
    `Current ${activeAqi?.scaleName ?? 'AQI'} is **${activeAqi?.value ?? 'N/A'} (${activeAqi?.category ?? bundle.scenarioTitle})**${pm25Val !== null && pm25Val !== undefined ? ` with **PM2.5 at ${pm25Val} µg/m³**` : ''}. This plan is tailored ${householdTarget} under **${bundle.scenarioTitle}**.`,
    '',
    `**Atmospheric Context:** ${dispersionText}`,
    '',
    '**Priority Actions Across Your Day:**',
    topActions,
    '',
    `*Locked Safety Directives:* ${bundle.safetyRulesLocked.join(' ')}`,
  ].join('\n');

  return {
    explanation,
    model: 'deterministic-context-brief',
    scenario: bundle.scenario,
    scenarioTitle: bundle.scenarioTitle,
    safetyRulesEnforced: bundle.safetyRulesLocked,
    generatedAt: new Date().toISOString(),
  };
}
