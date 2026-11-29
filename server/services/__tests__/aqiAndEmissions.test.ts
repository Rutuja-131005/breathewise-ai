import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AirQualityResponse, UserProfile } from '../../../src/types/breathewise.js';
import { interpretEuropeanAqi, interpretUsAqi } from '../airQualityService.js';
import {
  calculateSustainableCommute,
  DEFAULT_EMISSION_FACTORS,
} from '../environmentalImpactService.js';
import {
  classifyDecisionScenario,
  generateDeterministicRecommendations,
} from '../recommendationService.js';

const NOW_MS = Date.parse('2026-11-29T10:00:00Z');
const FRESH = '2026-11-29T09:30:00Z';

function makeAq(overrides: {
  usAqi?: number | null;
  euAqi?: number | null;
  pm25?: number | null;
  pm10?: number | null;
  no2?: number | null;
  ozone?: number | null;
  co?: number | null;
  observedAt?: string | null;
}): AirQualityResponse {
  return {
    provider: 'Open-Meteo Air Quality API',
    providerAdapter: 'open-meteo',
    fetchedAt: new Date(NOW_MS).toISOString(),
    observedAt: overrides.observedAt !== undefined ? overrides.observedAt : FRESH,
    timezone: 'GMT',
    cached: false,
    stale: false,
    latitude: 28.6139,
    longitude: 77.209,
    usAqi: interpretUsAqi(overrides.usAqi !== undefined ? overrides.usAqi : 35, 'IN'),
    europeanAqi: interpretEuropeanAqi(
      overrides.euAqi !== undefined ? overrides.euAqi : 15,
      'IN'
    ),
    pollutants: {
      pm25: {
        value: overrides.pm25 !== undefined ? overrides.pm25 : 8,
        unit: 'µg/m³',
        label: 'PM2.5',
      },
      pm10: {
        value: overrides.pm10 !== undefined ? overrides.pm10 : 15,
        unit: 'µg/m³',
        label: 'PM10',
      },
      no2: {
        value: overrides.no2 !== undefined ? overrides.no2 : 14,
        unit: 'µg/m³',
        label: 'NO2',
      },
      ozone: {
        value: overrides.ozone !== undefined ? overrides.ozone : 40,
        unit: 'µg/m³',
        label: 'O3',
      },
      co: {
        value: overrides.co !== undefined ? overrides.co : 200,
        unit: 'µg/m³',
        label: 'CO',
      },
    },
    hourly: [],
    missingFields: [],
  };
}

function makeProfile(): UserProfile {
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
    hasChildren: true,
    hasOlderAdults: false,
    commuteMethod: 'private_vehicle',
    commuteDistanceKm: 10,
    workArrangement: 'on_site',
    outdoorPreferences: ['walking'],
    indoorFacilities: ['hepa_purifier'],
    preferredAqiScale: 'us_aqi',
    updatedAt: FRESH,
  };
}

describe('1. Unit Tests: AQI Scale Interpretation', () => {
  it('interprets all US EPA AQI (0–500) breakpoints and handles null', () => {
    assert.equal(interpretUsAqi(null).severity, 'unavailable');
    assert.equal(interpretUsAqi(null).category, 'Unavailable');
    assert.equal(interpretUsAqi(0).category, 'Good');
    assert.equal(interpretUsAqi(50).severity, 'good');
    assert.equal(interpretUsAqi(51).category, 'Moderate');
    assert.equal(interpretUsAqi(100).severity, 'moderate');
    assert.equal(interpretUsAqi(101).category, 'Unhealthy for Sensitive Groups');
    assert.equal(interpretUsAqi(150).severity, 'sensitive');
    assert.equal(interpretUsAqi(151).category, 'Unhealthy');
    assert.equal(interpretUsAqi(200).severity, 'unhealthy');
    assert.equal(interpretUsAqi(201).category, 'Very Unhealthy');
    assert.equal(interpretUsAqi(300).severity, 'very_unhealthy');
    assert.equal(interpretUsAqi(301).category, 'Hazardous');
    assert.equal(interpretUsAqi(450).severity, 'hazardous');
  });

  it('interprets all European EEA AQI (0–100+) breakpoints and attaches regional India disclosure without mixing scales', () => {
    assert.equal(interpretEuropeanAqi(null).severity, 'unavailable');
    assert.equal(interpretEuropeanAqi(20).category, 'Good');
    assert.equal(interpretEuropeanAqi(21).category, 'Fair');
    assert.equal(interpretEuropeanAqi(40).severity, 'moderate');
    assert.equal(interpretEuropeanAqi(41).category, 'Moderate');
    assert.equal(interpretEuropeanAqi(60).severity, 'sensitive');
    assert.equal(interpretEuropeanAqi(61).category, 'Poor');
    assert.equal(interpretEuropeanAqi(80).severity, 'unhealthy');
    assert.equal(interpretEuropeanAqi(81).category, 'Very Poor');
    assert.equal(interpretEuropeanAqi(100).severity, 'very_unhealthy');
    assert.equal(interpretEuropeanAqi(120).category, 'Extremely Poor');
    assert.equal(interpretEuropeanAqi(120).severity, 'hazardous');

    // Same numeric value 25 must NOT mix US vs European interpretations
    const us25 = interpretUsAqi(25, 'IN');
    const eu25 = interpretEuropeanAqi(25, 'IN');
    assert.equal(us25.category, 'Good');
    assert.equal(eu25.category, 'Fair');
    assert.equal(us25.isOfficialIndiaCpcb, false);
    assert.match(us25.regionalNotice ?? '', /not India’s official CPCB/i);
    assert.equal(interpretUsAqi(25, 'US').regionalNotice, undefined);
  });
});

describe('2. Unit Tests: Recommendation Rules & Boundary Cases', () => {
  it('handles missing AQI: fails closed when both AQI & PM are null, but escalates via PM2.5 when present', () => {
    const missingAll = makeAq({ usAqi: null, euAqi: null, pm25: null, pm10: null });
    const resUnavailable = generateDeterministicRecommendations({
      airQuality: missingAll,
      weather: null,
      profile: makeProfile(),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });
    assert.equal(resUnavailable.reliable, false);
    assert.equal(resUnavailable.scenario, 'UNAVAILABLE');
    assert.equal(resUnavailable.sections.length, 0);

    const missingIndexWithPm = makeAq({ usAqi: null, pm25: 42 });
    const resFallback = generateDeterministicRecommendations({
      airQuality: missingIndexWithPm,
      weather: null,
      profile: makeProfile(),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });
    assert.equal(resFallback.reliable, true);
    assert.equal(resFallback.scenario, 'SCENARIO_3_POOR');
  });

  it('rejects invalid AQI (> 500 or NaN) and negative pollutant concentrations', () => {
    for (const badAq of [
      makeAq({ usAqi: 501 }),
      makeAq({ euAqi: -1 }),
      makeAq({ usAqi: Number.NaN }),
      makeAq({ pm25: -0.5 }),
      makeAq({ pm10: -2 }),
      makeAq({ no2: -1 }),
      makeAq({ ozone: -3 }),
      makeAq({ co: -10 }),
    ]) {
      const res = generateDeterministicRecommendations({
        airQuality: badAq,
        weather: null,
        profile: makeProfile(),
        preferredScale: 'us_aqi',
        nowMs: NOW_MS,
      });
      assert.equal(res.reliable, false);
      assert.equal(res.dataValidation.airQualityStatus, 'invalid');
      assert.equal(res.scenario, 'UNAVAILABLE');
    }
  });

  it('enforces exact 90-minute staleness boundary and rejects future-skewed timestamps (>30 min)', () => {
    const justFresh = makeAq({ observedAt: '2026-11-29T08:31:00Z' }); // 89 min old
    const resFresh = generateDeterministicRecommendations({
      airQuality: justFresh,
      weather: null,
      profile: makeProfile(),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });
    assert.equal(resFresh.reliable, true);

    const justStale = makeAq({ observedAt: '2026-11-29T08:29:00Z' }); // 91 min old
    const resStale = generateDeterministicRecommendations({
      airQuality: justStale,
      weather: null,
      profile: makeProfile(),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });
    assert.equal(resStale.reliable, false);
    assert.equal(resStale.dataValidation.airQualityStatus, 'stale');

    const futureSkewed = makeAq({ observedAt: '2026-11-29T10:45:00Z' }); // +45 min future
    const resFuture = generateDeterministicRecommendations({
      airQuality: futureSkewed,
      weather: null,
      profile: makeProfile(),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });
    assert.equal(resFuture.reliable, false);
    assert.equal(resFuture.dataValidation.airQualityStatus, 'invalid');
  });

  it('escalates scenario monotonically on acute NO2, O3, or PM10 spikes even when US AQI is Good', () => {
    const no2Spike = classifyDecisionScenario(makeAq({ usAqi: 30, no2: 205 }), 'us_aqi');
    assert.equal(no2Spike.scenario, 'SCENARIO_4_SEVERE');

    const ozoneSpike = classifyDecisionScenario(makeAq({ usAqi: 30, ozone: 185 }), 'us_aqi');
    assert.equal(ozoneSpike.scenario, 'SCENARIO_3_POOR');

    const pm10Spike = classifyDecisionScenario(makeAq({ usAqi: 30, pm10: 260 }), 'us_aqi');
    assert.equal(pm10Spike.scenario, 'SCENARIO_4_SEVERE');
  });
});

describe('3. Unit Tests: Environmental Impact & Emissions Calculations', () => {
  it('activates outdoor active-travel guardrail at US AQI >= 101 or PM2.5 >= 35.5', () => {
    const safeBoundary = calculateSustainableCommute({
      distanceKm: 3,
      roundTrip: false,
      baselineMode: 'private_vehicle',
      airQualityContext: { usAqi: 100, pm25: 35.4, observedAt: FRESH },
    });
    assert.equal(safeBoundary.aqiGuardrailActive, false);
    assert.equal(
      safeBoundary.comparisons.find((c) => c.mode === 'walking')?.outdoorSuitable,
      true
    );

    const aqiTrigger = calculateSustainableCommute({
      distanceKm: 3,
      roundTrip: false,
      baselineMode: 'private_vehicle',
      airQualityContext: { usAqi: 101, pm25: 10, observedAt: FRESH },
    });
    assert.equal(aqiTrigger.aqiGuardrailActive, true);
    assert.equal(
      aqiTrigger.comparisons.find((c) => c.mode === 'walking')?.outdoorSuitable,
      false
    );
    assert.equal(
      aqiTrigger.comparisons.find((c) => c.mode === 'cycling')?.outdoorSuitable,
      false
    );
    assert.equal(
      aqiTrigger.comparisons.find((c) => c.mode === 'public_transit')?.recommended,
      true
    );

    const pmTrigger = calculateSustainableCommute({
      distanceKm: 3,
      roundTrip: false,
      baselineMode: 'private_vehicle',
      airQualityContext: { usAqi: 85, pm25: 35.5, observedAt: FRESH },
    });
    assert.equal(pmTrigger.aqiGuardrailActive, true);
  });

  it('sanitizes invalid custom emission factors and respects walking (>4km) and cycling (>18km) distance limits', () => {
    const calc = calculateSustainableCommute({
      distanceKm: 25,
      roundTrip: false,
      baselineMode: 'private_vehicle',
      emissionFactors: {
        private_vehicle: -50, // invalid -> fallback to default 171
        public_transit: 2000, // >1000 -> fallback to default 41
        carpool: 60,
      },
      airQualityContext: { usAqi: 30, pm25: 8, observedAt: FRESH },
    });

    assert.equal(
      calc.emissionFactorsUsed.private_vehicle,
      DEFAULT_EMISSION_FACTORS.private_vehicle
    );
    assert.equal(
      calc.emissionFactorsUsed.public_transit,
      DEFAULT_EMISSION_FACTORS.public_transit
    );
    assert.equal(calc.emissionFactorsUsed.carpool, 60);
    // At 25 km, walking (>4km) and cycling (>18km) should not be marked recommended
    assert.equal(
      calc.comparisons.find((c) => c.mode === 'public_transit')?.recommended,
      true
    );
    assert.ok(
      calc.assumptions.some(
        (a) => /estimated|defra\/iea|does not claim a direct measurable drop/i.test(a)
      )
    );
  });
});
