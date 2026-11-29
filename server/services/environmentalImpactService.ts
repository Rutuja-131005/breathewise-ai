import type {
  CommuteCalculationRequest,
  CommuteCalculationResult,
  CommuteMethod,
  CommuteModeComparison,
  EmissionFactors,
} from '../../src/types/breathewise.js';

/**
 * Default tailpipe/lifecycle per-passenger-km CO2e factors (g CO2e / km).
 * Based on DEFRA / UK DESNZ & IEA global passenger transport averages.
 * Users can override these factors transparently in the UI.
 */
export const DEFAULT_EMISSION_FACTORS: EmissionFactors = {
  private_vehicle: 171, // Average petrol/mixed passenger car (single occupancy)
  carpool: 68, // Shared passenger car (~2.5 occupants average)
  public_transit: 41, // Blended urban bus & electric metro/rail
  cycling: 0, // Zero tailpipe operational emissions
  walking: 0, // Zero tailpipe operational emissions
};

const MODE_LABELS: Record<Exclude<CommuteMethod, 'remote'>, string> = {
  private_vehicle: 'Private Vehicle (Solo)',
  carpool: 'Carpooling (2–3 Riders)',
  public_transit: 'Public Transportation',
  cycling: 'Cycling',
  walking: 'Walking',
};

function sanitizeFactor(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 1000) return fallback;
  return Number(num.toFixed(1));
}

export function calculateSustainableCommute(
  input: CommuteCalculationRequest
): CommuteCalculationResult {
  const distanceKm = Number(input.distanceKm.toFixed(2));
  const roundTrip = Boolean(input.roundTrip);
  const effectiveDistanceKm = Number((roundTrip ? distanceKm * 2 : distanceKm).toFixed(2));

  const factors: EmissionFactors = {
    private_vehicle: sanitizeFactor(
      input.emissionFactors?.private_vehicle,
      DEFAULT_EMISSION_FACTORS.private_vehicle
    ),
    carpool: sanitizeFactor(
      input.emissionFactors?.carpool,
      DEFAULT_EMISSION_FACTORS.carpool
    ),
    public_transit: sanitizeFactor(
      input.emissionFactors?.public_transit,
      DEFAULT_EMISSION_FACTORS.public_transit
    ),
    cycling: sanitizeFactor(
      input.emissionFactors?.cycling,
      DEFAULT_EMISSION_FACTORS.cycling
    ),
    walking: sanitizeFactor(
      input.emissionFactors?.walking,
      DEFAULT_EMISSION_FACTORS.walking
    ),
  };

  const baselineMode = input.baselineMode;
  const baselineEmissionsKg = Number(
    ((effectiveDistanceKm * factors[baselineMode]) / 1000).toFixed(3)
  );

  // Determine whether outdoor active travel (walking/cycling) is inappropriate due to live AQI/PM2.5
  const usAqi = input.airQualityContext?.usAqi ?? null;
  const pm25 = input.airQualityContext?.pm25 ?? null;
  const hasLiveAq = usAqi !== null || pm25 !== null;
  const aqiGuardrailActive =
    (usAqi !== null && usAqi >= 101) || (pm25 !== null && pm25 >= 35.5);
  const aqiGuardrailReason = aqiGuardrailActive
    ? `Outdoor walking and cycling are not recommended right now because live air quality is elevated (${
        usAqi !== null ? `US AQI ${Math.round(usAqi)}` : ''
      }${usAqi !== null && pm25 !== null ? ', ' : ''}${
        pm25 !== null ? `PM2.5 ${pm25} µg/m³` : ''
      }). Prefer enclosed public transportation or carpooling.`
    : undefined;

  const modes: Array<Exclude<CommuteMethod, 'remote'>> = [
    'private_vehicle',
    'carpool',
    'public_transit',
    'cycling',
    'walking',
  ];

  const comparisons: CommuteModeComparison[] = modes.map((mode) => {
    const factor = factors[mode];
    const tripEmissionsKg = Number(((effectiveDistanceKm * factor) / 1000).toFixed(3));
    const co2AvoidedKg = Number(Math.max(0, baselineEmissionsKg - tripEmissionsKg).toFixed(3));

    const isActiveOutdoor = mode === 'walking' || mode === 'cycling';
    const outdoorSuitable = !isActiveOutdoor || !aqiGuardrailActive;

    let suitabilityNote = '';
    if (isActiveOutdoor && aqiGuardrailActive) {
      suitabilityNote =
        'Not recommended in current outdoor pollution — elevated breathing rate increases inhaled PM2.5.';
    } else if (isActiveOutdoor && !hasLiveAq) {
      suitabilityNote =
        'Zero operational emissions; live outdoor AQI is currently unavailable, so verify local air conditions before active outdoor travel.';
    } else if (mode === 'walking' && distanceKm > 5) {
      suitabilityNote = 'Zero operational emissions; distance may be better suited to transit or cycling.';
    } else if (mode === 'cycling') {
      suitabilityNote = 'Zero operational emissions; prefer quieter side streets away from heavy traffic.';
    } else if (mode === 'walking') {
      suitabilityNote = 'Zero operational emissions; suitable for shorter distances in current air quality.';
    } else if (mode === 'public_transit') {
      suitabilityNote = aqiGuardrailActive
        ? 'Enclosed cabins reduce street-level exposure while substantially cutting trip CO2.'
        : 'Low per-passenger emissions and reduced road congestion.';
    } else if (mode === 'carpool') {
      suitabilityNote =
        'Shares vehicle emissions across riders; use cabin recirculation on congested roads.';
    } else {
      suitabilityNote = 'Highest per-passenger CO2 footprint; keep cabin recirculation on in traffic.';
    }

    return {
      mode,
      label: MODE_LABELS[mode],
      emissionFactorGPerKm: factor,
      tripEmissionsKg,
      baselineEmissionsKg,
      co2AvoidedKg,
      outdoorSuitable,
      suitabilityNote,
      recommended: false,
    };
  });

  // Select best suitable low-emission recommendation
  const eligible = comparisons.filter((c) => {
    if (!c.outdoorSuitable) return false;
    if (c.mode === 'walking' && distanceKm > 4) return false;
    if (c.mode === 'cycling' && distanceKm > 18) return false;
    return true;
  });

  const bestChoice =
    [...eligible].sort((a, b) => a.tripEmissionsKg - b.tripEmissionsKg)[0] ??
    comparisons.find((c) => c.mode === 'public_transit');

  if (bestChoice) {
    bestChoice.recommended = true;
  }

  const assumptions = [
    `Formula: Estimated CO2 (kg) = effective_distance_km (${effectiveDistanceKm} km) × emission_factor (g CO2e/km) ÷ 1,000.`,
    `CO2 avoided compares each alternative against your selected baseline (${MODE_LABELS[baselineMode]}: ${baselineEmissionsKg.toFixed(2)} kg CO2e).`,
    'Default emission factors reflect typical urban per-passenger-km averages (DEFRA/IEA guidance) and can be customized above.',
    'Individual commute choices avoid personal trip CO2 emissions; this calculator does not claim a direct measurable drop in city-wide AQI from a single trip.',
  ];

  return {
    distanceKm,
    effectiveDistanceKm,
    roundTrip,
    baselineMode,
    baselineEmissionsKg,
    emissionFactorsUsed: factors,
    comparisons,
    assumptions,
    aqiGuardrailActive,
    aqiGuardrailReason,
  };
}
