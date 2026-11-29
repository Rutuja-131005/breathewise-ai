import type {
  AirQualityResponse,
  AqiScale,
  FilterMaintenanceState,
  HourlyAirQualityPoint,
  UserProfile,
} from '../types/breathewise';
import {
  isOutdoorPollutionElevated,
  isOutdoorPollutionSevere,
} from './aqiThresholds';
import { formatHourForTimezone } from './formatting';

export interface VentilationVerdict {
  severity: 'unknown' | 'good' | 'caution' | 'severe';
  title: string;
  detail: string;
}

export interface FilterLifecycleStatus {
  daysElapsed: number;
  effectiveElapsedDays: number;
  remainingDays: number;
  percentUsed: number;
  needsReplacementSoon: boolean;
}

export function getCleanestForecastHour(
  hourly: HourlyAirQualityPoint[],
  scale: AqiScale = 'us_aqi',
  timezone?: string
): { point: HourlyAirQualityPoint; formattedLabel: string } | null {
  const valid = hourly.filter(
    (h) =>
      h.pm25 !== null ||
      (scale === 'european_aqi' ? h.europeanAqi !== null : h.usAqi !== null)
  );
  if (valid.length === 0) return null;

  const best = [...valid].sort((a, b) => {
    const aScore =
      a.pm25 ?? (scale === 'european_aqi' ? a.europeanAqi : a.usAqi) ?? 9999;
    const bScore =
      b.pm25 ?? (scale === 'european_aqi' ? b.europeanAqi : b.usAqi) ?? 9999;
    return aScore - bScore;
  })[0];

  return {
    point: best,
    formattedLabel: formatHourForTimezone(best.time, timezone) || best.hourLabel,
  };
}

export function evaluateVentilationStatus(
  airQuality: AirQualityResponse | null,
  profile: UserProfile | null,
  timezone?: string
): VentilationVerdict {
  if (!airQuality) {
    return {
      severity: 'unknown',
      title: 'Ventilation Status: Waiting for live outdoor readings',
      detail:
        'Refresh live outdoor air quality before opening windows for extended ventilation.',
    };
  }

  const usAqi = airQuality.usAqi.value;
  const pm25 = airQuality.pollutants.pm25.value;
  const facilities = profile?.indoorFacilities ?? [];
  const hasCrossVent = facilities.includes('cross_ventilation');
  const hasSealedWindows = facilities.includes('sealed_windows');

  const outdoorHigh = isOutdoorPollutionElevated(usAqi, pm25);
  const outdoorSevere = isOutdoorPollutionSevere(usAqi, pm25);
  const cleanest = getCleanestForecastHour(airQuality.hourly, 'us_aqi', timezone);
  const cleanestText = cleanest
    ? ` Lowest forecast window in next 24h: ${cleanest.formattedLabel}${
        cleanest.point.pm25 !== null ? ` (est. PM2.5 ${cleanest.point.pm25} µg/m³)` : ''
      }.`
    : '';

  if (outdoorSevere) {
    return {
      severity: 'severe',
      title: 'Keep Windows Closed — High Outdoor Pollution',
      detail: `${
        hasSealedWindows
          ? 'Keep your weather-sealed windows shut and doors closed.'
          : 'Keep exterior windows shut and seal visible gaps.'
      } Avoid cross-ventilation while outdoor PM2.5 is high.${cleanestText}`,
    };
  }

  if (outdoorHigh) {
    return {
      severity: 'caution',
      title: 'Limit Window Opening — Elevated Outdoor Particulates',
      detail: `Avoid extended cross-ventilation while outdoor PM2.5 is elevated.${cleanestText}`,
    };
  }

  return {
    severity: 'good',
    title: 'Natural Ventilation Window Suitable',
    detail: hasCrossVent
      ? 'Open opposite-facing windows for 15–20 minutes to dilute indoor CO₂ and cooking byproducts.'
      : 'Briefly open windows away from street traffic to refresh stale indoor air.',
  };
}

export function calculateFilterLifecycle(
  filterState: FilterMaintenanceState,
  nowMs = Date.now()
): FilterLifecycleStatus {
  const installedMs = Date.parse(filterState.installedDate);
  const daysElapsed = Number.isFinite(installedMs)
    ? Math.max(0, Math.floor((nowMs - installedMs) / (24 * 60 * 60 * 1000)))
    : 0;
  const usageFactor = Math.max(0.5, filterState.dailyHours / 12);
  const effectiveElapsedDays = Math.round(daysElapsed * usageFactor);
  const remainingDays = Math.max(0, filterState.lifespanDays - effectiveElapsedDays);
  const percentUsed = Math.min(
    100,
    Math.round((effectiveElapsedDays / Math.max(1, filterState.lifespanDays)) * 100)
  );

  return {
    daysElapsed,
    effectiveElapsedDays,
    remainingDays,
    percentUsed,
    needsReplacementSoon: remainingDays <= 30,
  };
}
