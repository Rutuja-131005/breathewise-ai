import { Router, type Request, type Response } from 'express';
import type {
  AirQualityResponse,
  AqiScale,
  ChatRequest,
  CommuteCalculationRequest,
  CommuteMethod,
  EnvironmentBundle,
  SelectedLocation,
  WeatherResponse,
} from '../../src/types/breathewise.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { airQualityProvider } from '../services/airQualityService.js';
import { calculateSustainableCommute } from '../services/environmentalImpactService.js';
import {
  explainRecommendationBundleWithGemini,
  generateGroundedChatReply,
} from '../services/geminiService.js';
import { searchLocations } from '../services/geocodingService.js';
import { generateDeterministicRecommendations } from '../services/recommendationService.js';
import { fetchWeather } from '../services/weatherService.js';
import {
  parseBoundedNumber,
  parseLatitude,
  parseLongitude,
  sanitizeText,
  validateLocation,
  validateUserProfile,
} from '../utils/validation.js';

const router = Router();

const standardLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 60,
  message: 'Too many requests. Please wait a minute before trying again.',
});

const chatLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 20,
  message: 'Too many AI assistant messages in one minute. Please pause briefly.',
});

router.get('/health', (_req: Request, res: Response) => {
  const geminiConfigured = Boolean(
    process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY.trim() !== '' &&
      process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
  );
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    providers: {
      airQuality: airQualityProvider.displayName,
      weather: 'Open-Meteo Weather API',
      geocoding: 'Open-Meteo Geocoding API',
      aiAssistantConfigured: geminiConfigured,
    },
  });
});

router.get('/geocode', standardLimiter, async (req: Request, res: Response) => {
  const query = sanitizeText(req.query.q, 80);
  if (query.length < 2) {
    res.status(400).json({
      error: 'Please enter at least 2 characters to search for a city.',
    });
    return;
  }

  try {
    const result = await searchLocations(query);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to search locations.';
    const explicitStatus = (err as Error & { statusCode?: number }).statusCode;
    const status = explicitStatus ?? (message.includes('rate limit') ? 429 : 502);
    res.status(status).json({ error: message });
  }
});

router.get('/environment', standardLimiter, async (req: Request, res: Response) => {
  const lat = parseLatitude(req.query.lat);
  const lon = parseLongitude(req.query.lon);

  if (lat === null || lon === null) {
    res.status(400).json({
      error: 'Valid latitude (-90 to 90) and longitude (-180 to 180) are required.',
    });
    return;
  }

  const cityName = sanitizeText(req.query.city, 80) || 'Selected Location';
  const admin1 = sanitizeText(req.query.admin1, 80) || undefined;
  const country = sanitizeText(req.query.country, 80) || 'Unknown';
  const countryCode = sanitizeText(req.query.countryCode, 6).toUpperCase();
  const bypassCache = req.query.refresh === 'true';

  const location: SelectedLocation = {
    name: cityName,
    admin1,
    country,
    countryCode,
    latitude: lat,
    longitude: lon,
  };

  const [aqOutcome, weatherOutcome] = await Promise.allSettled([
    airQualityProvider.fetchAirQuality(lat, lon, { countryCode, bypassCache }),
    fetchWeather(lat, lon, { bypassCache }),
  ]);

  const errors: EnvironmentBundle['errors'] = {};
  let airQuality: AirQualityResponse | null = null;
  let weather: WeatherResponse | null = null;

  if (aqOutcome.status === 'fulfilled') {
    airQuality = aqOutcome.value;
  } else {
    errors.airQuality =
      aqOutcome.reason instanceof Error
        ? aqOutcome.reason.message
        : 'Unable to fetch live air-quality data.';
  }

  if (weatherOutcome.status === 'fulfilled') {
    weather = weatherOutcome.value;
  } else {
    errors.weather =
      weatherOutcome.reason instanceof Error
        ? weatherOutcome.reason.message
        : 'Unable to fetch live weather data.';
  }

  const bundle: EnvironmentBundle = {
    location,
    airQuality,
    weather,
    errors,
  };

  if (!airQuality && !weather) {
    res.status(502).json({
      error:
        errors.airQuality ||
        errors.weather ||
        'Live air quality and weather services are currently unavailable.',
      bundle,
    });
    return;
  }

  res.json(bundle);
});

router.post('/recommendations', standardLimiter, (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid recommendation request body.' });
    return;
  }

  let validatedProfile = null;
  if (body.profile) {
    const check = validateUserProfile(body.profile);
    if (check.errors.length > 0) {
      res.status(400).json({ error: check.errors[0], details: check.errors });
      return;
    }
    validatedProfile = check.profile;
  }

  const preferredScale: AqiScale =
    body.preferredScale === 'european_aqi' ? 'european_aqi' : 'us_aqi';

  const airQuality =
    body.airQuality && typeof body.airQuality === 'object'
      ? (body.airQuality as AirQualityResponse)
      : null;

  const weather =
    body.weather && typeof body.weather === 'object'
      ? (body.weather as WeatherResponse)
      : null;

  const bundle = generateDeterministicRecommendations({
    airQuality,
    weather,
    profile: validatedProfile,
    preferredScale,
  });

  res.json(bundle);
});

router.post('/recommendations/explain', chatLimiter, async (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid recommendation explanation request body.' });
    return;
  }

  let validatedProfile = null;
  if (body.profile) {
    const check = validateUserProfile(body.profile);
    if (check.errors.length > 0) {
      res.status(400).json({ error: check.errors[0], details: check.errors });
      return;
    }
    validatedProfile = check.profile;
  }

  const location = body.location ? validateLocation(body.location) : null;
  const preferredScale: AqiScale =
    body.preferredScale === 'european_aqi' ? 'european_aqi' : 'us_aqi';

  const airQuality =
    body.airQuality && typeof body.airQuality === 'object'
      ? (body.airQuality as AirQualityResponse)
      : null;

  const weather =
    body.weather && typeof body.weather === 'object'
      ? (body.weather as WeatherResponse)
      : null;

  try {
    const explanation = await explainRecommendationBundleWithGemini({
      location,
      airQuality,
      weather,
      profile: validatedProfile,
      preferredScale,
    });
    res.json(explanation);
  } catch (err) {
    const statusCode =
      (err as Error & { statusCode?: number }).statusCode ?? 502;
    const errorMsg =
      err instanceof Error ? err.message : 'Unable to generate explanation right now.';
    res.status(statusCode).json({ error: errorMsg });
  }
});

router.post('/commute/calculate', standardLimiter, (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid commute calculation request.' });
    return;
  }

  const distanceKm = parseBoundedNumber(body.distanceKm, 0.2, 300);
  if (distanceKm === null) {
    res.status(400).json({
      error: 'Commute distance must be a number between 0.2 and 300 km.',
    });
    return;
  }

  const validBaselines: Array<Exclude<CommuteMethod, 'remote'>> = [
    'private_vehicle',
    'public_transit',
    'carpool',
    'cycling',
    'walking',
  ];
  const baselineMode = validBaselines.includes(
    body.baselineMode as Exclude<CommuteMethod, 'remote'>
  )
    ? (body.baselineMode as Exclude<CommuteMethod, 'remote'>)
    : 'private_vehicle';

  const requestPayload: CommuteCalculationRequest = {
    distanceKm,
    roundTrip: Boolean(body.roundTrip),
    baselineMode,
    emissionFactors:
      body.emissionFactors && typeof body.emissionFactors === 'object'
        ? (body.emissionFactors as CommuteCalculationRequest['emissionFactors'])
        : undefined,
    airQualityContext:
      body.airQualityContext && typeof body.airQualityContext === 'object'
        ? (body.airQualityContext as CommuteCalculationRequest['airQualityContext'])
        : undefined,
  };

  const result = calculateSustainableCommute(requestPayload);
  res.json(result);
});

router.post('/chat', chatLimiter, async (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid chat request.' });
    return;
  }

  const message = sanitizeText(body.message, 1000);
  if (!message) {
    res.status(400).json({ error: 'Please enter a question for the BreatheWise assistant.' });
    return;
  }

  const rawHistory = Array.isArray(body.history) ? body.history : [];
  const history = rawHistory
    .slice(-10)
    .filter(
      (item): item is { role: 'user' | 'assistant'; content: string } =>
        Boolean(item) &&
        typeof item === 'object' &&
        ((item as Record<string, unknown>).role === 'user' ||
          (item as Record<string, unknown>).role === 'assistant') &&
        typeof (item as Record<string, unknown>).content === 'string'
    )
    .map((item) => ({
      role: item.role,
      content: sanitizeText(item.content, 1000),
    }))
    .filter((item) => item.content.length > 0);

  const rawContext =
    body.context && typeof body.context === 'object'
      ? (body.context as Record<string, unknown>)
      : {};

  const location = rawContext.location ? validateLocation(rawContext.location) : null;
  const profileResult = rawContext.profile
    ? validateUserProfile(rawContext.profile)
    : { profile: null, errors: [] };

  const chatRequest: ChatRequest = {
    message,
    history,
    context: {
      location,
      airQuality:
        rawContext.airQuality && typeof rawContext.airQuality === 'object'
          ? (rawContext.airQuality as AirQualityResponse)
          : null,
      weather:
        rawContext.weather && typeof rawContext.weather === 'object'
          ? (rawContext.weather as WeatherResponse)
          : null,
      profile: profileResult.profile,
      preferredScale:
        rawContext.preferredScale === 'european_aqi' ? 'european_aqi' : 'us_aqi',
    },
  };

  try {
    const reply = await generateGroundedChatReply(chatRequest);
    res.json(reply);
  } catch (err) {
    const statusCode =
      (err as Error & { statusCode?: number }).statusCode ?? 502;
    const errorMsg =
      err instanceof Error ? err.message : 'Unable to reach Gemini AI assistant.';
    res.status(statusCode).json({ error: errorMsg });
  }
});

export default router;
