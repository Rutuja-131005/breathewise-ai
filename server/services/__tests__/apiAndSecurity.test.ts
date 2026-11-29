import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, it, mock } from 'node:test';
import { createApp } from '../../../server.js';
import type { AirQualityResponse, UserProfile } from '../../../src/types/breathewise.js';
import { TtlCache } from '../../utils/cache.js';
import {
  airQualityProvider,
  clearAirQualityCache,
} from '../airQualityService.js';
import { explainRecommendationBundleWithGemini } from '../geminiService.js';
import { clearGeocodeCache, searchLocations } from '../geocodingService.js';
import { generateDeterministicRecommendations } from '../recommendationService.js';
import { clearWeatherCache, fetchWeather } from '../weatherService.js';

const NOW_ISO = new Date().toISOString();

function makeFreshAq(overrides: Partial<AirQualityResponse> = {}): AirQualityResponse {
  return {
    provider: 'Open-Meteo Air Quality API',
    providerAdapter: 'open-meteo',
    fetchedAt: NOW_ISO,
    observedAt: NOW_ISO,
    timezone: 'GMT',
    cached: false,
    stale: false,
    latitude: 28.6139,
    longitude: 77.209,
    usAqi: {
      scale: 'us_aqi',
      scaleName: 'US EPA AQI (via Open-Meteo)',
      provider: 'Open-Meteo Air Quality API',
      value: 135,
      category: 'Unhealthy for Sensitive Groups',
      severity: 'sensitive',
      maxScaleLabel: '0–500',
      isOfficialIndiaCpcb: false,
    },
    europeanAqi: {
      scale: 'european_aqi',
      scaleName: 'European AQI (via Open-Meteo)',
      provider: 'Open-Meteo Air Quality API',
      value: 55,
      category: 'Moderate',
      severity: 'sensitive',
      maxScaleLabel: '0–100+',
      isOfficialIndiaCpcb: false,
    },
    pollutants: {
      pm25: { value: 48, unit: 'µg/m³', label: 'PM2.5' },
      pm10: { value: 92, unit: 'µg/m³', label: 'PM10' },
      no2: { value: 35, unit: 'µg/m³', label: 'NO2' },
      ozone: { value: 40, unit: 'µg/m³', label: 'O3' },
      co: { value: 300, unit: 'µg/m³', label: 'CO' },
    },
    hourly: [],
    missingFields: [],
    ...overrides,
  };
}

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    location: {
      name: 'New Delhi',
      admin1: 'Delhi',
      country: 'India',
      countryCode: 'IN',
      latitude: 28.6139,
      longitude: 77.209,
      timezone: 'Asia/Kolkata',
    },
    householdSize: 3,
    hasChildren: false,
    hasOlderAdults: false,
    commuteMethod: 'private_vehicle',
    commuteDistanceKm: 10,
    workArrangement: 'on_site',
    outdoorPreferences: ['gardening'],
    indoorFacilities: ['sealed_windows'],
    preferredAqiScale: 'us_aqi',
    updatedAt: NOW_ISO,
    ...overrides,
  };
}

async function startTestServer() {
  const { app } = createApp({ enableVite: false });
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        if (typeof (server as unknown as { closeAllConnections?: () => void }).closeAllConnections === 'function') {
          (server as unknown as { closeAllConnections: () => void }).closeAllConnections();
        }
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

describe('TtlCache, Express API Security, Upstream Resilience & Gemini Grounding', () => {
  afterEach(() => {
    mock.restoreAll();
    clearAirQualityCache();
    clearWeatherCache();
    clearGeocodeCache();
  });

  it('TtlCache coalesces concurrent requests and evicts expired entries before live ones', async () => {
    const cache = new TtlCache<string>(2);
    let calls = 0;
    const [a, b] = await Promise.all([
      cache.coalesce('k1', async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 15));
        return 'value-1';
      }),
      cache.coalesce('k1', async () => {
        calls += 1;
        return 'value-2';
      }),
    ]);
    assert.equal(calls, 1);
    assert.equal(a, 'value-1');
    assert.equal(b, 'value-1');

    cache.set('expired', 'old', -10);
    cache.set('fresh', 'ok', 60_000);
    cache.set('newest', 'new', 60_000);
    assert.equal(cache.get('expired'), null);
    assert.equal(cache.get('fresh'), 'ok');
    assert.equal(cache.get('newest'), 'new');
  });

  it('Express API enforces security headers, CORS block, validation, and rate limits against spoofed X-Forwarded-For', async () => {
    const srv = await startTestServer();
    try {
      const health = await fetch(`${srv.baseUrl}/api/health`);
      assert.equal(health.status, 200);
      assert.equal(health.headers.get('x-powered-by'), null);
      assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(health.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
      const healthJson = (await health.json()) as { status: string };
      assert.equal(healthJson.status, 'ok');

      // Cross-origin API access denied by default
      const corsDenied = await fetch(`${srv.baseUrl}/api/health`, {
        headers: { Origin: 'https://evil.example.com' },
      });
      assert.equal(corsDenied.status, 403);

      // Unknown API endpoint -> 404
      const notFound = await fetch(`${srv.baseUrl}/api/does-not-exist`);
      assert.equal(notFound.status, 404);

      // Malformed JSON -> 400
      const badJson = await fetch(`${srv.baseUrl}/api/recommendations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{bad-json',
      });
      assert.equal(badJson.status, 400);

      // Invalid lat/lon -> 400
      const badEnv = await fetch(`${srv.baseUrl}/api/environment?lat=120&lon=77`);
      assert.equal(badEnv.status, 400);

      // Short geocode query -> 400
      const badGeo = await fetch(`${srv.baseUrl}/api/geocode?q=a`);
      assert.equal(badGeo.status, 400);

      // Malformed location on AI explain -> 400
      const badExplain = await fetch(`${srv.baseUrl}/api/recommendations/explain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ location: { name: 'X', latitude: 999, longitude: 0 } }),
      });
      assert.equal(badExplain.status, 400);

      // Commute endpoint rejects out-of-range distance and safely handles malformed airQualityContext
      const badCommute = await fetch(`${srv.baseUrl}/api/commute/calculate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ distanceKm: 0.05 }),
      });
      assert.equal(badCommute.status, 400);

      const goodCommute = await fetch(`${srv.baseUrl}/api/commute/calculate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          distanceKm: 10,
          roundTrip: false,
          baselineMode: 'private_vehicle',
          airQualityContext: { usAqi: 'not-a-number', pm25: null },
        }),
      });
      assert.equal(goodCommute.status, 200);
      const commuteData = (await goodCommute.json()) as { aqiGuardrailActive: boolean };
      assert.equal(commuteData.aqiGuardrailActive, false);

      // Rate limiter ignores spoofed X-Forwarded-For when trust proxy is disabled (explainLimiter = 20/min)
      let hit429 = false;
      for (let i = 0; i < 22; i++) {
        const res = await fetch(`${srv.baseUrl}/api/recommendations/explain`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': `203.0.113.${i + 1}`,
          },
          body: JSON.stringify({ location: { name: 'Bad', latitude: 999, longitude: 0 } }),
        });
        if (res.status === 429) {
          hit429 = true;
          assert.ok(res.headers.get('retry-after'));
          break;
        }
      }
      assert.equal(hit429, true);
    } finally {
      await srv.close();
    }
  });

  it('Upstream Open-Meteo services handle timeouts, 429 rate limits, and format hourly timezone labels', async () => {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    mock.method(globalThis, 'fetch', async () => {
      throw abortErr;
    });
    await assert.rejects(() => searchLocations('Pune'), (err: Error & { statusCode?: number }) => {
      assert.equal(err.statusCode, 504);
      return true;
    });

    mock.restoreAll();
    mock.method(globalThis, 'fetch', async () => {
      return new Response(JSON.stringify({}), { status: 429 });
    });
    await assert.rejects(() => fetchWeather(18.52, 73.85), (err: Error & { statusCode?: number }) => {
      assert.equal(err.statusCode, 429);
      return true;
    });

    mock.restoreAll();
    const freshHour = new Date().toISOString().slice(0, 13) + ':00';
    mock.method(globalThis, 'fetch', async () => {
      return new Response(
        JSON.stringify({
          latitude: 28.6139,
          longitude: 77.209,
          timezone: 'GMT',
          current: {
            time: freshHour,
            pm2_5: 18.2,
            pm10: 40,
            nitrogen_dioxide: null,
            ozone: 32,
            carbon_monoxide: 200,
            us_aqi: 64,
            european_aqi: 28,
          },
          hourly: {
            time: [freshHour],
            pm2_5: [18.2],
            pm10: [40],
            nitrogen_dioxide: [null],
            ozone: [32],
            us_aqi: [64],
            european_aqi: [28],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const aq = await airQualityProvider.fetchAirQuality(28.6139, 77.209, {
      countryCode: 'IN',
      timezone: 'Asia/Kolkata',
    });
    assert.deepEqual(aq.missingFields, ['NO2']);
    assert.match(aq.hourly[0]?.hourLabel ?? '', /IST|GMT\+5:30/i);
  });

  it('Recommendation engine integrates sealed_windows and gardening profile preferences', () => {
    const res = generateDeterministicRecommendations({
      airQuality: makeFreshAq(),
      weather: null,
      profile: makeProfile({
        outdoorPreferences: ['gardening'],
        indoorFacilities: ['sealed_windows'],
      }),
      preferredScale: 'us_aqi',
      nowMs: Date.parse(NOW_ISO),
    });

    assert.equal(res.scenario, 'SCENARIO_3_POOR');
    const outdoor = res.sections.find((s) => s.period === 'outdoor')?.recommendations[0];
    const indoor = res.sections.find((s) => s.period === 'indoor')?.recommendations[0];
    assert.match(outdoor?.action ?? '', /gardening/i);
    assert.match(indoor?.action ?? '', /weather-sealed windows/i);
  });

  it('Gemini explainer refuses unreliable data with deterministic-guard and translates valid scenarios', async () => {
    let called = false;
    const mockClient = {
      models: {
        generateContent: async () => {
          called = true;
          return { text: 'Grounded response citing US EPA AQI.' };
        },
      },
    };

    const guard = await explainRecommendationBundleWithGemini(
      {
        location: makeProfile().location,
        airQuality: null,
        weather: null,
        profile: makeProfile(),
        preferredScale: 'us_aqi',
      },
      mockClient as never
    );
    assert.equal(called, false);
    assert.equal(guard.model, 'deterministic-guard');
    assert.equal(guard.scenario, 'UNAVAILABLE');

    const explained = await explainRecommendationBundleWithGemini(
      {
        location: makeProfile().location,
        airQuality: makeFreshAq(),
        weather: null,
        profile: makeProfile(),
        preferredScale: 'us_aqi',
      },
      mockClient as never
    );
    assert.equal(called, true);
    assert.equal(explained.scenario, 'SCENARIO_3_POOR');
    assert.match(explained.explanation, /US EPA AQI/);
  });
});
