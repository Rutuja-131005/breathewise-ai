import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Fan,
  Flame,
  Info,
  Sparkles,
  Wind,
} from 'lucide-react';
import type {
  AirQualityResponse,
  FilterMaintenanceState,
  UserProfile,
} from '../../types/breathewise';

interface IndoorAirModuleProps {
  airQuality: AirQualityResponse | null;
  profile: UserProfile | null;
  filterState: FilterMaintenanceState;
  onSaveFilterState: (next: FilterMaintenanceState) => void;
}

export function IndoorAirModule({
  airQuality,
  profile,
  filterState,
  onSaveFilterState,
}: IndoorAirModuleProps) {
  const [modelLabel, setModelLabel] = useState(filterState.modelLabel);
  const [installedDate, setInstalledDate] = useState(filterState.installedDate);
  const [lifespanDays, setLifespanDays] = useState(String(filterState.lifespanDays));
  const [dailyHours, setDailyHours] = useState(String(filterState.dailyHours));
  const [savedMsg, setSavedMsg] = useState('');

  const facilities = profile?.indoorFacilities ?? [];
  const hasPurifier = facilities.includes('hepa_purifier');
  const hasKitchenExhaust = facilities.includes('kitchen_exhaust');
  const hasAcRecirc = facilities.includes('ac_recirculation');
  const hasCrossVent = facilities.includes('cross_ventilation');

  const usAqi = airQuality?.usAqi.value ?? null;
  const pm25 = airQuality?.pollutants.pm25.value ?? null;
  const outdoorHigh =
    (usAqi !== null && usAqi >= 101) || (pm25 !== null && pm25 >= 35.5);
  const outdoorSevere =
    (usAqi !== null && usAqi >= 151) || (pm25 !== null && pm25 >= 55.5);

  // Find cleanest forecast hour for ventilation suggestion
  const bestForecastHour = (() => {
    if (!airQuality || airQuality.hourly.length === 0) return null;
    const valid = airQuality.hourly.filter((h) => h.pm25 !== null);
    if (valid.length === 0) return null;
    const best = [...valid].sort((a, b) => (a.pm25 ?? 9999) - (b.pm25 ?? 9999))[0];
    return `${best.hourLabel} (est. PM2.5 ${best.pm25} µg/m³)`;
  })();

  // Calculate filter lifespan progress
  const installedMs = Date.parse(filterState.installedDate);
  const daysElapsed = Number.isFinite(installedMs)
    ? Math.max(0, Math.floor((Date.now() - installedMs) / (24 * 60 * 60 * 1000)))
    : 0;
  // Adjust effective lifespan if running high daily hours during elevated pollution
  const usageFactor = Math.max(0.5, filterState.dailyHours / 12);
  const effectiveElapsedDays = Math.round(daysElapsed * usageFactor);
  const remainingDays = Math.max(0, filterState.lifespanDays - effectiveElapsedDays);
  const percentUsed = Math.min(
    100,
    Math.round((effectiveElapsedDays / Math.max(1, filterState.lifespanDays)) * 100)
  );
  const needsReplacementSoon = remainingDays <= 30;

  const handleSaveFilter = (e: FormEvent) => {
    e.preventDefault();
    const parsedDays = Math.max(30, Math.min(730, Number(lifespanDays) || 180));
    const parsedHours = Math.max(1, Math.min(24, Number(dailyHours) || 10));
    onSaveFilterState({
      hasPurifier: true,
      modelLabel: modelLabel.trim() || 'True HEPA Purifier',
      installedDate: installedDate || new Date().toISOString().slice(0, 10),
      lifespanDays: parsedDays,
      dailyHours: parsedHours,
    });
    setSavedMsg('Filter maintenance reminder saved locally.');
    window.setTimeout(() => setSavedMsg(''), 3000);
  };

  const handleResetFilterToday = () => {
    const today = new Date().toISOString().slice(0, 10);
    setInstalledDate(today);
    onSaveFilterState({
      ...filterState,
      modelLabel: modelLabel.trim() || filterState.modelLabel,
      installedDate: today,
    });
    setSavedMsg('Logged new filter replacement for today.');
    window.setTimeout(() => setSavedMsg(''), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6">
        <p className="text-xs font-bold uppercase tracking-wider text-secondary">
          Facility-Aware Indoor Protocol
        </p>
        <h2 className="mt-1 text-xl font-bold text-on-surface">
          Indoor Air-Quality Management
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-on-surface-variant max-w-2xl">
          Practical guidance aligned to live outdoor pollution (
          {airQuality
            ? `US AQI ${usAqi ?? 'N/A'}, PM2.5 ${pm25 ?? 'N/A'} µg/m³`
            : 'live outdoor data unavailable'}
          ) and your household facilities.
        </p>

        {/* Outdoor-to-Indoor Ventilation Verdict */}
        <div
          className={`mt-4 rounded-lg p-4 flex items-start gap-3 ${
            !airQuality
              ? 'bg-surface-container-low text-on-surface'
              : outdoorSevere
              ? 'bg-error-container text-on-error-container'
              : outdoorHigh
              ? 'bg-surface-container-high text-on-surface'
              : 'bg-secondary-container/70 text-on-secondary-fixed'
          }`}
        >
          <Wind className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="text-xs leading-relaxed">
            <p className="font-bold">
              {!airQuality
                ? 'Ventilation Status: Waiting for live outdoor readings'
                : outdoorSevere
                ? 'Keep Windows Closed — High Outdoor Pollution'
                : outdoorHigh
                ? 'Limit Window Opening — Elevated Outdoor Particulates'
                : 'Natural Ventilation Window Suitable'}
            </p>
            <p className="mt-1">
              {!airQuality
                ? 'Refresh live outdoor air quality before opening windows for extended ventilation.'
                : outdoorHigh
                ? `Avoid cross-ventilation while outdoor PM2.5 is elevated.${
                    bestForecastHour
                      ? ` Lowest forecast window in next 24h: ${bestForecastHour}.`
                      : ''
                  }`
                : hasCrossVent
                ? 'Open opposite-facing windows for 15–20 minutes to dilute indoor CO₂ and cooking byproducts.'
                : 'Briefly open windows away from street traffic to refresh stale indoor air.'}
            </p>
          </div>
        </div>
      </div>

      {/* Actionable Indoor Guidance Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <article className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5">
          <div className="flex items-center gap-2 text-secondary">
            <Flame className="h-5 w-5" aria-hidden="true" />
            <h3 className="text-sm font-bold text-on-surface">
              Cooking Exhaust & Avoiding Indoor Smoke
            </h3>
          </div>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-on-surface-variant list-disc pl-4">
            <li>
              {hasKitchenExhaust
                ? 'Turn on your vented kitchen exhaust hood before lighting burners and run it 15 minutes after cooking finishes.'
                : 'You have not listed a vented kitchen hood — use lids while cooking, cook on back burners, and avoid high-smoke frying or charring.'}
            </li>
            <li>
              Avoid burning incense, scented candles, mosquito coils, or tobacco indoors; combustion
              creates acute indoor PM2.5 and NO₂ spikes.
            </li>
            <li>
              Keep bedroom doors closed during heavy cooking to prevent kitchen aerosols from
              spreading through sleeping areas.
            </li>
          </ul>
        </article>

        <article className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5">
          <div className="flex items-center gap-2 text-secondary">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
            <h3 className="text-sm font-bold text-on-surface">
              Dust Reduction & Surface Hygiene
            </h3>
          </div>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-on-surface-variant list-disc pl-4">
            <li>
              Use damp microfiber mopping and wet dusting instead of dry brooms or feather dusters,
              which resuspend coarse PM10 dust.
            </li>
            <li>
              Leave outdoor shoes at the entrance and vacuum carpets/upholstery with a HEPA-sealed
              vacuum weekly.
            </li>
            <li>
              {hasAcRecirc
                ? 'Set AC/HVAC systems to recirculation mode during smog episodes and clean pre-filters every 30 days.'
                : 'Seal visible window or door gaps with weatherstripping to reduce outdoor smog infiltration.'}
            </li>
          </ul>
        </article>

        <article className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5 md:col-span-2">
          <div className="flex items-center gap-2 text-secondary">
            <Fan className="h-5 w-5" aria-hidden="true" />
            <h3 className="text-sm font-bold text-on-surface">
              Air Purifier Selection, Placement & Evidence-Based Note
            </h3>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 text-xs leading-relaxed text-on-surface-variant">
            <ul className="space-y-2 list-disc pl-4">
              <li>
                <strong className="text-on-surface">True HEPA (H13) + CADR sizing:</strong> Choose a
                mechanical True HEPA purifier (avoid ozone-generating ionizers) with a Clean Air
                Delivery Rate (CADR) matched to your room floor area for at least 4–5 air changes
                per hour.
              </li>
              <li>
                <strong className="text-on-surface">Placement:</strong> Keep at least 30 cm clearance
                around intake grilles and run continuously on medium/auto during high-pollution days
                {hasPurifier ? ' (HEPA purifier active in your profile).' : '.'}
              </li>
            </ul>
            <div className="rounded-lg bg-surface-container-low p-3.5 flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
              <p>
                <strong className="text-on-surface">Evidence note on houseplants:</strong> While
                indoor plants improve comfort and aesthetics, controlled building-science studies
                show that potted plants do not remove PM2.5 or urban gaseous pollutants fast enough
                to substitute for source control, proper ventilation, or mechanical HEPA filtration.
              </p>
            </div>
          </div>
        </article>
      </div>

      {/* Interactive Persisted Filter Replacement Tracker */}
      <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-outline-variant/40 pb-4">
          <div>
            <h3 className="text-base font-bold text-on-surface">
              HEPA Filter Replacement Reminder
            </h3>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Tracks filter wear based on install date and daily runtime (persisted in your browser).
            </p>
          </div>
          <div
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              needsReplacementSoon
                ? 'bg-error-container text-on-error-container'
                : 'bg-secondary-container text-on-secondary-fixed'
            }`}
          >
            {needsReplacementSoon ? (
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="tabular-nums">
              {remainingDays === 0
                ? 'Filter Replacement Due Now'
                : `${remainingDays} est. days remaining`}
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-on-surface-variant mb-1.5 tabular-nums">
            <span>{filterState.modelLabel}</span>
            <span>{percentUsed}% of rated lifespan used</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container-highest">
            <div
              className={`h-full transition-all ${
                needsReplacementSoon ? 'bg-error' : 'bg-secondary'
              }`}
              style={{ width: `${percentUsed}%` }}
            />
          </div>
        </div>

        <form onSubmit={handleSaveFilter} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="flt-model" className="mb-1 block text-xs font-semibold text-on-surface">
              Purifier / Room Label
            </label>
            <input
              id="flt-model"
              type="text"
              value={modelLabel}
              onChange={(e) => setModelLabel(e.target.value)}
              maxLength={60}
              className="w-full rounded-lg border border-outline-variant/80 bg-surface px-3 py-2 text-xs text-on-surface"
            />
          </div>
          <div>
            <label htmlFor="flt-date" className="mb-1 block text-xs font-semibold text-on-surface">
              Filter Installed Date
            </label>
            <input
              id="flt-date"
              type="date"
              value={installedDate}
              onChange={(e) => setInstalledDate(e.target.value)}
              className="w-full rounded-lg border border-outline-variant/80 bg-surface px-3 py-2 text-xs text-on-surface tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="flt-life" className="mb-1 block text-xs font-semibold text-on-surface">
              Rated Lifespan (days)
            </label>
            <input
              id="flt-life"
              type="number"
              min={30}
              max={730}
              value={lifespanDays}
              onChange={(e) => setLifespanDays(e.target.value)}
              className="w-full rounded-lg border border-outline-variant/80 bg-surface px-3 py-2 text-xs text-on-surface tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="flt-hours" className="mb-1 block text-xs font-semibold text-on-surface">
              Avg Daily Runtime (hrs)
            </label>
            <input
              id="flt-hours"
              type="number"
              min={1}
              max={24}
              value={dailyHours}
              onChange={(e) => setDailyHours(e.target.value)}
              className="w-full rounded-lg border border-outline-variant/80 bg-surface px-3 py-2 text-xs text-on-surface tabular-nums"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs font-semibold text-secondary">{savedMsg}</span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleResetFilterToday}
                className="rounded-lg border border-outline-variant/70 bg-surface-container-low px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container cursor-pointer"
              >
                Mark Replaced Today
              </button>
              <button
                type="submit"
                className="rounded-lg bg-secondary px-4 py-2 text-xs font-semibold text-on-secondary hover:bg-on-secondary-fixed-variant cursor-pointer"
              >
                Update Reminder
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
