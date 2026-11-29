import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  Car,
  CheckCircle2,
  Footprints,
  Info,
  PlusCircle,
  Sliders,
  TrainFront,
  Users,
} from 'lucide-react';
import { calculateCommuteImpact, isAbortError } from '../../services/apiClient';
import { getLocalDateKey } from '../../services/storageService';
import type {
  AirQualityResponse,
  CommuteCalculationResult,
  CommuteMethod,
  CommuteModeComparison,
  EmissionFactors,
  ImpactRecord,
  UserProfile,
} from '../../types/breathewise';
import { DEFAULT_EMISSION_FACTORS } from '../../utils/aqiThresholds';

interface SustainableCommuteModuleProps {
  airQuality: AirQualityResponse | null;
  profile: UserProfile | null;
  onLogCommute: (record: Omit<ImpactRecord, 'id' | 'timestamp'>) => void;
}

const MODE_ICON = {
  private_vehicle: Car,
  carpool: Users,
  public_transit: TrainFront,
  cycling: Bike,
  walking: Footprints,
};

export function SustainableCommuteModule({
  airQuality,
  profile,
  onLogCommute,
}: SustainableCommuteModuleProps) {
  const initialDistance =
    profile && profile.commuteDistanceKm > 0 ? profile.commuteDistanceKm : 10;
  const initialBaseline: Exclude<CommuteMethod, 'remote'> =
    profile && profile.commuteMethod !== 'remote'
      ? profile.commuteMethod
      : 'private_vehicle';

  const [distanceKm, setDistanceKm] = useState<string>(String(initialDistance));
  const [roundTrip, setRoundTrip] = useState<boolean>(true);
  const [baselineMode, setBaselineMode] =
    useState<Exclude<CommuteMethod, 'remote'>>(initialBaseline);
  const [factors, setFactors] = useState<EmissionFactors>(DEFAULT_EMISSION_FACTORS);
  const [showFactors, setShowFactors] = useState<boolean>(false);
  const [result, setResult] = useState<CommuteCalculationResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [loggedFeedback, setLoggedFeedback] = useState<string>('');

  const runCalculation = async (signal?: AbortSignal) => {
    const parsedDist = Number(distanceKm);
    if (!Number.isFinite(parsedDist) || parsedDist < 0.2 || parsedDist > 300) {
      setError('Enter a valid one-way commute distance between 0.2 and 300 km.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data = await calculateCommuteImpact(
        {
          distanceKm: parsedDist,
          roundTrip,
          baselineMode,
          emissionFactors: factors,
          airQualityContext: airQuality
            ? {
                usAqi: airQuality.usAqi.value,
                pm25: airQuality.pollutants.pm25.value,
                observedAt: airQuality.observedAt,
              }
            : undefined,
        },
        { signal }
      );
      if (!signal?.aborted) {
        setResult(data);
      }
    } catch (err) {
      if (!signal?.aborted && !isAbortError(err)) {
        setError(
          err instanceof Error ? err.message : 'Unable to calculate commute emissions.'
        );
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void runCalculation(controller.signal);
      }
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundTrip, baselineMode, airQuality?.observedAt]);

  const handleLog = (item: CommuteModeComparison) => {
    const today = getLocalDateKey();
    onLogCommute({
      date: today,
      type: 'commute',
      label: `${item.label} (${result?.effectiveDistanceKm ?? distanceKm} km)`,
      mode: item.mode,
      distanceKm: result?.effectiveDistanceKm ?? Number(distanceKm),
      co2AvoidedKg: item.co2AvoidedKg,
      notes: `Baseline: ${baselineMode.replace('_', ' ')} (${item.baselineEmissionsKg.toFixed(2)} kg CO₂e)`,
    });
    setLoggedFeedback(
      `Logged ${item.label} — estimated ${item.co2AvoidedKg.toFixed(2)} kg CO₂e avoided.`
    );
    window.setTimeout(() => setLoggedFeedback(''), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Controls Card */}
      <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-secondary">
              Transparent Commute Calculator
            </p>
            <h2 className="mt-1 text-xl font-bold text-on-surface">
              Sustainable Commute Comparison
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-on-surface-variant max-w-2xl">
              Compare estimated per-trip CO₂e emissions across five travel modes with live outdoor
              air-quality safety checks.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowFactors((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant/70 bg-surface-container-low px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container cursor-pointer"
          >
            <Sliders className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
            <span>{showFactors ? 'Hide Emission Factors' : 'Configure Emission Factors'}</span>
          </button>
        </div>

        {/* Inputs Row */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div>
            <label htmlFor="comm-dist" className="mb-1.5 block text-xs font-semibold text-on-surface">
              One-Way Distance (km)
            </label>
            <input
              id="comm-dist"
              type="number"
              min={0.2}
              max={300}
              step={0.5}
              value={distanceKm}
              onChange={(e) => setDistanceKm(e.target.value)}
              className="w-full rounded-lg border border-outline-variant/80 bg-surface px-3 py-2 text-sm text-on-surface tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="comm-base" className="mb-1.5 block text-xs font-semibold text-on-surface">
              Baseline Comparison Mode
            </label>
            <select
              id="comm-base"
              value={baselineMode}
              onChange={(e) =>
                setBaselineMode(e.target.value as Exclude<CommuteMethod, 'remote'>)
              }
              className="w-full rounded-lg border border-outline-variant/80 bg-surface px-3 py-2 text-sm text-on-surface"
            >
              <option value="private_vehicle">Private Vehicle</option>
              <option value="carpool">Carpooling</option>
              <option value="public_transit">Public Transportation</option>
              <option value="cycling">Cycling</option>
              <option value="walking">Walking</option>
            </select>
          </div>

          <div
            role="group"
            aria-label="Trip direction"
            className="flex items-center gap-2 rounded-lg bg-surface-container-low p-1"
          >
            <button
              type="button"
              aria-pressed={!roundTrip}
              onClick={() => setRoundTrip(false)}
              className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                !roundTrip
                  ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                  : 'text-on-surface-variant'
              }`}
            >
              One-Way
            </button>
            <button
              type="button"
              aria-pressed={roundTrip}
              onClick={() => setRoundTrip(true)}
              className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                roundTrip
                  ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                  : 'text-on-surface-variant'
              }`}
            >
              Round-Trip
            </button>
          </div>

          <button
            type="button"
            onClick={() => void runCalculation()}
            disabled={loading}
            className="rounded-lg bg-secondary px-4 py-2.5 text-xs font-semibold text-on-secondary hover:bg-on-secondary-fixed-variant disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Calculating…' : 'Calculate Emissions'}
          </button>
        </div>

        {/* Configurable Emission Factors Drawer */}
        {showFactors && (
          <div className="mt-4 rounded-xl bg-surface-container-low p-4">
            <p className="text-xs font-bold text-on-surface">
              Configurable Emission Factors (g CO₂e per passenger-km)
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {(
                [
                  ['private_vehicle', 'Private Vehicle'],
                  ['carpool', 'Carpool'],
                  ['public_transit', 'Public Transit'],
                  ['cycling', 'Cycling'],
                  ['walking', 'Walking'],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label
                    htmlFor={`factor-${key}`}
                    className="mb-1 block text-[11px] font-medium text-on-surface-variant"
                  >
                    {label}
                  </label>
                  <input
                    id={`factor-${key}`}
                    type="number"
                    min={0}
                    max={1000}
                    value={factors[key]}
                    onChange={(e) =>
                      setFactors((prev) => ({
                        ...prev,
                        [key]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full rounded-md border border-outline-variant/80 bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface tabular-nums"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg bg-error-container px-3.5 py-2.5 text-xs font-semibold text-on-error-container"
          >
            {error}
          </p>
        )}
      </div>

      {/* Live AQI Guardrail Banner */}
      {result?.aqiGuardrailActive && (
        <div
          role="alert"
          className="rounded-xl border border-error/40 bg-error-container/75 p-4 flex items-start gap-3 text-xs text-on-error-container"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">Outdoor Active Travel Advisory Active</p>
            <p className="mt-1 leading-relaxed">{result.aqiGuardrailReason}</p>
          </div>
        </div>
      )}

      {loggedFeedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl bg-secondary-container/70 px-4 py-3 text-xs font-semibold text-on-secondary-fixed"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{loggedFeedback}</span>
        </div>
      )}

      {/* Comparison Results */}
      {result && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-4">
              <p className="text-xs font-semibold text-on-surface-variant">Effective Distance</p>
              <p className="mt-1 text-2xl font-extrabold text-on-surface tabular-nums">
                {result.effectiveDistanceKm} km
              </p>
              <p className="text-[11px] text-on-surface-variant">
                {result.roundTrip ? 'Round-trip total' : 'One-way trip'}
              </p>
            </div>
            <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-4">
              <p className="text-xs font-semibold text-on-surface-variant">
                Baseline Estimated Emissions
              </p>
              <p className="mt-1 text-2xl font-extrabold text-on-surface tabular-nums">
                {result.baselineEmissionsKg.toFixed(2)} kg CO₂e
              </p>
              <p className="text-[11px] text-on-surface-variant">
                Baseline mode: {result.baselineMode.replace('_', ' ')}
              </p>
            </div>
            <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-4">
              <p className="text-xs font-semibold text-on-surface-variant">
                Best Suitable Low-Exposure Option
              </p>
              <p className="mt-1 text-lg font-extrabold text-secondary">
                {result.comparisons.find((c) => c.recommended)?.label ?? 'Public Transportation'}
              </p>
              <p className="text-[11px] text-on-surface-variant tabular-nums">
                Est.{' '}
                {(
                  result.comparisons.find((c) => c.recommended)?.co2AvoidedKg ?? 0
                ).toFixed(2)}{' '}
                kg CO₂e avoided vs. baseline
              </p>
            </div>
          </div>

          {/* 5-Mode Table / Cards */}
          <div className="space-y-3">
            {result.comparisons.map((item) => {
              const Icon = MODE_ICON[item.mode];
              return (
                <div
                  key={item.mode}
                  className={`rounded-xl border p-4 transition-colors ${
                    item.recommended
                      ? 'border-secondary bg-surface-container-low'
                      : !item.outdoorSuitable
                      ? 'border-error/40 bg-surface-container-lowest'
                      : 'border-outline-variant/50 bg-surface-container-lowest'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-secondary">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-on-surface">{item.label}</h3>
                          {item.recommended && (
                            <span className="text-xs font-bold text-secondary">
                              · Recommended Option
                            </span>
                          )}
                          {!item.outdoorSuitable && (
                            <span className="rounded bg-error-container px-2 py-0.5 text-[11px] font-bold text-on-error-container">
                              Not Advised in Current AQI
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-on-surface-variant">
                          {item.suitabilityNote}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-5 tabular-nums">
                      <div className="text-right">
                        <p className="text-[11px] text-on-surface-variant">Factor</p>
                        <p className="text-xs font-semibold text-on-surface">
                          {item.emissionFactorGPerKm} g/km
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] text-on-surface-variant">Alternative CO₂</p>
                        <p className="text-sm font-bold text-on-surface">
                          {item.tripEmissionsKg.toFixed(2)} kg
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] text-on-surface-variant">CO₂ Avoided</p>
                        <p className="text-sm font-bold text-secondary">
                          {item.co2AvoidedKg.toFixed(2)} kg
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleLog(item)}
                        disabled={!item.outdoorSuitable}
                        title={
                          !item.outdoorSuitable
                            ? 'Outdoor walking/cycling is currently discouraged due to elevated pollution'
                            : 'Log this commute to Environmental Impact tracker'
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-surface-container px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-high disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                      >
                        <PlusCircle className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                        <span>Log Commute</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Transparent Assumptions */}
          <div className="rounded-xl bg-surface-container p-4 text-xs text-on-surface-variant space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-on-surface">
              <Info className="h-4 w-4 text-secondary shrink-0" aria-hidden="true" />
              <span>Calculation Assumptions & Methodology</span>
            </div>
            <ul className="list-disc pl-5 space-y-1">
              {result.assumptions.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
