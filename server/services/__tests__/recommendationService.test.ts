import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  AirQualityResponse,
  UserProfile,
  WeatherResponse,
} from '../../../src/types/breathewise.js';
import {
  classifyDecisionScenario,
  evaluateWeatherConsistency,
  generateDeterministicRecommendations,
  validateEnvironmentalInputs,
} from '../recommendationService.js';

const NOW_MS = Date.parse('2026-11-29T08:00:00Z');
const FRESH_OBSERVED_AT = '2026-11-29T07:30:00Z';

function buildAirQuality(overrides: {
  usAqi?: number | null;
  euAqi?: number | null;
  pm25?: number | null;
  pm10?: number | null;
  no2?: number | null;
  ozone?: number | null;
  co?: number | null;
  observedAt?: string | null;
  stale?: boolean;
}): AirQualityResponse {
  const usVal = overrides.usAqi !== undefined ? overrides.usAqi : 35;
  const euVal = overrides.euAqi !== undefined ? overrides.euAqi : 16;

  return {
    provider: 'Open-Meteo Air Quality API',
    providerAdapter: 'open-meteo',
    fetchedAt: new Date(NOW_MS).toISOString(),
    observedAt: overrides.observedAt !== undefined ? overrides.observedAt : FRESH_OBSERVED_AT,
    timezone: 'GMT',
    cached: false,
    stale: overrides.stale ?? false,
    latitude: 28.6139,
    longitude: 77.209,
    usAqi: {
      scale: 'us_aqi',
      scaleName: 'US EPA AQI (via Open-Meteo)',
      provider: 'Open-Meteo Air Quality API',
      value: usVal,
      category: 'Test',
      severity: 'good',
      maxScaleLabel: '0–500',
      isOfficialIndiaCpcb: false,
    },
    europeanAqi: {
      scale: 'european_aqi',
      scaleName: 'European AQI (via Open-Meteo)',
      provider: 'Open-Meteo Air Quality API',
      value: euVal,
      category: 'Test',
      severity: 'good',
      maxScaleLabel: '0–100+',
      isOfficialIndiaCpcb: false,
    },
    pollutants: {
      pm25: { value: overrides.pm25 !== undefined ? overrides.pm25 : 8.5, unit: 'µg/m³', label: 'PM2.5' },
      pm10: { value: overrides.pm10 !== undefined ? overrides.pm10 : 18.0, unit: 'µg/m³', label: 'PM10' },
      no2: { value: overrides.no2 !== undefined ? overrides.no2 : 16.0, unit: 'µg/m³', label: 'NO2' },
      ozone: { value: overrides.ozone !== undefined ? overrides.ozone : 48.0, unit: 'µg/m³', label: 'O3' },
      co: { value: overrides.co !== undefined ? overrides.co : 210.0, unit: 'µg/m³', label: 'CO' },
    },
    hourly: [
      {
        time: '2026-11-29T12:00:00Z',
        hourLabel: '12:00 UTC',
        pm25: 14,
        pm10: 25,
        usAqi: 55,
        europeanAqi: 24,
        no2: 18,
        ozone: 52,
      },
    ],
    missingFields: [],
  };
}

function buildWeather(overrides: Partial<WeatherResponse> = {}): WeatherResponse {
  return {
    provider: 'Open-Meteo Weather API',
    fetchedAt: new Date(NOW_MS).toISOString(),
    observedAt: FRESH_OBSERVED_AT,
    timezone: 'GMT',
    cached: false,
    temperatureC: 21.5,
    relativeHumidityPct: 54,
    windSpeedKmh: 11.2,
    weatherCode: 1,
    weatherCondition: 'Mainly clear',
    ...overrides,
  };
}

function buildProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    location: {
      name: 'New Delhi',
      admin1: 'Delhi',
      country: 'India',
      countryCode: 'IN',
      latitude: 28.6139,
      longitude: 77.209,
    },
    householdSize: 4,
    hasChildren: true,
    hasOlderAdults: false,
    commuteMethod: 'private_vehicle',
    commuteDistanceKm: 10,
    workArrangement: 'hybrid',
    outdoorPreferences: ['jogging', 'kids_outdoor_play'],
    indoorFacilities: ['hepa_purifier', 'kitchen_exhaust', 'cross_ventilation'],
    preferredAqiScale: 'us_aqi',
    updatedAt: FRESH_OBSERVED_AT,
    ...overrides,
  };
}

function assertEveryRecommendationHasFullImpactFields(
  result: ReturnType<typeof generateDeterministicRecommendations>
) {
  assert.equal(result.reliable, true);
  assert.equal(result.sections.length, 5);
  for (const section of result.sections) {
    assert.ok(section.recommendations.length >= 1, `Expected recommendations in ${section.period}`);
    for (const rec of section.recommendations) {
      assert.ok(rec.action.length > 10, 'Missing action');
      assert.ok(rec.why_it_matters.length > 10, 'Missing why_it_matters');
      assert.ok(rec.household_benefit.length > 10, 'Missing household_benefit');
      assert.ok(rec.sustainability_contribution.length > 10, 'Missing sustainability_contribution');
      assert.ok(
        rec.benefit_measurement_type === 'estimated' ||
          rec.benefit_measurement_type === 'directly_measured',
        'Invalid benefit_measurement_type'
      );
      assert.ok(rec.measurement_basis.length > 10, 'Missing measurement_basis');
    }
  }
}

describe('BreatheWise Context-Aware Decision Engine', () => {
  it('SCENARIO 1: Good Air Quality (US AQI 32) encourages normal activity, sustainable transport, and preventive indoor habits', () => {
    const aq = buildAirQuality({ usAqi: 32, euAqi: 14, pm25: 7.4, pm10: 15.2 });
    const res = generateDeterministicRecommendations({
      airQuality: aq,
      weather: buildWeather(),
      profile: buildProfile({ commuteMethod: 'private_vehicle', commuteDistanceKm: 5 }),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });

    assert.equal(res.scenario, 'SCENARIO_1_GOOD');
    assert.equal(res.dataValidation.confidence, 'high');
    assertEveryRecommendationHasFullImpactFields(res);

    const travel = res.sections.find((s) => s.period === 'travel')?.recommendations[0];
    assert.ok(travel?.action.toLowerCase().includes('cycling') || travel?.action.toLowerCase().includes('public'));
  });

  it('SCENARIO 2: Moderate Pollution (US AQI 78) tailors activity sensitivity for households with children and reduces unnecessary emissions', () => {
    const aq = buildAirQuality({ usAqi: 78, euAqi: 34, pm25: 24.5, pm10: 58.0 });
    const res = generateDeterministicRecommendations({
      airQuality: aq,
      weather: buildWeather({ windSpeedKmh: 5.0 }),
      profile: buildProfile({ hasChildren: true, hasOlderAdults: true }),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });

    assert.equal(res.scenario, 'SCENARIO_2_MODERATE');
    assertEveryRecommendationHasFullImpactFields(res);

    const outdoor = res.sections.find((s) => s.period === 'outdoor')?.recommendations[0];
    assert.equal(outdoor?.priority, 'high');
    assert.match(outdoor?.action ?? '', /children and older adults/i);
  });

  it('SCENARIO 3: Poor Air Quality (US AQI 132) reduces prolonged outdoor exposure, blocks walking/cycling commutes, and offers indoor alternatives', () => {
    const aq = buildAirQuality({ usAqi: 132, euAqi: 54, pm25: 44.2, pm10: 95.0 });
    const res = generateDeterministicRecommendations({
      airQuality: aq,
      weather: buildWeather({ relativeHumidityPct: 86 }),
      profile: buildProfile({ commuteMethod: 'cycling', workArrangement: 'on_site' }),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });

    assert.equal(res.scenario, 'SCENARIO_3_POOR');
    assertEveryRecommendationHasFullImpactFields(res);

    const travel = res.sections.find((s) => s.period === 'travel')?.recommendations[0];
    assert.match(travel?.action ?? '', /do not walk or cycle/i);
  });

  it('SCENARIO 4: Very Poor / Severe Pollution (US AQI 234) prioritizes exposure reduction, postpones exercise, and adds sensitive-member clinical guidance', () => {
    const aq = buildAirQuality({ usAqi: 234, euAqi: 127, pm25: 135.0, pm10: 270.0 });
    const res = generateDeterministicRecommendations({
      airQuality: aq,
      weather: buildWeather({ windSpeedKmh: 3.1 }),
      profile: buildProfile({ hasChildren: true, hasOlderAdults: true, workArrangement: 'hybrid' }),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });

    assert.equal(res.scenario, 'SCENARIO_4_SEVERE');
    assertEveryRecommendationHasFullImpactFields(res);

    const outdoor = res.sections.find((s) => s.period === 'outdoor')?.recommendations[0];
    assert.equal(outdoor?.priority, 'high');
    assert.match(outdoor?.action ?? '', /cancel all outdoor workouts/i);
    assert.match(outdoor?.action ?? '', /healthcare professional/i);
  });

  it('SCALE NON-INTERCHANGEABILITY: Numeric value 52 means Moderate on US EPA AQI but Poor (Scenario 3) on European EEA AQI', () => {
    const aqSameNum = buildAirQuality({ usAqi: 52, euAqi: 52, pm25: 11.0, pm10: 20.0 });

    const usClass = classifyDecisionScenario(aqSameNum, 'us_aqi');
    const euClass = classifyDecisionScenario(aqSameNum, 'european_aqi');

    assert.equal(usClass.scenario, 'SCENARIO_2_MODERATE');
    assert.equal(euClass.scenario, 'SCENARIO_3_POOR');
  });

  it('DATA VALIDATION: Rejects invalid AQI values (negative or > 500)', () => {
    const invalidAq = buildAirQuality({ usAqi: -15, pm25: 10 });
    const res = generateDeterministicRecommendations({
      airQuality: invalidAq,
      weather: buildWeather(),
      profile: buildProfile(),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });

    assert.equal(res.reliable, false);
    assert.equal(res.scenario, 'UNAVAILABLE');
    assert.equal(res.dataValidation.airQualityStatus, 'invalid');
    assert.equal(res.sections.length, 0);
  });

  it('DATA VALIDATION: Rejects stale air-quality data older than 90 minutes', () => {
    const staleAq = buildAirQuality({
      usAqi: 42,
      observedAt: '2026-11-29T05:00:00Z', // 3 hours before NOW_MS
    });
    const res = generateDeterministicRecommendations({
      airQuality: staleAq,
      weather: buildWeather(),
      profile: buildProfile(),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });

    assert.equal(res.reliable, false);
    assert.equal(res.dataValidation.airQualityStatus, 'stale');
  });

  it('DATA VALIDATION: Detects missing secondary pollutants and reduces confidence transparently', () => {
    const partialAq = buildAirQuality({
      usAqi: 68,
      pm25: 20.4,
      no2: null,
      ozone: null,
      co: null,
    });
    const report = validateEnvironmentalInputs(partialAq, buildWeather(), 'us_aqi', NOW_MS);

    assert.equal(report.isValid, true);
    assert.equal(report.airQualityStatus, 'partial');
    assert.equal(report.confidence, 'reduced');
    assert.deepEqual(report.missingPollutants, ['NO2', 'Ozone (O3)', 'CO']);
  });

  it('DATA VALIDATION: Detects conflicting weather data (snowfall at 32°C) and degrades weather cleanly without crashing', () => {
    const conflictingWeather = buildWeather({
      temperatureC: 32.0,
      weatherCode: 75, // Heavy snowfall
      weatherCondition: 'Heavy snowfall',
    });

    const weatherCheck = evaluateWeatherConsistency(conflictingWeather, FRESH_OBSERVED_AT);
    assert.equal(weatherCheck.status, 'conflicting');

    const res = generateDeterministicRecommendations({
      airQuality: buildAirQuality({ usAqi: 40, pm25: 9.0 }),
      weather: conflictingWeather,
      profile: buildProfile(),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });

    assert.equal(res.reliable, true);
    assert.equal(res.dataValidation.weatherStatus, 'conflicting');
    assert.equal(res.dataValidation.confidence, 'reduced');
    assert.ok(res.dataValidation.warnings.some((w) => /conflicting weather/i.test(w)));
  });

  it('DATA VALIDATION: Handles unavailable weather data gracefully', () => {
    const res = generateDeterministicRecommendations({
      airQuality: buildAirQuality({ usAqi: 88, pm25: 28.0 }),
      weather: null,
      profile: buildProfile(),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });

    assert.equal(res.reliable, true);
    assert.equal(res.dataValidation.weatherStatus, 'unavailable');
    assert.equal(res.dataValidation.confidence, 'reduced');
  });
});
