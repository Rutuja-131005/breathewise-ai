import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, it, mock } from 'node:test';
import type { AirQualityResponse, UserProfile } from '../../../src/types/breathewise.js';
import {
  parseBoundedNumber,
  parseLatitude,
  parseLongitude,
  sanitizeAirQualityPayload,
  sanitizeText,
  sanitizeWeatherPayload,
  validateLocation,
  validateUserProfile,
} from '../../utils/validation.js';
import {
  airQualityProvider,
  clearAirQualityCache,
} from '../airQualityService.js';
import { explainRecommendationBundleWithGemini } from '../geminiService.js';
import { clearGeocodeCache, searchLocations } from '../geocodingService.js';
import { clearWeatherCache, fetchWeather } from '../weatherService.js';

const NOW_ISO = new Date().toISOString();

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    location: {
      name: 'Bengaluru',
      admin1: 'Karnataka',
      country: 'India',
      countryCode: 'IN',
      latitude: 12.9716,
      longitude: 77.5946,
      timezone: 'Asia/Kolkata',
    },
    householdSize: 2,
    hasChildren: false,
    hasOlderAdults: true,
    commuteMethod: 'public_transit',
    commuteDistanceKm: 8,
    workArrangement: 'hybrid',
    outdoorPreferences: ['walking'],
    indoorFacilities: ['hepa_purifier'],
    preferredAqiScale: 'us_aqi',
    updatedAt: NOW_ISO,
    ...overrides,
  };
}

function makeAq(): AirQualityResponse {
  return {
    provider: 'Open-Meteo Air Quality API',
    providerAdapter: 'open-meteo',
    fetchedAt: NOW_ISO,
    observedAt: NOW_ISO,
    timezone: 'GMT',
    cached: false,
    stale: false,
    latitude: 12.9716,
    longitude: 77.5946,
    usAqi: {
      scale: 'us_aqi',
      scaleName: 'US EPA AQI (via Open-Meteo)',
      provider: 'Open-Meteo Air Quality API',
      value: 165,
      category: 'Unhealthy',
      severity: 'unhealthy',
      maxScaleLabel: '0–500',
      isOfficialIndiaCpcb: false,
    },
    europeanAqi: {
      scale: 'european_aqi',
      scaleName: 'European AQI (via Open-Meteo)',
      provider: 'Open-Meteo Air Quality API',
      value: 68,
      category: 'Poor',
      severity: 'unhealthy',
      maxScaleLabel: '0–100+',
      isOfficialIndiaCpcb: false,
    },
    pollutants: {
      pm25: { value: 64, unit: 'µg/m³', label: 'PM2.5' },
      pm10: { value: 110, unit: 'µg/m³', label: 'PM10' },
      no2: { value: 42, unit: 'µg/m³', label: 'NO2' },
      ozone: { value: 38, unit: 'µg/m³', label: 'O3' },
      co: { value: 310, unit: 'µg/m³', label: 'CO' },
    },
    hourly: [],
    missingFields: [],
  };
}

describe('4 & 5. Integration Tests: Air Quality & Weather Services (Controlled Fetch Mocks)', () => {
  afterEach(() => {
    mock.restoreAll();
    clearAirQualityCache();
    clearWeatherCache();
    clearGeocodeCache();
  });

  it('Air Quality service caches responses, supports bypassCache, and rejects HTTP 500 / malformed JSON', async () => {
    const freshHour = new Date().toISOString().slice(0, 13) + ':00';
    let calls = 0;
    mock.method(globalThis, 'fetch', async () => {
      calls += 1;
      return new Response(
        JSON.stringify({
          latitude: 12.9716,
          longitude: 77.5946,
          timezone: 'GMT',
          current: {
            time: freshHour,
            pm2_5: 19.5,
            pm10: 42,
            nitrogen_dioxide: 21,
            ozone: 35,
            carbon_monoxide: 220,
            us_aqi: 66,
            european_aqi: 29,
          },
          hourly: {
            time: [freshHour],
            pm2_5: [19.5],
            pm10: [42],
            nitrogen_dioxide: [21],
            ozone: [35],
            us_aqi: [66],
            european_aqi: [29],
          },
        }),
        { status: 200 }
      );
    });

    const first = await airQualityProvider.fetchAirQuality(12.9716, 77.5946, {
      countryCode: 'IN',
      timezone: 'Asia/Kolkata',
    });
    assert.equal(first.cached, false);
    assert.equal(first.usAqi.value, 66);
    assert.equal(calls, 1);

    const second = await airQualityProvider.fetchAirQuality(12.9716, 77.5946, {
      countryCode: 'IN',
      timezone: 'Asia/Kolkata',
    });
    assert.equal(second.cached, true);
    assert.equal(calls, 1);

    const refreshed = await airQualityProvider.fetchAirQuality(12.9716, 77.5946, {
      countryCode: 'IN',
      timezone: 'Asia/Kolkata',
      bypassCache: true,
    });
    assert.equal(refreshed.cached, false);
    assert.equal(calls, 2);

    mock.restoreAll();
    clearAirQualityCache();
    mock.method(globalThis, 'fetch', async () => new Response('Server Error', { status: 500 }));
    await assert.rejects(
      () => airQualityProvider.fetchAirQuality(12.9716, 77.5946),
      (err: Error & { statusCode?: number }) => err.statusCode === 502
    );

    mock.restoreAll();
    mock.method(globalThis, 'fetch', async () => new Response('{not-json', { status: 200 }));
    await assert.rejects(
      () => airQualityProvider.fetchAirQuality(12.9716, 77.5946),
      (err: Error & { statusCode?: number }) => err.statusCode === 502
    );
  });

  it('Weather service maps WMO codes, caches results, and fails cleanly on timeout / missing current', async () => {
    let calls = 0;
    mock.method(globalThis, 'fetch', async () => {
      calls += 1;
      return new Response(
        JSON.stringify({
          timezone: 'GMT',
          current: {
            time: '2026-11-29T10:00',
            temperature_2m: 23.4,
            relative_humidity_2m: 62,
            wind_speed_10m: 9.8,
            weather_code: 45,
          },
        }),
        { status: 200 }
      );
    });

    const w1 = await fetchWeather(12.9716, 77.5946);
    assert.equal(w1.cached, false);
    assert.equal(w1.weatherCondition, 'Fog');
    assert.equal(w1.temperatureC, 23.4);

    const w2 = await fetchWeather(12.9716, 77.5946);
    assert.equal(w2.cached, true);
    assert.equal(calls, 1);

    mock.restoreAll();
    clearWeatherCache();
    mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({}), { status: 200 }));
    await assert.rejects(
      () => fetchWeather(12.9716, 77.5946),
      (err: Error & { statusCode?: number }) => err.statusCode === 502
    );

    mock.restoreAll();
    const abortErr = new Error('Timeout');
    abortErr.name = 'AbortError';
    mock.method(globalThis, 'fetch', async () => {
      throw abortErr;
    });
    await assert.rejects(
      () => fetchWeather(12.9716, 77.5946),
      (err: Error & { statusCode?: number }) => err.statusCode === 504
    );
  });
});

describe('6. Backend Validation Tests (Boundary Cases)', () => {
  it('rejects empty locations, out-of-range coordinates, and malformed profiles', async () => {
    assert.equal(validateLocation(null), null);
    assert.equal(validateLocation({ name: '   ', latitude: 10, longitude: 10 }), null);
    assert.equal(parseLatitude(-91), null);
    assert.equal(parseLongitude(181), null);
    assert.equal(parseBoundedNumber('abc', 0, 10), null);
    assert.equal(sanitizeText('hi\u0000\n   there', 20), 'hi there');

    await assert.rejects(
      () => searchLocations('   '),
      (err: Error & { statusCode?: number }) => err.statusCode === 400
    );

    const invalidSize = validateUserProfile(makeProfile({ householdSize: 21 }));
    assert.equal(invalidSize.profile, null);
    assert.ok(invalidSize.errors.some((e) => /between 1 and 20/i.test(e)));

    const decimalSize = validateUserProfile(makeProfile({ householdSize: 2.5 }));
    assert.equal(decimalSize.profile, null);

    const zeroNonRemote = validateUserProfile(
      makeProfile({ commuteMethod: 'walking', commuteDistanceKm: 0 })
    );
    assert.equal(zeroNonRemote.profile, null);
    assert.ok(zeroNonRemote.errors.some((e) => /greater than 0 km/i.test(e)));

    const tooFar = validateUserProfile(makeProfile({ commuteDistanceKm: 251 }));
    assert.equal(tooFar.profile, null);
  });

  it('sanitizes AQ & weather payloads while capping hourly entries and preserving invalid numeric flags', () => {
    const bigHourly = Array.from({ length: 60 }, (_, i) => ({
      time: `2026-11-29T00:00:00Z`,
      hourLabel: `${i}:00`,
      pm25: 10,
      pm10: 20,
      usAqi: 40,
      europeanAqi: 18,
      no2: 12,
      ozone: 30,
    }));
    const aq = sanitizeAirQualityPayload({
      usAqi: { value: -5 },
      hourly: bigHourly,
      pollutants: { pm25: { value: 'hack' } },
    });
    assert.ok(aq);
    assert.equal(aq.hourly.length, 48);
    assert.equal(aq.usAqi.value, -5);
    assert.ok(Number.isNaN(aq.pollutants.pm25.value));

    const wx = sanitizeWeatherPayload({
      temperatureC: 22,
      weatherCondition: 'Clear\u0007 sky',
    });
    assert.equal(wx?.weatherCondition, 'Clear sky');
  });
});

describe('7. Gemini Integration Tests & Credential/Safety Invariants', () => {
  const originalKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalKey;
    }
  });

  it('returns 503 when Gemini is unavailable / unconfigured and handles 401/429/fallback errors', async () => {
    delete process.env.GEMINI_API_KEY;
    await assert.rejects(
      () =>
        explainRecommendationBundleWithGemini({
          location: makeProfile().location,
          airQuality: makeAq(),
          weather: null,
          profile: makeProfile(),
          preferredScale: 'us_aqi',
        }),
      (err: Error & { statusCode?: number }) => err.statusCode === 503
    );

    process.env.GEMINI_API_KEY = 'YOUR_GEMINI_API_KEY';
    await assert.rejects(
      () =>
        explainRecommendationBundleWithGemini({
          location: makeProfile().location,
          airQuality: makeAq(),
          weather: null,
          profile: makeProfile(),
          preferredScale: 'us_aqi',
        }),
      (err: Error & { statusCode?: number }) => err.statusCode === 503
    );

    const authFailClient = {
      models: {
        generateContent: async () => {
          const err = new Error('API_KEY_INVALID');
          (err as Error & { status?: number }).status = 403;
          throw err;
        },
      },
    };
    await assert.rejects(
      () =>
        explainRecommendationBundleWithGemini(
          {
            location: makeProfile().location,
            airQuality: makeAq(),
            weather: null,
            profile: makeProfile(),
            preferredScale: 'us_aqi',
          },
          authFailClient as never
        ),
      (err: Error & { statusCode?: number }) => err.statusCode === 502
    );

    const quotaClient = {
      models: {
        generateContent: async () => {
          const err = new Error('RESOURCE_EXHAUSTED');
          (err as Error & { status?: number }).status = 429;
          throw err;
        },
      },
    };
    await assert.rejects(
      () =>
        explainRecommendationBundleWithGemini(
          {
            location: makeProfile().location,
            airQuality: makeAq(),
            weather: null,
            profile: makeProfile(),
            preferredScale: 'us_aqi',
          },
          quotaClient as never
        ),
      (err: Error & { statusCode?: number }) => err.statusCode === 429
    );
  });

  it('falls back cleanly when primary model is 503 UNAVAILABLE and enforces locked deterministic safety rules', async () => {
    const modelsCalled: string[] = [];
    let capturedSystem = '';
    const fallbackClient = {
      models: {
        generateContent: async (req: {
          model: string;
          config?: { systemInstruction?: string };
        }) => {
          modelsCalled.push(req.model);
          capturedSystem = req.config?.systemInstruction ?? '';
          if (req.model === 'gemini-4-hydrogen') {
            const err = new Error('UNAVAILABLE');
            (err as Error & { status?: number }).status = 503;
            throw err;
          }
          return { text: 'Summary citing US EPA AQI 165.' };
        },
      },
    };

    const res = await explainRecommendationBundleWithGemini(
      {
        location: makeProfile().location,
        airQuality: makeAq(),
        weather: null,
        profile: makeProfile(),
        preferredScale: 'us_aqi',
      },
      fallbackClient as never
    );

    assert.deepEqual(modelsCalled, ['gemini-4-hydrogen', 'gemini-3.8-flash']);
    assert.equal(res.model, 'gemini-3.8-flash');
    assert.equal(res.scenario, 'SCENARIO_4_SEVERE');
    assert.match(capturedSystem, /MUST strictly adhere to the LOCKED SCENARIO/i);
    assert.ok(
      res.safetyRulesEnforced.some((r) => /PRIORITIZE exposure reduction/i.test(r))
    );
  });

  it('verifies client production bundle never contains server GEMINI_API_KEY credentials', () => {
    const sentinelKey = 'SENTINEL_SECRET_KEY_DO_NOT_LEAK_987654';
    const rootDir = path.resolve(import.meta.dirname, '..', '..', '..');
    const distDir = path.join(rootDir, 'dist');

    try {
      execFileSync(
        process.execPath,
        [path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'],
        {
          cwd: rootDir,
          env: { ...process.env, GEMINI_API_KEY: sentinelKey },
          stdio: ['ignore', 'pipe', 'pipe'],
        }
      );

      const walkFiles = (dir: string): string[] =>
        fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
          const full = path.join(dir, entry.name);
          return entry.isDirectory() ? walkFiles(full) : [full];
        });

      const builtFiles = walkFiles(distDir);
      assert.ok(builtFiles.length > 0, 'Expected Vite build output files');
      for (const file of builtFiles) {
        const content = fs.readFileSync(file, 'utf8');
        assert.equal(
          content.includes(sentinelKey),
          false,
          `Found leaked API key in client build file: ${file}`
        );
        assert.equal(
          content.includes('GEMINI_API_KEY'),
          false,
          `Found GEMINI_API_KEY reference in client build file: ${file}`
        );
      }
    } finally {
      fs.rmSync(distDir, { recursive: true, force: true });
    }
  });
});
