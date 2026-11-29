import type { AqiScale, AqiScaleInterpretation, EmissionFactors } from '../types/breathewise';

/**
 * Shared health & air-quality thresholds used consistently across
 * deterministic rules, commute guardrails, and indoor ventilation advice.
 */
export const US_AQI_THRESHOLDS = {
  GOOD_MAX: 50,
  MODERATE_MAX: 100,
  SENSITIVE_MAX: 150,
  UNHEALTHY_MAX: 200,
  VERY_UNHEALTHY_MAX: 300,
  OUTDOOR_ACTIVE_GUARDRAIL: 101,
} as const;

export const EU_AQI_THRESHOLDS = {
  GOOD_MAX: 20,
  FAIR_MAX: 40,
  MODERATE_MAX: 60,
  POOR_MAX: 80,
  VERY_POOR_MAX: 100,
} as const;

export function interpretUsAqi(
  value: number | null,
  countryCode?: string
): AqiScaleInterpretation {
  const isIndia = (countryCode || '').toUpperCase() === 'IN';
  const regionalNotice = isIndia
    ? 'Displayed using Open-Meteo US AQI (0–500 scale), not India’s official CPCB National AQI. Architecture supports adding a verified CPCB adapter.'
    : undefined;

  if (value === null) {
    return {
      scale: 'us_aqi',
      scaleName: 'US EPA AQI (via Open-Meteo)',
      provider: 'Open-Meteo Air Quality API',
      value: null,
      category: 'Unavailable',
      severity: 'unavailable',
      maxScaleLabel: '0–500',
      isOfficialIndiaCpcb: false,
      regionalNotice,
    };
  }

  let category = 'Good';
  let severity: AqiScaleInterpretation['severity'] = 'good';

  if (value <= US_AQI_THRESHOLDS.GOOD_MAX) {
    category = 'Good';
    severity = 'good';
  } else if (value <= US_AQI_THRESHOLDS.MODERATE_MAX) {
    category = 'Moderate';
    severity = 'moderate';
  } else if (value <= US_AQI_THRESHOLDS.SENSITIVE_MAX) {
    category = 'Unhealthy for Sensitive Groups';
    severity = 'sensitive';
  } else if (value <= US_AQI_THRESHOLDS.UNHEALTHY_MAX) {
    category = 'Unhealthy';
    severity = 'unhealthy';
  } else if (value <= US_AQI_THRESHOLDS.VERY_UNHEALTHY_MAX) {
    category = 'Very Unhealthy';
    severity = 'very_unhealthy';
  } else {
    category = 'Hazardous';
    severity = 'hazardous';
  }

  return {
    scale: 'us_aqi',
    scaleName: 'US EPA AQI (via Open-Meteo)',
    provider: 'Open-Meteo Air Quality API',
    value: Math.round(value),
    category,
    severity,
    maxScaleLabel: '0–500',
    isOfficialIndiaCpcb: false,
    regionalNotice,
  };
}

export function interpretEuropeanAqi(
  value: number | null,
  countryCode?: string
): AqiScaleInterpretation {
  const isIndia = (countryCode || '').toUpperCase() === 'IN';
  const regionalNotice = isIndia
    ? 'Displayed using Open-Meteo European AQI (0–100+ EEA scale), not India’s official CPCB National AQI.'
    : undefined;

  if (value === null) {
    return {
      scale: 'european_aqi',
      scaleName: 'European AQI (via Open-Meteo)',
      provider: 'Open-Meteo Air Quality API',
      value: null,
      category: 'Unavailable',
      severity: 'unavailable',
      maxScaleLabel: '0–100+',
      isOfficialIndiaCpcb: false,
      regionalNotice,
    };
  }

  let category = 'Good';
  let severity: AqiScaleInterpretation['severity'] = 'good';

  if (value <= EU_AQI_THRESHOLDS.GOOD_MAX) {
    category = 'Good';
    severity = 'good';
  } else if (value <= EU_AQI_THRESHOLDS.FAIR_MAX) {
    category = 'Fair';
    severity = 'moderate';
  } else if (value <= EU_AQI_THRESHOLDS.MODERATE_MAX) {
    category = 'Moderate';
    severity = 'sensitive';
  } else if (value <= EU_AQI_THRESHOLDS.POOR_MAX) {
    category = 'Poor';
    severity = 'unhealthy';
  } else if (value <= EU_AQI_THRESHOLDS.VERY_POOR_MAX) {
    category = 'Very Poor';
    severity = 'very_unhealthy';
  } else {
    category = 'Extremely Poor';
    severity = 'hazardous';
  }

  return {
    scale: 'european_aqi',
    scaleName: 'European AQI (via Open-Meteo)',
    provider: 'Open-Meteo Air Quality API',
    value: Math.round(value),
    category,
    severity,
    maxScaleLabel: '0–100+',
    isOfficialIndiaCpcb: false,
    regionalNotice,
  };
}

export const POLLUTANT_THRESHOLDS_UG_M3 = {
  PM25_MODERATE: 12.1,
  PM25_POOR: 35.5,
  PM25_SEVERE: 55.5,
  PM10_MODERATE: 55,
  PM10_POOR: 155,
  PM10_SEVERE: 255,
  NO2_POOR: 100,
  NO2_SEVERE: 200,
  O3_POOR: 180,
  O3_SEVERE: 240,
} as const;

/**
 * Default tailpipe/lifecycle per-passenger-km CO2e factors (g CO2e / km).
 * Based on DEFRA / UK DESNZ & IEA global passenger transport averages.
 */
export const DEFAULT_EMISSION_FACTORS: EmissionFactors = {
  private_vehicle: 171,
  carpool: 68,
  public_transit: 41,
  cycling: 0,
  walking: 0,
};

export function isOutdoorPollutionElevated(
  usAqi: number | null | undefined,
  pm25: number | null | undefined
): boolean {
  return (
    (typeof usAqi === 'number' &&
      Number.isFinite(usAqi) &&
      usAqi >= US_AQI_THRESHOLDS.OUTDOOR_ACTIVE_GUARDRAIL) ||
    (typeof pm25 === 'number' &&
      Number.isFinite(pm25) &&
      pm25 >= POLLUTANT_THRESHOLDS_UG_M3.PM25_POOR)
  );
}

export function isOutdoorPollutionSevere(
  usAqi: number | null | undefined,
  pm25: number | null | undefined
): boolean {
  return (
    (typeof usAqi === 'number' &&
      Number.isFinite(usAqi) &&
      usAqi > US_AQI_THRESHOLDS.SENSITIVE_MAX) ||
    (typeof pm25 === 'number' &&
      Number.isFinite(pm25) &&
      pm25 >= POLLUTANT_THRESHOLDS_UG_M3.PM25_SEVERE)
  );
}

export function getSensitiveReferenceThreshold(
  metricMode: 'aqi' | 'pm25',
  scale: AqiScale
): { value: number; label: string } {
  if (metricMode === 'pm25') {
    return {
      value: POLLUTANT_THRESHOLDS_UG_M3.PM25_POOR,
      label: `${POLLUTANT_THRESHOLDS_UG_M3.PM25_POOR} µg/m³ Sensitive`,
    };
  }
  if (scale === 'european_aqi') {
    return {
      value: EU_AQI_THRESHOLDS.MODERATE_MAX,
      label: `${EU_AQI_THRESHOLDS.MODERATE_MAX} EU AQI Poor`,
    };
  }
  return {
    value: US_AQI_THRESHOLDS.MODERATE_MAX,
    label: `${US_AQI_THRESHOLDS.MODERATE_MAX} US AQI Sensitive`,
  };
}
