import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateSustainableCommute } from '../environmentalImpactService.js';
import { generateDeterministicRecommendations } from '../recommendationService.js';
import {
  parseBoundedNumber,
  parseLatitude,
  parseLongitude,
  validateUserProfile,
} from '../../utils/validation.js';
import type { AirQualityResponse, UserProfile } from '../../../src/types/breathewise.js';

const NOW_MS = Date.parse('2026-11-29T08:00:00Z');
const FRESH = '2026-11-29T07:30:00Z';

function makeAq(usAqi: number, pm25: number): AirQualityResponse {
  return {
    provider: 'Open-Meteo Air Quality API',
    providerAdapter: 'open-meteo',
    fetchedAt: new Date(NOW_MS).toISOString(),
    observedAt: FRESH,
    timezone: 'GMT',
    cached: false,
    stale: false,
    latitude: 18.5196,
    longitude: 73.8554,
    usAqi: {
      scale: 'us_aqi',
      scaleName: 'US EPA AQI (via Open-Meteo)',
      provider: 'Open-Meteo Air Quality API',
      value: usAqi,
      category: 'Test',
      severity: 'good',
      maxScaleLabel: '0–500',
      isOfficialIndiaCpcb: false,
    },
    europeanAqi: {
      scale: 'european_aqi',
      scaleName: 'European AQI (via Open-Meteo)',
      provider: 'Open-Meteo Air Quality API',
      value: Math.round(usAqi / 2),
      category: 'Test',
      severity: 'good',
      maxScaleLabel: '0–100+',
      isOfficialIndiaCpcb: false,
    },
    pollutants: {
      pm25: { value: pm25, unit: 'µg/m³', label: 'PM2.5' },
      pm10: { value: pm25 * 1.4, unit: 'µg/m³', label: 'PM10' },
      no2: { value: 20, unit: 'µg/m³', label: 'NO2' },
      ozone: { value: 45, unit: 'µg/m³', label: 'O3' },
      co: { value: 250, unit: 'µg/m³', label: 'CO' },
    },
    hourly: [],
    missingFields: [],
  };
}

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    location: {
      name: 'Pune',
      admin1: 'Maharashtra',
      country: 'India',
      countryCode: 'IN',
      latitude: 18.5196,
      longitude: 73.8554,
    },
    householdSize: 3,
    hasChildren: false,
    hasOlderAdults: false,
    commuteMethod: 'private_vehicle',
    commuteDistanceKm: 12,
    workArrangement: 'on_site',
    outdoorPreferences: ['walking'],
    indoorFacilities: ['kitchen_exhaust'],
    preferredAqiScale: 'us_aqi',
    updatedAt: FRESH,
    ...overrides,
  };
}

describe('QA Audit Regression Suite (Tests 1, 4, 6)', () => {
  it('TEST 1: Validation accepts valid profile and rejects empty strings, invalid household sizes, and 0km non-remote commutes', () => {
    assert.equal(parseLatitude(''), null);
    assert.equal(parseLongitude('   '), null);
    assert.equal(parseBoundedNumber('', 0, 100), null);
    assert.equal(parseLatitude(18.5196), 18.5196);

    const valid = validateUserProfile(makeProfile());
    assert.equal(valid.errors.length, 0);
    assert.equal(valid.profile?.location.name, 'Pune');

    const incomplete = validateUserProfile({ householdSize: '' });
    assert.ok(incomplete.errors.length >= 2);
    assert.equal(incomplete.profile, null);

    const badNonRemote = validateUserProfile(
      makeProfile({ commuteMethod: 'private_vehicle', commuteDistanceKm: 0 })
    );
    assert.ok(badNonRemote.errors.some((e) => /greater than 0 km/i.test(e)));

    const validRemote = validateUserProfile(
      makeProfile({ commuteMethod: 'remote', commuteDistanceKm: 0 })
    );
    assert.equal(validRemote.errors.length, 0);
  });

  it('TEST 4: Older-adults-only household does not receive children-specific wording in Poor & Severe scenarios', () => {
    const olderOnly = makeProfile({ hasChildren: false, hasOlderAdults: true });

    const poorRes = generateDeterministicRecommendations({
      airQuality: makeAq(130, 44),
      weather: null,
      profile: olderOnly,
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });
    const poorOutdoor = poorRes.sections.find((s) => s.period === 'outdoor')?.recommendations[0];
    assert.match(poorOutdoor?.action ?? '', /older adults/i);
    assert.doesNotMatch(poorOutdoor?.action ?? '', /children/i);

    const severeRes = generateDeterministicRecommendations({
      airQuality: makeAq(220, 130),
      weather: null,
      profile: olderOnly,
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });
    const severeOutdoor = severeRes.sections.find((s) => s.period === 'outdoor')?.recommendations[0];
    assert.match(severeOutdoor?.action ?? '', /older adults/i);
    assert.doesNotMatch(severeOutdoor?.action ?? '', /children/i);
  });

  it('TEST 4: Remote commute profile receives tailored local-errand guidance in Good air quality', () => {
    const remoteRes = generateDeterministicRecommendations({
      airQuality: makeAq(30, 8),
      weather: null,
      profile: makeProfile({ commuteMethod: 'remote', commuteDistanceKm: 0, workArrangement: 'remote' }),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });
    const travel = remoteRes.sections.find((s) => s.period === 'travel')?.recommendations[0];
    assert.match(travel?.action ?? '', /local errands/i);
    assert.doesNotMatch(travel?.action ?? '', /remote routine along/i);
  });

  it('TEST 6: Commute calculator verifies formulas across distances, warns on missing AQ, and makes no city-AQI reduction claims', () => {
    // 10 km one-way -> 20 km round-trip: baseline car = 20 * 171 / 1000 = 3.42 kg
    // public transit = 20 * 41 / 1000 = 0.82 kg -> avoided = 2.60 kg
    const calc20 = calculateSustainableCommute({
      distanceKm: 10,
      roundTrip: true,
      baselineMode: 'private_vehicle',
      airQualityContext: { usAqi: 42, pm25: 9.2, observedAt: FRESH },
    });
    assert.equal(calc20.effectiveDistanceKm, 20);
    assert.equal(calc20.baselineEmissionsKg, 3.42);
    const transit = calc20.comparisons.find((c) => c.mode === 'public_transit');
    assert.equal(transit?.tripEmissionsKg, 0.82);
    assert.equal(transit?.co2AvoidedKg, 2.6);
    assert.ok(
      calc20.assumptions.some((a) => /does not claim a direct measurable drop in city-wide AQI/i.test(a))
    );

    // Without live AQ context, walking/cycling explicitly advise checking local air
    const calcNoAq = calculateSustainableCommute({
      distanceKm: 3,
      roundTrip: false,
      baselineMode: 'private_vehicle',
    });
    const walk = calcNoAq.comparisons.find((c) => c.mode === 'walking');
    assert.match(walk?.suitabilityNote ?? '', /live outdoor AQI is currently unavailable/i);
  });
});
