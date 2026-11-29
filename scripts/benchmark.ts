import { performance } from 'node:perf_hooks';
import { interpretEuropeanAqi, interpretUsAqi } from '../src/utils/aqiThresholds.js';
import type { AirQualityResponse, UserProfile } from '../src/types/breathewise.js';
import { calculateSustainableCommute } from '../server/services/environmentalImpactService.js';
import { generateDeterministicRecommendations } from '../server/services/recommendationService.js';
import { TtlCache } from '../server/utils/cache.js';

const NOW_ISO = new Date().toISOString();

const sampleAq: AirQualityResponse = {
  provider: 'Open-Meteo Air Quality API',
  providerAdapter: 'open-meteo',
  fetchedAt: NOW_ISO,
  observedAt: NOW_ISO,
  timezone: 'Asia/Kolkata',
  cached: false,
  stale: false,
  latitude: 28.6139,
  longitude: 77.209,
  usAqi: interpretUsAqi(210, 'IN'),
  europeanAqi: interpretEuropeanAqi(88, 'IN'),
  pollutants: {
    pm25: { value: 92, unit: 'µg/m³', label: 'PM2.5 Fine Particulates' },
    pm10: { value: 145, unit: 'µg/m³', label: 'PM10 Coarse Particulates' },
    no2: { value: 64, unit: 'µg/m³', label: 'Nitrogen Dioxide (NO₂)' },
    ozone: { value: 48, unit: 'µg/m³', label: 'Ground-Level Ozone (O₃)' },
    co: { value: 900, unit: 'µg/m³', label: 'Carbon Monoxide (CO)' },
  },
  hourly: [],
  missingFields: [],
};

const sampleProfile: UserProfile = {
  location: {
    name: 'New Delhi',
    admin1: 'Delhi',
    country: 'India',
    countryCode: 'IN',
    latitude: 28.6139,
    longitude: 77.209,
    timezone: 'Asia/Kolkata',
  },
  householdSize: 4,
  hasChildren: true,
  hasOlderAdults: true,
  commuteMethod: 'private_vehicle',
  commuteDistanceKm: 12,
  workArrangement: 'on_site',
  outdoorPreferences: ['walking', 'gardening'],
  indoorFacilities: ['hepa_purifier', 'sealed_windows'],
  preferredAqiScale: 'us_aqi',
  updatedAt: NOW_ISO,
};

function bench(label: string, iterations: number, fn: () => void): void {
  for (let i = 0; i < 50; i++) fn();
  const start = performance.now();
  for (let i = 0; i < iterations; i++) fn();
  const elapsedMs = performance.now() - start;
  const avgUs = (elapsedMs * 1000) / iterations;
  console.info(
    `${label}: ${iterations} runs in ${elapsedMs.toFixed(2)} ms (${avgUs.toFixed(2)} µs/op)`
  );
}

bench('Deterministic Recommendation Engine (Severe Smog)', 2000, () => {
  generateDeterministicRecommendations({
    airQuality: sampleAq,
    weather: null,
    profile: sampleProfile,
    preferredScale: 'us_aqi',
  });
});

bench('Sustainable Commute Calculator (5 modes + AQI guardrail)', 5000, () => {
  calculateSustainableCommute({
    distanceKm: 12,
    roundTrip: true,
    baselineMode: 'private_vehicle',
    airQualityContext: { usAqi: 210, pm25: 92, observedAt: NOW_ISO },
  });
});

const cache = new TtlCache<number>(200);
cache.set('delhi', 210, 60_000);
bench('TtlCache LRU Hit Lookup', 20_000, () => {
  cache.get('delhi');
});
