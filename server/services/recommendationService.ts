import type {
  AirQualityResponse,
  AqiScale,
  DataValidationReport,
  DecisionScenarioId,
  Recommendation,
  RecommendationBundle,
  RecommendationSection,
  UserProfile,
  WeatherResponse,
} from '../../src/types/breathewise.js';

const MAX_DATA_AGE_MS = 90 * 60 * 1000; // 90 minutes staleness ceiling
const MAX_FUTURE_SKEW_MS = 30 * 60 * 1000; // 30 minutes clock skew tolerance
const MAX_WEATHER_AQ_DRIFT_MS = 6 * 60 * 60 * 1000; // 6 hours max weather/AQ time gap

const SCENARIO_RANK: Record<Exclude<DecisionScenarioId, 'UNAVAILABLE'>, number> = {
  SCENARIO_1_GOOD: 1,
  SCENARIO_2_MODERATE: 2,
  SCENARIO_3_POOR: 3,
  SCENARIO_4_SEVERE: 4,
};

export interface ScenarioClassification {
  scenario: Exclude<DecisionScenarioId, 'UNAVAILABLE'>;
  scenarioTitle: string;
  scenarioSummary: string;
  scaleName: string;
  scaleCategory: string;
  decisionBasis: string;
  safetyRulesLocked: string[];
}

export interface RecommendationEngineInput {
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  profile: UserProfile | null;
  preferredScale?: AqiScale;
  /** Optional clock override for deterministic unit testing */
  nowMs?: number;
}

function isValidNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function parseUtcTimestamp(ts: string | null | undefined): number | null {
  if (!ts || typeof ts !== 'string') return null;
  const normalized = ts.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(ts) ? ts : `${ts}Z`;
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Step 1: Reusable, strict input validator for air quality, pollutants, timestamps, and weather.
 * Rejects invalid AQI bounds, detects missing pollutants, catches stale data, and flags conflicting weather.
 */
export function validateEnvironmentalInputs(
  airQuality: AirQualityResponse | null,
  weather: WeatherResponse | null,
  scale: AqiScale,
  nowMs = Date.now()
): DataValidationReport {
  const validationErrors: string[] = [];
  const warnings: string[] = [];
  const missingPollutants: string[] = [];

  if (!airQuality) {
    return {
      isValid: false,
      airQualityStatus: 'unavailable',
      weatherStatus: weather ? 'valid' : 'unavailable',
      confidence: 'none',
      missingPollutants: ['PM2.5', 'PM10', 'NO2', 'Ozone (O3)', 'CO'],
      validationErrors: [
        'Live air-quality data is unavailable. Confident recommendations cannot be generated without verified measurements.',
      ],
      warnings: weather ? [] : ['Live weather data is also unavailable.'],
    };
  }

  // 1. Validate AQI bounds strictly per scale (never accept negative, NaN, or > 500)
  const usAqiVal = airQuality.usAqi?.value ?? null;
  const euAqiVal = airQuality.europeanAqi?.value ?? null;
  const activeAqiVal = scale === 'european_aqi' ? euAqiVal : usAqiVal;

  if (usAqiVal !== null && (!isValidNumber(usAqiVal) || usAqiVal < 0 || usAqiVal > 500)) {
    validationErrors.push(
      `Invalid US EPA AQI value (${String(usAqiVal)}). Valid US AQI readings must be between 0 and 500.`
    );
  }
  if (euAqiVal !== null && (!isValidNumber(euAqiVal) || euAqiVal < 0 || euAqiVal > 500)) {
    validationErrors.push(
      `Invalid European AQI value (${String(euAqiVal)}). Valid European AQI readings must be between 0 and 500.`
    );
  }

  // 2. Validate pollutant physical bounds & detect missing pollutants
  const pollutantChecks: Array<{
    label: string;
    value: number | null | undefined;
    maxPlausible: number;
  }> = [
    { label: 'PM2.5', value: airQuality.pollutants?.pm25?.value, maxPlausible: 2000 },
    { label: 'PM10', value: airQuality.pollutants?.pm10?.value, maxPlausible: 3000 },
    { label: 'NO2', value: airQuality.pollutants?.no2?.value, maxPlausible: 2000 },
    { label: 'Ozone (O3)', value: airQuality.pollutants?.ozone?.value, maxPlausible: 1500 },
    { label: 'CO', value: airQuality.pollutants?.co?.value, maxPlausible: 100000 },
  ];

  for (const check of pollutantChecks) {
    if (check.value === null || check.value === undefined) {
      missingPollutants.push(check.label);
    } else if (!isValidNumber(check.value) || check.value < 0 || check.value > check.maxPlausible) {
      validationErrors.push(
        `Invalid ${check.label} concentration (${String(check.value)} µg/m³). Pollutant concentrations must be non-negative and within physical limits.`
      );
    }
  }

  if (validationErrors.length > 0) {
    return {
      isValid: false,
      airQualityStatus: 'invalid',
      weatherStatus: evaluateWeatherConsistency(weather, airQuality.observedAt).status,
      confidence: 'none',
      missingPollutants,
      validationErrors,
      warnings,
    };
  }

  // 3. Check staleness & future timestamp skew
  const observedMs = parseUtcTimestamp(airQuality.observedAt);
  const isStaleByClock =
    observedMs === null || nowMs - observedMs > MAX_DATA_AGE_MS;
  const isFutureSkewed =
    observedMs !== null && observedMs - nowMs > MAX_FUTURE_SKEW_MS;

  if (airQuality.stale || isStaleByClock) {
    return {
      isValid: false,
      airQualityStatus: 'stale',
      weatherStatus: evaluateWeatherConsistency(weather, airQuality.observedAt).status,
      confidence: 'none',
      missingPollutants,
      validationErrors: [
        'Air-quality observation is stale (older than 90 minutes) or missing a valid timestamp. Refresh live measurements before relying on recommendations.',
      ],
      warnings,
    };
  }

  if (isFutureSkewed) {
    return {
      isValid: false,
      airQualityStatus: 'invalid',
      weatherStatus: evaluateWeatherConsistency(weather, airQuality.observedAt).status,
      confidence: 'none',
      missingPollutants,
      validationErrors: [
        'Air-quality observation timestamp is unexpectedly far in the future and failed integrity validation.',
      ],
      warnings,
    };
  }

  // 4. Require at least the selected AQI index OR core particulate matter (PM2.5/PM10)
  const pm25 = airQuality.pollutants?.pm25?.value ?? null;
  const pm10 = airQuality.pollutants?.pm10?.value ?? null;
  if (activeAqiVal === null && pm25 === null && pm10 === null) {
    return {
      isValid: false,
      airQualityStatus: 'unavailable',
      weatherStatus: evaluateWeatherConsistency(weather, airQuality.observedAt).status,
      confidence: 'none',
      missingPollutants,
      validationErrors: [
        `Selected AQI index (${scale === 'european_aqi' ? 'European AQI' : 'US AQI'}) and particulate matter (PM2.5/PM10) readings are all missing.`,
      ],
      warnings,
    };
  }

  // 5. Weather validation (missing or conflicting weather degrades context gracefully without fabricating)
  const weatherEval = evaluateWeatherConsistency(weather, airQuality.observedAt);
  warnings.push(...weatherEval.warnings);

  if (missingPollutants.length > 0) {
    warnings.push(
      `Missing pollutant channel(s): ${missingPollutants.join(', ')}. Rules rely on available verified measurements only.`
    );
  }

  const airQualityStatus = missingPollutants.length > 0 ? 'partial' : 'valid';
  const confidence =
    airQualityStatus === 'partial' || weatherEval.status !== 'valid' ? 'reduced' : 'high';

  return {
    isValid: true,
    airQualityStatus,
    weatherStatus: weatherEval.status,
    confidence,
    missingPollutants,
    validationErrors: [],
    warnings,
  };
}

/**
 * Reusable weather integrity checker: detects unavailable weather, out-of-range physical metrics,
 * weather-code vs temperature/condition contradictions, and large timestamp drift vs AQ readings.
 */
export function evaluateWeatherConsistency(
  weather: WeatherResponse | null,
  aqObservedAt: string | null
): { status: 'valid' | 'conflicting' | 'unavailable'; warnings: string[] } {
  if (!weather) {
    return {
      status: 'unavailable',
      warnings: [
        'Live weather conditions are unavailable; atmospheric dispersion guidance is omitted rather than assumed.',
      ],
    };
  }

  const { temperatureC, relativeHumidityPct, windSpeedKmh, weatherCode, weatherCondition } =
    weather;

  const allMissing =
    temperatureC === null &&
    relativeHumidityPct === null &&
    windSpeedKmh === null &&
    weatherCode === null;

  if (allMissing) {
    return {
      status: 'unavailable',
      warnings: ['Weather response contained no usable current measurements.'],
    };
  }

  const conflicts: string[] = [];

  if (temperatureC !== null && (temperatureC < -80 || temperatureC > 60)) {
    conflicts.push(`Out-of-range temperature (${temperatureC}°C)`);
  }
  if (relativeHumidityPct !== null && (relativeHumidityPct < 0 || relativeHumidityPct > 100)) {
    conflicts.push(`Invalid relative humidity (${relativeHumidityPct}%)`);
  }
  if (windSpeedKmh !== null && (windSpeedKmh < 0 || windSpeedKmh > 250)) {
    conflicts.push(`Invalid wind speed (${windSpeedKmh} km/h)`);
  }

  // Physical contradiction: snowfall WMO codes (71–77, 85–86) at warm temperatures (> 12°C)
  const isSnowCode =
    weatherCode !== null &&
    ((weatherCode >= 71 && weatherCode <= 77) || weatherCode === 85 || weatherCode === 86);
  if (isSnowCode && temperatureC !== null && temperatureC > 12) {
    conflicts.push(
      `Conflicting weather: snowfall code (${weatherCode}) reported alongside ${temperatureC}°C temperature`
    );
  }

  // Physical contradiction: freezing rain/drizzle codes (56, 57, 66, 67) at warm temperatures (> 10°C)
  const isFreezingCode =
    weatherCode === 56 || weatherCode === 57 || weatherCode === 66 || weatherCode === 67;
  if (isFreezingCode && temperatureC !== null && temperatureC > 10) {
    conflicts.push(
      `Conflicting weather: freezing precipitation code (${weatherCode}) reported at ${temperatureC}°C`
    );
  }

  // Contradiction between clear-sky code (0) and fog/rain text condition
  if (
    weatherCode === 0 &&
    typeof weatherCondition === 'string' &&
    /(rain|storm|snow|fog)/i.test(weatherCondition)
  ) {
    conflicts.push(
      `Conflicting weather: clear-sky WMO code (0) disagrees with description "${weatherCondition}"`
    );
  }

  // Large timestamp drift between weather and air quality
  const aqMs = parseUtcTimestamp(aqObservedAt);
  const wxMs = parseUtcTimestamp(weather.observedAt);
  if (aqMs !== null && wxMs !== null && Math.abs(aqMs - wxMs) > MAX_WEATHER_AQ_DRIFT_MS) {
    conflicts.push(
      'Weather observation timestamp differs from air-quality observation by more than 6 hours'
    );
  }

  if (conflicts.length > 0) {
    return {
      status: 'conflicting',
      warnings: [
        `Conflicting weather data detected (${conflicts.join('; ')}). Weather modifiers were ignored to avoid inaccurate advice.`,
      ],
    };
  }

  return { status: 'valid', warnings: [] };
}

/**
 * Step 2: Scale-aware official scenario classifier.
 * Explicitly separates US EPA AQI (0-500) and European EEA AQI (0-100+) breakpoints
 * and checks WHO/EPA pollutant concentration guidelines without conflating scales.
 */
export function classifyDecisionScenario(
  airQuality: AirQualityResponse,
  scale: AqiScale
): ScenarioClassification {
  let scenario: Exclude<DecisionScenarioId, 'UNAVAILABLE'> = 'SCENARIO_1_GOOD';
  const triggers: string[] = [];

  let scaleName = 'US EPA AQI (0–500 scale)';
  let scaleCategory = 'Unavailable';

  if (scale === 'european_aqi') {
    scaleName = 'European EEA AQI (0–100+ scale)';
    const eu = airQuality.europeanAqi?.value ?? null;
    if (eu !== null) {
      if (eu <= 20) {
        scenario = 'SCENARIO_1_GOOD';
        scaleCategory = 'Good (0–20)';
      } else if (eu <= 40) {
        scenario = 'SCENARIO_2_MODERATE';
        scaleCategory = 'Fair (21–40)';
      } else if (eu <= 60) {
        scenario = 'SCENARIO_3_POOR';
        scaleCategory = 'Moderate (41–60)';
      } else if (eu <= 80) {
        scenario = 'SCENARIO_4_SEVERE';
        scaleCategory = 'Poor (61–80)';
      } else if (eu <= 100) {
        scenario = 'SCENARIO_4_SEVERE';
        scaleCategory = 'Very Poor (81–100)';
      } else {
        scenario = 'SCENARIO_4_SEVERE';
        scaleCategory = 'Extremely Poor (>100)';
      }
      triggers.push(`European AQI ${Math.round(eu)} (${scaleCategory})`);
    }
  } else {
    scaleName = 'US EPA AQI (0–500 scale)';
    const us = airQuality.usAqi?.value ?? null;
    if (us !== null) {
      if (us <= 50) {
        scenario = 'SCENARIO_1_GOOD';
        scaleCategory = 'Good (0–50)';
      } else if (us <= 100) {
        scenario = 'SCENARIO_2_MODERATE';
        scaleCategory = 'Moderate (51–100)';
      } else if (us <= 150) {
        scenario = 'SCENARIO_3_POOR';
        scaleCategory = 'Unhealthy for Sensitive Groups (101–150)';
      } else if (us <= 200) {
        scenario = 'SCENARIO_4_SEVERE';
        scaleCategory = 'Unhealthy (151–200)';
      } else if (us <= 300) {
        scenario = 'SCENARIO_4_SEVERE';
        scaleCategory = 'Very Unhealthy (201–300)';
      } else {
        scenario = 'SCENARIO_4_SEVERE';
        scaleCategory = 'Hazardous (301–500)';
      }
      triggers.push(`US EPA AQI ${Math.round(us)} (${scaleCategory})`);
    }
  }

  const escalateTo = (
    candidate: Exclude<DecisionScenarioId, 'UNAVAILABLE'>,
    reason: string
  ) => {
    if (SCENARIO_RANK[candidate] > SCENARIO_RANK[scenario]) {
      scenario = candidate;
    }
    triggers.push(reason);
  };

  // Official pollutant concentration thresholds (US EPA / WHO health guidance)
  const pm25 = airQuality.pollutants.pm25.value;
  const pm10 = airQuality.pollutants.pm10.value;
  const no2 = airQuality.pollutants.no2.value;
  const ozone = airQuality.pollutants.ozone.value;

  if (pm25 !== null) {
    if (pm25 >= 55.5) {
      escalateTo('SCENARIO_4_SEVERE', `PM2.5 ${pm25} µg/m³ (≥55.5 µg/m³ severe threshold)`);
    } else if (pm25 >= 35.5) {
      escalateTo('SCENARIO_3_POOR', `PM2.5 ${pm25} µg/m³ (≥35.5 µg/m³ elevated threshold)`);
    } else if (pm25 >= 12.1) {
      escalateTo('SCENARIO_2_MODERATE', `PM2.5 ${pm25} µg/m³ (above 12.0 µg/m³ good cap)`);
    } else {
      triggers.push(`PM2.5 ${pm25} µg/m³ (within good range)`);
    }
  }

  if (pm10 !== null) {
    if (pm10 >= 255) {
      escalateTo('SCENARIO_4_SEVERE', `PM10 ${pm10} µg/m³ (≥255 µg/m³ severe coarse dust)`);
    } else if (pm10 >= 155) {
      escalateTo('SCENARIO_3_POOR', `PM10 ${pm10} µg/m³ (≥155 µg/m³ elevated coarse dust)`);
    } else if (pm10 >= 55) {
      escalateTo('SCENARIO_2_MODERATE', `PM10 ${pm10} µg/m³ (moderate coarse dust)`);
    }
  }

  // WHO 1-hour NO2 guideline (200 µg/m³) & elevated roadway NO2 (100 µg/m³)
  if (no2 !== null) {
    if (no2 >= 200) {
      escalateTo('SCENARIO_4_SEVERE', `NO₂ ${no2} µg/m³ (≥200 µg/m³ WHO 1h alert)`);
    } else if (no2 >= 100) {
      escalateTo('SCENARIO_3_POOR', `NO₂ ${no2} µg/m³ (elevated traffic NO₂)`);
    }
  }

  // EEA/WHO acute ozone threshold (180 µg/m³ information threshold, 240 µg/m³ alert)
  if (ozone !== null) {
    if (ozone >= 240) {
      escalateTo('SCENARIO_4_SEVERE', `Ozone ${ozone} µg/m³ (≥240 µg/m³ alert level)`);
    } else if (ozone >= 180) {
      escalateTo('SCENARIO_3_POOR', `Ozone ${ozone} µg/m³ (≥180 µg/m³ information threshold)`);
    }
  }

  const metaByScenario: Record<
    Exclude<DecisionScenarioId, 'UNAVAILABLE'>,
    { title: string; summary: string; rules: string[] }
  > = {
    SCENARIO_1_GOOD: {
      title: 'Scenario 1: Good Air Quality',
      summary:
        'Measured outdoor air quality is within good thresholds. Normal outdoor activities, sustainable transport, and preventive indoor habits are appropriate.',
      rules: [
        'Normal outdoor activities are supported by current measurements (never guarantee zero risk for individuals with clinical respiratory conditions).',
        'Encourage low-emission transport (walking, cycling, public transit, carpooling).',
        'Recommend preventive indoor practices (brief cross-ventilation, cooking exhaust, dust control).',
      ],
    },
    SCENARIO_2_MODERATE: {
      title: 'Scenario 2: Moderate Pollution',
      summary:
        'Air quality is moderate. Reduce unnecessary trip emissions, monitor hourly changes, and tailor outdoor exertion for sensitive household members.',
      rules: [
        'Encourage reducing unnecessary private vehicle emissions.',
        'Advise monitoring hourly air-quality changes before prolonged outdoor activity.',
        'Differentiate guidance for sensitive groups (children, older adults, respiratory sensitivity) vs. general adults.',
      ],
    },
    SCENARIO_3_POOR: {
      title: 'Scenario 3: Poor Air Quality',
      summary:
        'Air quality poses heightened risk during prolonged or vigorous outdoor exposure. Shorten outdoor exposure, move strenuous routines indoors, and apply family precautions.',
      rules: [
        'Do NOT recommend outdoor walking or cycling commutes along urban corridors.',
        'Recommend reducing prolonged or vigorous outdoor exposure and shifting to indoor alternatives.',
        'Provide explicit family precautions for children and older adults.',
      ],
    },
    SCENARIO_4_SEVERE: {
      title: 'Scenario 4: Very Poor or Severe Pollution',
      summary:
        'High pollution levels require prioritizing exposure reduction. Postpone outdoor exercise, stay indoors with clean-air controls, and apply elevated precautions for sensitive household members.',
      rules: [
        'PRIORITIZE exposure reduction above all other goals.',
        'Recommend postponing outdoor exercise and avoiding walking/cycling commutes.',
        'Keep windows closed and activate HEPA / closed indoor recirculation.',
        'Provide dedicated precautionary guidance for sensitive household members and recommend consulting healthcare professionals for symptoms.',
      ],
    },
  };

  const meta = metaByScenario[scenario];

  return {
    scenario,
    scenarioTitle: meta.title,
    scenarioSummary: meta.summary,
    scaleName,
    scaleCategory,
    decisionBasis: triggers.join(' · '),
    safetyRulesLocked: meta.rules,
  };
}

function makeRec(params: {
  title: string;
  action: string;
  why_it_matters: string;
  priority: Recommendation['priority'];
  category: Recommendation['category'];
  household_benefit: string;
  sustainability_contribution: string;
  benefit_measurement_type?: Recommendation['benefit_measurement_type'];
  measurement_basis?: string;
}): Recommendation {
  const measurementType = params.benefit_measurement_type ?? 'estimated';
  const measurementBasis =
    params.measurement_basis ??
    'Estimated — derived from official EPA/WHO exposure guidance and household context; not directly measured by an in-home sensor.';

  return {
    title: params.title,
    description: params.action,
    action: params.action,
    reason: params.why_it_matters,
    why_it_matters: params.why_it_matters,
    priority: params.priority,
    category: params.category,
    expected_benefit: params.household_benefit,
    household_benefit: params.household_benefit,
    sustainability_contribution: params.sustainability_contribution,
    benefit_measurement_type: measurementType,
    measurement_basis: measurementBasis,
  };
}

/**
 * Step 3: Main context-aware deterministic recommendation engine.
 * Combines live AQ, pollutants, scale-specific AQI category, validated weather,
 * household composition, commute preferences, outdoor preferences, and indoor facilities.
 */
export function generateDeterministicRecommendations(
  input: RecommendationEngineInput
): RecommendationBundle {
  const scale: AqiScale =
    input.preferredScale ?? input.profile?.preferredAqiScale ?? 'us_aqi';
  const nowMs = input.nowMs ?? Date.now();
  const generatedAt = new Date(nowMs).toISOString();
  const aq = input.airQuality;
  const profile = input.profile;

  const dataValidation = validateEnvironmentalInputs(aq, input.weather, scale, nowMs);

  // Never generate confident recommendations from unavailable, stale, or invalid data
  if (!dataValidation.isValid || !aq) {
    const activeVal = aq
      ? scale === 'european_aqi'
        ? aq.europeanAqi.value
        : aq.usAqi.value
      : null;

    return {
      reliable: false,
      unavailableReason:
        dataValidation.validationErrors[0] ??
        'Reliable recommendations cannot be generated from current data.',
      scenario: 'UNAVAILABLE',
      scenarioTitle: 'Data Unavailable or Invalid',
      scenarioSummary:
        'BreatheWise does not generate confident recommendations when live air-quality measurements are unavailable, stale, or invalid.',
      decisionBasis: dataValidation.validationErrors.join(' '),
      safetyRulesLocked: [
        'Do not fabricate or estimate live AQI readings.',
        'Advise refreshing verified live monitoring feeds before planning strenuous outdoor activity.',
      ],
      dataValidation,
      generatedAt,
      dataObservedAt: aq?.observedAt ?? null,
      scaleUsed: scale,
      scaleName:
        scale === 'european_aqi'
          ? 'European EEA AQI (0–100+ scale)'
          : 'US EPA AQI (0–500 scale)',
      aqiValue: activeVal,
      aqiCategory: 'Unavailable',
      sections: [],
    };
  }

  const classification = classifyDecisionScenario(aq, scale);
  const { scenario } = classification;

  // Use weather ONLY when weather passed consistency checks
  const safeWeather =
    dataValidation.weatherStatus === 'valid' ? input.weather : null;
  const windSpeed = safeWeather?.windSpeedKmh ?? null;
  const humidity = safeWeather?.relativeHumidityPct ?? null;
  const tempC = safeWeather?.temperatureC ?? null;
  const stagnantAir = windSpeed !== null && windSpeed < 7;
  const highHumidityOrFog =
    (humidity !== null && humidity >= 80) ||
    safeWeather?.weatherCode === 45 ||
    safeWeather?.weatherCode === 48;

  // Household & preference flags
  const hasChildren = Boolean(profile?.hasChildren);
  const hasOlderAdults = Boolean(profile?.hasOlderAdults);
  const hasSensitiveMembers = hasChildren || hasOlderAdults;
  const householdSize = profile?.householdSize ?? 1;
  const commuteMethod = profile?.commuteMethod ?? 'private_vehicle';
  const commuteDist = profile?.commuteDistanceKm ?? 8;
  const workArrangement = profile?.workArrangement ?? 'on_site';
  const outdoorPrefs = profile?.outdoorPreferences ?? [];
  const indoorFacilities = profile?.indoorFacilities ?? [];

  const hasPurifier = indoorFacilities.includes('hepa_purifier');
  const hasKitchenExhaust = indoorFacilities.includes('kitchen_exhaust');
  const hasAcRecirc = indoorFacilities.includes('ac_recirculation');
  const hasCrossVent = indoorFacilities.includes('cross_ventilation');
  const prefersVigorous =
    outdoorPrefs.includes('jogging') || outdoorPrefs.includes('cycling');
  const prefersKidsPlay = hasChildren || outdoorPrefs.includes('kids_outdoor_play');

  // Identify lowest-pollution hourly window from forecast if present
  const validHours = aq.hourly.filter(
    (h) =>
      h.pm25 !== null ||
      (scale === 'european_aqi' ? h.europeanAqi !== null : h.usAqi !== null)
  );
  const cleanestHour =
    validHours.length > 0
      ? [...validHours].sort((a, b) => {
          const aScore =
            a.pm25 ?? (scale === 'european_aqi' ? a.europeanAqi : a.usAqi) ?? 9999;
          const bScore =
            b.pm25 ?? (scale === 'european_aqi' ? b.europeanAqi : b.usAqi) ?? 9999;
          return aScore - bScore;
        })[0]
      : null;

  const activeValue =
    scale === 'european_aqi' ? aq.europeanAqi.value : aq.usAqi.value;
  const basisNote = `${classification.decisionBasis}${
    safeWeather && tempC !== null
      ? ` · Weather: ${safeWeather.weatherCondition}, ${tempC}°C${
          windSpeed !== null ? `, wind ${windSpeed} km/h` : ''
        }`
      : ''
  }`;

  const morning: Recommendation[] = [];
  const travel: Recommendation[] = [];
  const outdoor: Recommendation[] = [];
  const indoor: Recommendation[] = [];
  const evening: Recommendation[] = [];

  // =========================================================================
  // SCENARIO 1: GOOD AIR QUALITY
  // =========================================================================
  if (scenario === 'SCENARIO_1_GOOD') {
    morning.push(
      makeRec({
        title: 'Refresh indoor air with brief morning cross-ventilation',
        action: hasCrossVent
          ? 'Open opposite-facing windows for 15–20 minutes this morning to flush overnight indoor CO₂ and humidity.'
          : 'Open a window away from street traffic for 10–15 minutes to circulate fresh outdoor air indoors.',
        why_it_matters: `Current measurements are in the good range (${basisNote}), making this a low-risk window to dilute accumulated indoor CO₂.`,
        priority: 'low',
        category: 'indoor',
        household_benefit: `Improves daytime alertness and indoor air freshness for your household of ${householdSize}.`,
        sustainability_contribution:
          'Uses zero-energy natural airflow instead of continuous mechanical air conditioning or high-speed purifier operation.',
        benefit_measurement_type: 'estimated',
        measurement_basis:
          'Directly measured outdoor trigger (Open-Meteo live AQI); indoor CO₂ reduction is estimated from building ventilation studies.',
      })
    );

    travel.push(
      makeRec({
        title: 'Choose sustainable transportation for today’s travel',
        action:
          commuteMethod === 'remote'
            ? 'For local errands today, choose walking, cycling, or public transportation instead of short car trips.'
            : commuteMethod === 'private_vehicle'
            ? commuteDist <= 6
              ? `Replace your ${commuteDist} km solo drive with cycling, walking, or public transportation today.`
              : `Replace your ${commuteDist} km solo drive with public transportation or carpooling today.`
            : `Continue your low-emission ${commuteMethod.replace('_', ' ')} routine along quieter, tree-lined side streets when possible.`,
        why_it_matters: `Outdoor air quality is currently good (${classification.scaleName}: ${activeValue ?? 'N/A'}), so low-emission commuting avoids respiratory risk while cutting tailpipe pollution.`,
        priority: 'medium',
        category: 'sustainability',
        household_benefit:
          'Saves fuel/parking costs and adds healthy daily movement when walking or cycling.',
        sustainability_contribution:
          'Directly lowers personal per-trip tailpipe CO₂e and urban NO₂/particulate emissions compared with solo driving.',
        benefit_measurement_type: 'estimated',
        measurement_basis:
          'Estimated using standard passenger-km emission factors; individual trip choices do not claim a directly measured change in city-wide AQI.',
      })
    );

    outdoor.push(
      makeRec({
        title: 'Proceed with normal outdoor exercise and recreation',
        action:
          outdoorPrefs.length > 0
            ? `Enjoy planned ${outdoorPrefs
                .map((p) => p.replace(/_/g, ' '))
                .join(', ')} in parks or low-traffic streets while avoiding idling intersections.`
            : 'Normal outdoor walking, jogging, and family park time are appropriate today away from congested roadways.',
        why_it_matters: `Measured concentrations (${basisNote}) are within official good guidelines.`,
        priority: 'low',
        category: 'health',
        household_benefit: hasChildren
          ? 'Supports cardiovascular fitness and children’s active play during favorable outdoor air conditions.'
          : 'Supports cardiovascular fitness and outdoor recreation during favorable air conditions.',
        sustainability_contribution:
          'Replaces energy-intensive indoor gym equipment or car-dependent leisure trips with low-impact outdoor recreation.',
        benefit_measurement_type: 'estimated',
      })
    );

    indoor.push(
      makeRec({
        title: 'Maintain preventive indoor clean-air habits',
        action: hasKitchenExhaust
          ? 'Use your kitchen exhaust hood during cooking, damp-dust surfaces weekly, and inspect HEPA/HVAC filters ahead of higher-pollution days.'
          : 'Cover pans while cooking, avoid burning incense or indoor smoke sources, and damp-mop floors to prevent indoor dust buildup.',
        why_it_matters:
          'Even on clean outdoor days, cooking fumes and indoor combustion can cause brief localized PM2.5 and NO₂ spikes.',
        priority: 'low',
        category: 'indoor',
        household_benefit:
          'Keeps indoor particulate baseline low and extends air-filter service life.',
        sustainability_contribution:
          'Preventive source control reduces reliance on energy-intensive high-speed filtration and slows disposable filter waste.',
        benefit_measurement_type: 'estimated',
      })
    );

    evening.push(
      makeRec({
        title: 'Preview tomorrow’s morning air-quality trend before sleep',
        action:
          'Check the 24-hour forecast tonight so you can plan tomorrow’s commute mode and morning ventilation window.',
        why_it_matters:
          'Overnight surface cooling can shift good daytime air into moderate morning buildup, especially in urban basins.',
        priority: 'low',
        category: 'sustainability',
        household_benefit:
          'Prevents last-minute routine disruptions for work commutes and school mornings.',
        sustainability_contribution:
          'Advance planning makes it easier to consistently choose transit, carpooling, or remote work.',
        benefit_measurement_type: 'estimated',
      })
    );
  }

  // =========================================================================
  // SCENARIO 2: MODERATE POLLUTION
  // =========================================================================
  else if (scenario === 'SCENARIO_2_MODERATE') {
    morning.push(
      makeRec({
        title: 'Monitor hourly air-quality changes before extended outdoor plans',
        action: cleanestHour
          ? `Track hourly readings through the day; current forecast shows the lowest pollution window around ${cleanestHour.hourLabel}.`
          : 'Check updated air-quality readings every 2–3 hours, especially before afternoon traffic peaks.',
        why_it_matters: `Pollution is currently moderate (${basisNote})${
          stagnantAir ? ' and light winds can allow concentrations to climb during rush hour' : ''
        }.`,
        priority: hasSensitiveMembers ? 'high' : 'medium',
        category: 'health',
        household_benefit:
          'Helps your household time outdoor errands and ventilation during cleaner atmospheric windows.',
        sustainability_contribution:
          'Encourages bundling errands into cleaner off-peak periods rather than congested stop-and-go driving.',
        benefit_measurement_type: 'estimated',
      })
    );

    travel.push(
      makeRec({
        title: 'Reduce unnecessary vehicle emissions during daily travel',
        action:
          workArrangement === 'hybrid' || workArrangement === 'remote'
            ? 'Consider shifting optional on-site errands to remote sessions, or use public transit/carpooling instead of solo driving.'
            : commuteMethod === 'private_vehicle'
            ? 'Switch to public transportation or carpooling, combine errands into a single trip, and avoid engine idling.'
            : 'Choose quieter side streets away from heavy arterial exhaust and avoid peak congestion windows.',
        why_it_matters: `Under moderate urban pollution (${classification.decisionBasis}), reducing optional combustion trips avoids adding street-level NO₂ and PM2.5.`,
        priority: 'medium',
        category: 'sustainability',
        household_benefit:
          'Cuts direct exposure to dense roadway exhaust plumes and lowers commuting costs.',
        sustainability_contribution:
          'Lowers household transport CO₂e and local tailpipe pollutants when multiplied across commuting households.',
        benefit_measurement_type: 'estimated',
        measurement_basis:
          'Estimated from trip emission factors; individual actions reduce personal emissions and do not claim a directly measured city AQI drop.',
      })
    );

    outdoor.push(
      makeRec({
        title: hasSensitiveMembers
          ? `Adjust outdoor exertion for ${
              hasChildren && hasOlderAdults
                ? 'children and older adults'
                : hasChildren
                ? 'children'
                : 'older adults'
            }`
          : 'Keep outdoor activity moderate and avoid heavy traffic roads',
        action: hasSensitiveMembers
          ? `Shorten prolonged vigorous outdoor play or exercise for ${
              hasChildren && hasOlderAdults
                ? 'children and older adults'
                : hasChildren
                ? 'children'
                : 'older adults'
            }, and take indoor breaks if anyone notices throat or eye irritation.`
          : prefersVigorous
          ? 'Complete jogging or cycling in parks away from major roads and slightly dial back peak intensity if air feels hazy.'
          : 'General outdoor activities remain reasonable, with extra caution if anyone in the household has asthma or respiratory sensitivity.',
        why_it_matters: `Moderate pollution (${basisNote}) is acceptable for most healthy adults but can irritate unusually sensitive individuals during prolonged exertion.`,
        priority: hasSensitiveMembers ? 'high' : 'medium',
        category: 'health',
        household_benefit:
          'Balances physical activity with sensible respiratory protection tailored to household sensitivity.',
        sustainability_contribution:
          'Supports active local park use without requiring car trips to indoor fitness facilities.',
        benefit_measurement_type: 'estimated',
      })
    );

    indoor.push(
      makeRec({
        title: hasPurifier
          ? 'Run HEPA purifier on low-to-medium and vent kitchen cooking'
          : 'Control indoor cooking emissions and limit street-facing window opening',
        action: hasPurifier
          ? 'Keep your HEPA air purifier on low/auto in main living areas, turn on the kitchen exhaust hood while cooking, and keep street-facing windows closed during rush hour.'
          : `${
              hasKitchenExhaust
                ? 'Run your vented kitchen exhaust hood during and 15 minutes after cooking'
                : 'Cook with lids on and avoid high-smoke frying'
            }, keep street-facing windows closed during peak traffic, and avoid incense or indoor smoke.`,
        why_it_matters:
          'Combining moderate outdoor particulates with indoor cooking NO₂/PM2.5 can push indoor air into unhealthy ranges.',
        priority: 'medium',
        category: 'indoor',
        household_benefit:
          'Prevents indoor particulate spikes during meal preparation and evening family hours.',
        sustainability_contribution:
          'Running HEPA on low/auto instead of max speed saves electricity while targeting peak indoor sources efficiently.',
        benefit_measurement_type: 'estimated',
      })
    );

    evening.push(
      makeRec({
        title: 'Close windows before evening cooling and traffic buildup',
        action:
          'Close exterior windows ahead of dusk traffic peaks and prepare bedrooms with damp-dusted surfaces for overnight sleep.',
        why_it_matters:
          'Evening temperature drops frequently weaken vertical mixing and elevate ground-level particulate concentrations.',
        priority: 'medium',
        category: 'indoor',
        household_benefit:
          'Maintains cleaner bedroom air through 7–9 hours of overnight breathing.',
        sustainability_contribution:
          'Reduces overnight indoor infiltration so purifiers and HVAC systems consume less power.',
        benefit_measurement_type: 'estimated',
      })
    );
  }

  // =========================================================================
  // SCENARIO 3: POOR AIR QUALITY
  // =========================================================================
  else if (scenario === 'SCENARIO_3_POOR') {
    morning.push(
      makeRec({
        title: 'Keep windows closed and shorten morning outdoor exposure',
        action: cleanestHour
          ? `Keep windows shut this morning and limit non-essential outdoor errands; check if conditions improve near ${cleanestHour.hourLabel}.`
          : 'Keep exterior windows closed during morning peak buildup and minimize time spent standing near busy streets.',
        why_it_matters: `Live readings indicate poor air quality (${basisNote})${
          highHumidityOrFog ? ' compounded by humid/foggy air that slows dispersion' : ''
        }.`,
        priority: 'high',
        category: 'health',
        household_benefit:
          'Significantly curbs morning fine-particulate infiltration into living spaces and airways.',
        sustainability_contribution:
          'Sealing gaps reduces heating/cooling air leakage alongside particulate infiltration.',
        benefit_measurement_type: 'estimated',
      })
    );

    travel.push(
      makeRec({
        title: 'Avoid walking or cycling commutes; use enclosed low-emission transit',
        action:
          workArrangement === 'hybrid' || workArrangement === 'remote'
            ? 'Work remotely today if feasible; otherwise use enclosed public transit or carpool with cabin air recirculation on.'
            : commuteMethod === 'walking' || commuteMethod === 'cycling'
            ? 'Do not walk or cycle along urban streets under current poor air quality. Switch to enclosed public transit or carpool.'
            : 'Prefer enclosed rail/bus transit or carpool with closed windows and HVAC recirculation enabled; avoid congested idling.',
        why_it_matters: `Poor outdoor air quality (${classification.decisionBasis}) makes elevated-breathing-rate active commuting unsafe along urban roadways.`,
        priority: 'high',
        category: 'travel',
        household_benefit:
          'Lowers inhaled PM2.5 and roadway NO₂ dose during daily travel.',
        sustainability_contribution:
          'Choosing remote work, enclosed public transit, or carpooling reduces trip CO₂e without exposing riders to heavy street smog.',
        benefit_measurement_type: 'estimated',
      })
    );

    const sensitiveLabel =
      hasChildren && hasOlderAdults
        ? 'children’s play and older adults’ walks'
        : hasChildren
        ? 'children’s outdoor play'
        : 'older adults’ outdoor walks';

    outdoor.push(
      makeRec({
        title: 'Move strenuous workouts indoors and protect sensitive family members',
        action: hasSensitiveMembers
          ? `Move ${sensitiveLabel} indoors today, and swap ${
              prefersVigorous ? 'outdoor jogging/cycling' : 'prolonged outdoor exercise'
            } for indoor stretching, strength, or low-dust gym workouts.`
          : 'Replace prolonged or intense outdoor workouts with indoor alternatives; keep any essential outdoor trips brief and low-effort.',
        why_it_matters: `Official guidance warns that ${classification.scaleName} at ${activeValue ?? 'elevated levels'} increases respiratory strain during extended outdoor exertion.`,
        priority: 'high',
        category: 'health',
        household_benefit: hasSensitiveMembers
          ? `Protects ${
              hasChildren && hasOlderAdults
                ? 'children’s developing lungs and older adults’ respiratory and cardiovascular health'
                : hasChildren
                ? 'children’s developing airways'
                : 'older adults’ respiratory and cardiovascular health'
            } during elevated pollution.`
          : 'Reduces airway irritation, coughing, and exercise-induced particulate uptake.',
        sustainability_contribution:
          'Bodyweight or home indoor routines avoid car trips to distant venues while protecting health.',
        benefit_measurement_type: 'estimated',
      })
    );

    indoor.push(
      makeRec({
        title: hasPurifier
          ? 'Run True HEPA purifier continuously and eliminate indoor smoke'
          : 'Establish a clean-air room and strictly control indoor combustion',
        action: hasPurifier
          ? `Operate your HEPA purifier continuously on medium-to-high in occupied rooms, keep doors closed, ${
              hasKitchenExhaust
                ? 'run your vented kitchen hood before and 15 minutes after cooking'
                : 'minimize high-smoke cooking'
            }, and avoid candles or incense.`
          : `Keep windows sealed, ${
              hasAcRecirc ? 'switch AC/HVAC to closed recirculation mode, ' : ''
            }damp-wipe floors/surfaces instead of dry sweeping, and eliminate all indoor smoke sources. Consider a True HEPA (H13) unit sized to room CADR.`,
        why_it_matters:
          'Outdoor PM2.5 penetrates indoors over time and combines with cooking aerosols unless actively filtered and source-controlled.',
        priority: 'high',
        category: 'indoor',
        household_benefit:
          'Creates a lower-PM2.5 indoor refuge where your family spends the majority of the day.',
        sustainability_contribution:
          'Focusing filtration on one or two closed, occupied rooms lowers energy consumption compared with running units across open spaces.',
        benefit_measurement_type: 'estimated',
      })
    );

    evening.push(
      makeRec({
        title: 'Pre-clean bedroom air before sleep',
        action: hasPurifier
          ? 'Close bedroom doors and windows before sunset, run your HEPA purifier on high for 30 minutes before bedtime, then switch to sleep mode overnight.'
          : 'Keep bedroom windows tightly closed after dusk, change out of outdoor clothing upon returning home, and avoid evening indoor aerosols.',
        why_it_matters:
          'Nighttime atmospheric inversions frequently concentrate urban PM2.5 near ground level.',
        priority: 'high',
        category: 'indoor',
        household_benefit:
          'Supports cleaner overnight respiratory recovery for the whole household.',
        sustainability_contribution:
          'Timed pre-bedtime scrubbing followed by low-wattage sleep mode minimizes overnight electricity demand.',
        benefit_measurement_type: 'estimated',
      })
    );
  }

  // =========================================================================
  // SCENARIO 4: VERY POOR OR SEVERE POLLUTION
  // =========================================================================
  else {
    morning.push(
      makeRec({
        title: 'Prioritize exposure reduction: stay indoors with windows sealed',
        action:
          'Keep all exterior windows and doors tightly closed this morning. Postpone non-essential outdoor errands until verified readings drop.',
        why_it_matters: `Live measurements show very poor or severe air pollution (${basisNote}), where even brief unprotected outdoor exposure carries elevated health risk.`,
        priority: 'high',
        category: 'health',
        household_benefit:
          'Minimizes acute respiratory and cardiovascular particulate exposure across every member of your household.',
        sustainability_contribution:
          'Deferring non-essential errands avoids both personal exposure and extra combustion emissions during an acute smog episode.',
        benefit_measurement_type: 'estimated',
      })
    );

    travel.push(
      makeRec({
        title: 'Eliminate avoidable trips; do not walk or cycle outdoors',
        action:
          workArrangement === 'hybrid' || workArrangement === 'remote'
            ? 'Work remotely today and shift meetings online. If an urgent trip is unavoidable, use enclosed transit or carpool with closed recirculation and a well-fitted N95/FFP2 respirator outdoors.'
            : 'Suspend walking and cycling commutes completely. Consolidate only essential travel into enclosed transit or carpool with cabin recirculation enabled, and wear a well-fitted N95/FFP2 respirator when outdoors.',
        why_it_matters: `Severe pollution (${classification.decisionBasis}) creates high particulate doses along urban roads and waiting areas.`,
        priority: 'high',
        category: 'travel',
        household_benefit:
          'Dramatically lowers inhaled PM2.5 and NO₂ compared with open-air or unrecycled-air commuting.',
        sustainability_contribution:
          'Switching to remote work or shared enclosed transit avoids adding solo vehicle emissions during a severe pollution episode.',
        benefit_measurement_type: 'estimated',
      })
    );

    const severeGroupLabel =
      hasChildren && hasOlderAdults
        ? 'children and older adults'
        : hasChildren
        ? 'children'
        : hasOlderAdults
        ? 'older adults'
        : '';

    outdoor.push(
      makeRec({
        title: 'Postpone all outdoor exercise and keep sensitive members indoors',
        action: hasSensitiveMembers || prefersKidsPlay
          ? `Cancel all outdoor workouts, jogging, and cycling${
              prefersKidsPlay ? ', as well as outdoor children’s play' : ''
            }. Keep ${
              severeGroupLabel || 'sensitive household members'
            } indoors in filtered spaces, and seek prompt medical advice from a qualified healthcare professional if anyone experiences wheezing, shortness of breath, or chest discomfort.`
          : 'Postpone all outdoor jogging, cycling, and recreational sports until air quality improves. Substitute gentle indoor mobility or strength sessions, and consult a healthcare professional for any respiratory symptoms.',
        why_it_matters: `Under ${classification.scaleCategory} conditions (${classification.scaleName}), elevated breathing rates during outdoor exercise pull high concentrations of fine particulates deep into the lungs.`,
        priority: 'high',
        category: 'health',
        household_benefit: severeGroupLabel
          ? `Directly prevents severe acute particulate dosing, especially for ${severeGroupLabel} and anyone with asthma or heart/lung sensitivity.`
          : 'Directly prevents severe acute particulate dosing, especially for anyone with asthma or heart/lung sensitivity.',
        sustainability_contribution:
          'Home-based indoor activity avoids vehicle trips to off-site venues during air-quality advisories.',
        benefit_measurement_type: 'estimated',
      })
    );

    indoor.push(
      makeRec({
        title: hasPurifier
          ? 'Run HEPA filtration on high and maintain a sealed clean room'
          : 'Create a sealed clean room and strictly avoid all indoor pollution sources',
        action: hasPurifier
          ? `Run your True HEPA purifier continuously on medium-high in your primary occupied room with doors shut. ${
              hasAcRecirc ? 'Keep AC/HVAC on closed recirculation mode. ' : ''
            }${
              hasKitchenExhaust
                ? 'Always run your vented kitchen exhaust hood when cooking'
                : 'Prepare low-smoke meals (steaming/boiling) instead of frying'
            } and prohibit candles, incense, or tobacco smoke.`
          : `Seal drafty window/door gaps, ${
              hasAcRecirc ? 'enable closed AC recirculation, ' : ''
            }avoid frying, candles, incense, or dry sweeping, and prioritize acquiring a mechanical True HEPA (H13) purifier matched to your bedroom size.`,
        why_it_matters:
          'During severe outdoor episodes, unmitigated indoor air quickly accumulates infiltrating PM2.5 alongside indoor cooking byproducts.',
        priority: 'high',
        category: 'indoor',
        household_benefit:
          'Maintains the cleanest achievable breathing refuge inside your home during severe pollution.',
        sustainability_contribution:
          'Concentrating filtration inside a sealed primary room maximizes clean-air protection per watt-hour consumed.',
        benefit_measurement_type: 'estimated',
      })
    );

    evening.push(
      makeRec({
        title: 'Protect overnight sleep air and check morning advisories',
        action: hasSensitiveMembers
          ? `Run bedroom HEPA filtration continuously overnight (if available), keep ${severeGroupLabel}’s bedrooms sealed, keep prescribed reliever medications accessible per your clinician’s plan, and re-check live AQI before morning routines.`
          : 'Keep bedroom windows tightly closed overnight, shower or change outdoor clothes before bed to shed trapped particulates, and verify live AQI before stepping out tomorrow.',
        why_it_matters:
          'Severe smog events frequently persist or intensify overnight as surface temperatures drop and winds calm.',
        priority: 'high',
        category: 'health',
        household_benefit:
          'Protects overnight recovery and reduces next-morning airway irritation.',
        sustainability_contribution:
          'Checking verified morning readings before planning transit supports coordinated remote or shared travel.',
        benefit_measurement_type: 'estimated',
      })
    );
  }

  const sections: RecommendationSection[] = [
    { period: 'morning', label: 'Morning', recommendations: morning },
    { period: 'travel', label: 'Travel & Commute', recommendations: travel },
    { period: 'outdoor', label: 'Outdoor Activities', recommendations: outdoor },
    { period: 'indoor', label: 'Indoor Environment', recommendations: indoor },
    { period: 'evening', label: 'Evening & Sleep', recommendations: evening },
  ];

  return {
    reliable: true,
    scenario: classification.scenario,
    scenarioTitle: classification.scenarioTitle,
    scenarioSummary: classification.scenarioSummary,
    decisionBasis: classification.decisionBasis,
    safetyRulesLocked: classification.safetyRulesLocked,
    dataValidation,
    generatedAt,
    dataObservedAt: aq.observedAt,
    scaleUsed: scale,
    scaleName: classification.scaleName,
    aqiValue: activeValue,
    aqiCategory: classification.scaleCategory,
    sections,
  };
}
