import { Router, type Request, type Response } from 'express';
import type {
  AirQualityResponse,
  AqiScale,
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
  isGeminiConfigured,
} from '../services/geminiService.js';
import { searchLocations } from '../services/geocodingService.js';
import { generateDeterministicRecommendations } from '../services/recommendationService.js';
import { fetchWeather } from '../services/weatherService.js';
import { getErrorStatusAndMessage } from '../utils/errors.js';
import {
  parseBoundedNumber,
  parseLatitude,
  parseLongitude,
  sanitizeAirQualityContextInput,
  sanitizeAirQualityPayload,
  sanitizeEmissionFactorsInput,
  sanitizeText,
  sanitizeWeatherPayload,
  validateLocation,
  validateUserProfile,
} from '../utils/validation.js';

async function resolveServerEnvironment(
  location: SelectedLocation
): Promise<{ airQuality: AirQualityResponse | null; weather: WeatherResponse | null }> {
  const [aqOutcome, wxOutcome] = await Promise.allSettled([
    airQualityProvider.fetchAirQuality(location.latitude, location.longitude, {
      countryCode: location.countryCode,
      timezone: location.timezone,
    }),
    fetchWeather(location.latitude, location.longitude),
  ]);

  return {
    airQuality: aqOutcome.status === 'fulfilled' ? aqOutcome.value : null,
    weather: wxOutcome.status === 'fulfilled' ? wxOutcome.value : null,
  };
}

export function createApiRouter() {
  const router = Router();

  const standardLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 60,
    message: 'Too many requests. Please wait a minute before trying again.',
  });

  const explainLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 20,
    message: 'Too many AI explanation requests in one minute. Please pause briefly.',
  });

  router.get('/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      providers: {
        airQuality: airQualityProvider.displayName,
        weather: 'Open-Meteo Weather API',
        geocoding: 'Open-Meteo Geocoding API',
        aiAssistantConfigured: isGeminiConfigured(),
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
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.json(result);
    } catch (err) {
      const { statusCode, message } = getErrorStatusAndMessage(
        err,
        'Failed to search locations.'
      );
      res.status(statusCode).json({ error: message });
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
    const timezone = sanitizeText(req.query.timezone, 64) || undefined;
    const bypassCache = req.query.refresh === 'true';

    const location: SelectedLocation = {
      name: cityName,
      admin1,
      country,
      countryCode,
      latitude: lat,
      longitude: lon,
      timezone,
    };

    const [aqOutcome, weatherOutcome] = await Promise.allSettled([
      airQualityProvider.fetchAirQuality(lat, lon, {
        countryCode,
        timezone,
        bypassCache,
      }),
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

    res.setHeader(
      'Cache-Control',
      bypassCache ? 'no-store' : 'private, max-age=60'
    );
    res.json(bundle);
  });

  router.post('/recommendations', standardLimiter, (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid recommendation request body.' });
      return;
    }

    let validatedProfile = null;
    if (body.profile !== undefined && body.profile !== null) {
      const check = validateUserProfile(body.profile);
      if (check.errors.length > 0) {
        res.status(400).json({ error: check.errors[0], details: check.errors });
        return;
      }
      validatedProfile = check.profile;
    }

    const preferredScale: AqiScale =
      body.preferredScale === 'european_aqi' ? 'european_aqi' : 'us_aqi';

    const airQuality = sanitizeAirQualityPayload(body.airQuality);
    const weather = sanitizeWeatherPayload(body.weather);

    const bundle = generateDeterministicRecommendations({
      airQuality,
      weather,
      profile: validatedProfile,
      preferredScale,
    });

    res.json(bundle);
  });

  router.post(
    '/recommendations/explain',
    explainLimiter,
    async (req: Request, res: Response) => {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({
          error: 'Invalid recommendation explanation request body.',
        });
        return;
      }

      let validatedProfile = null;
      if (body.profile !== undefined && body.profile !== null) {
        const check = validateUserProfile(body.profile);
        if (check.errors.length > 0) {
          res.status(400).json({ error: check.errors[0], details: check.errors });
          return;
        }
        validatedProfile = check.profile;
      }

      let location: SelectedLocation | null = null;
      if (body.location !== undefined && body.location !== null) {
        location = validateLocation(body.location);
        if (!location) {
          res.status(400).json({ error: 'Invalid location payload.' });
          return;
        }
      }

      const preferredScale: AqiScale =
        body.preferredScale === 'european_aqi' ? 'european_aqi' : 'us_aqi';

      // Resolve telemetry from server-side verified Open-Meteo cache/feed when location
      // is provided so clients cannot spoof AQI or inject arbitrary weather text into AI prompts.
      const resolved = location
        ? await resolveServerEnvironment(location)
        : {
            airQuality: sanitizeAirQualityPayload(body.airQuality),
            weather: sanitizeWeatherPayload(body.weather),
          };

      try {
        const explanation = await explainRecommendationBundleWithGemini({
          location,
          airQuality: resolved.airQuality,
          weather: resolved.weather,
          profile: validatedProfile,
          preferredScale,
        });
        res.json(explanation);
      } catch (err) {
        const { statusCode, message } = getErrorStatusAndMessage(
          err,
          'Unable to generate explanation right now.'
        );
        res.status(statusCode).json({ error: message });
      }
    }
  );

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
      emissionFactors: sanitizeEmissionFactorsInput(body.emissionFactors),
      airQualityContext: sanitizeAirQualityContextInput(body.airQualityContext),
    };

    const result = calculateSustainableCommute(requestPayload);
    res.json(result);
  });

  return router;
}

export default createApiRouter();
