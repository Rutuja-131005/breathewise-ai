import { useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, ShieldCheck, AlertCircle } from 'lucide-react';
import { CitySearchInput } from '../CitySearchInput';
import type {
  AqiScale,
  CommuteMethod,
  IndoorFacility,
  OutdoorActivity,
  SelectedLocation,
  UserProfile,
  WorkArrangement,
} from '../../types/breathewise';

interface OnboardingProfileFormProps {
  initialProfile: UserProfile | null;
  currentLocation: SelectedLocation;
  onSave: (profile: UserProfile) => void;
  onCancel?: () => void;
}

const OUTDOOR_OPTIONS: Array<{ id: OutdoorActivity; label: string }> = [
  { id: 'jogging', label: 'Jogging / Running' },
  { id: 'walking', label: 'Daily Walking' },
  { id: 'cycling', label: 'Outdoor Cycling' },
  { id: 'kids_outdoor_play', label: 'Children’s Outdoor Play' },
  { id: 'gardening', label: 'Gardening / Balcony Time' },
];

const INDOOR_OPTIONS: Array<{ id: IndoorFacility; label: string }> = [
  { id: 'hepa_purifier', label: 'HEPA Air Purifier' },
  { id: 'kitchen_exhaust', label: 'Vented Kitchen Exhaust Hood' },
  { id: 'ac_recirculation', label: 'AC / HVAC Recirculation' },
  { id: 'cross_ventilation', label: 'Cross-Ventilation Windows' },
  { id: 'sealed_windows', label: 'Weather-Sealed Windows' },
];

export function OnboardingProfileForm({
  initialProfile,
  currentLocation,
  onSave,
  onCancel,
}: OnboardingProfileFormProps) {
  const [location, setLocation] = useState<SelectedLocation>(
    initialProfile?.location ?? currentLocation
  );
  const [householdSize, setHouseholdSize] = useState<string>(
    String(initialProfile?.householdSize ?? 3)
  );
  const [hasChildren, setHasChildren] = useState<boolean>(
    initialProfile?.hasChildren ?? false
  );
  const [hasOlderAdults, setHasOlderAdults] = useState<boolean>(
    initialProfile?.hasOlderAdults ?? false
  );
  const [commuteMethod, setCommuteMethod] = useState<CommuteMethod>(
    initialProfile?.commuteMethod ?? 'private_vehicle'
  );
  const [commuteDistanceKm, setCommuteDistanceKm] = useState<string>(
    String(initialProfile?.commuteDistanceKm ?? 10)
  );
  const [workArrangement, setWorkArrangement] = useState<WorkArrangement>(
    initialProfile?.workArrangement ?? 'hybrid'
  );
  const [outdoorPreferences, setOutdoorPreferences] = useState<OutdoorActivity[]>(
    initialProfile?.outdoorPreferences ?? ['walking']
  );
  const [indoorFacilities, setIndoorFacilities] = useState<IndoorFacility[]>(
    initialProfile?.indoorFacilities ?? ['kitchen_exhaust', 'cross_ventilation']
  );
  const [preferredAqiScale, setPreferredAqiScale] = useState<AqiScale>(
    initialProfile?.preferredAqiScale ?? 'us_aqi'
  );
  const [pendingCityQuery, setPendingCityQuery] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [savedNotice, setSavedNotice] = useState(false);
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  const toggleOutdoor = (id: OutdoorActivity) => {
    setOutdoorPreferences((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleIndoor = (id: IndoorFacility) => {
    setIndoorFacilities((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const validationErrors: string[] = [];

    if (pendingCityQuery.length > 0) {
      validationErrors.push(
        `Please select a matching city from the dropdown for "${pendingCityQuery}", or clear the search box to keep ${location.name}.`
      );
    }

    if (!location || !location.name) {
      validationErrors.push('Please select a city using the city search.');
    }

    const trimmedSize = householdSize.trim();
    const parsedSize = trimmedSize === '' ? NaN : Number(trimmedSize);
    if (!Number.isInteger(parsedSize) || parsedSize < 1 || parsedSize > 20) {
      validationErrors.push('Household size must be a whole number between 1 and 20.');
    }

    const trimmedDist = commuteDistanceKm.trim();
    const parsedDistance =
      commuteMethod === 'remote' ? 0 : trimmedDist === '' ? NaN : Number(trimmedDist);
    if (!Number.isFinite(parsedDistance) || parsedDistance < 0 || parsedDistance > 250) {
      validationErrors.push('One-way commute distance must be between 0 and 250 km.');
    }

    if (commuteMethod !== 'remote' && parsedDistance <= 0) {
      validationErrors.push('Enter a one-way commute distance greater than 0 km, or choose Remote.');
    }

    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      setSavedNotice(false);
      window.requestAnimationFrame(() => errorSummaryRef.current?.focus());
      return;
    }

    setErrors([]);
    const profile: UserProfile = {
      location,
      householdSize: parsedSize,
      hasChildren,
      hasOlderAdults,
      commuteMethod,
      commuteDistanceKm: Number(parsedDistance.toFixed(1)),
      workArrangement,
      outdoorPreferences,
      indoorFacilities,
      preferredAqiScale,
      updatedAt: new Date().toISOString(),
    };

    onSave(profile);
    setSavedNotice(true);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <div className="rounded-xl border border-outline-variant/50 bg-surface-container-low p-4 flex items-start gap-3">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-secondary" aria-hidden="true" />
        <div className="text-xs leading-relaxed text-on-surface-variant">
          <span className="font-semibold text-on-surface">Privacy-first personalization:</span>{' '}
          BreatheWise only stores your city and household preferences locally in your browser. We
          never ask for your name, email, or exact street address.
        </div>
      </div>

      {/* Step 1: City Selection */}
      <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5">
        <h3 className="text-sm font-bold text-on-surface">1. City & Monitoring Scale</h3>
        <p className="mt-0.5 text-xs text-on-surface-variant">
          City coordinates are used strictly to retrieve Open-Meteo air-quality and weather feeds.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <CitySearchInput
              selectedLocation={location}
              onSelect={setLocation}
              onPendingQueryChange={setPendingCityQuery}
              label="Primary City"
            />
          </div>

          <div>
            <label htmlFor="pref-scale" className="mb-1.5 block text-xs font-semibold text-on-surface">
              Preferred AQI Display Scale
            </label>
            <select
              id="pref-scale"
              value={preferredAqiScale}
              onChange={(e) => setPreferredAqiScale(e.target.value as AqiScale)}
              className="w-full rounded-lg border border-outline-variant/80 bg-surface px-3 py-2.5 text-sm text-on-surface"
            >
              <option value="us_aqi">US EPA AQI (0–500 via Open-Meteo)</option>
              <option value="european_aqi">European AQI (0–100+ via Open-Meteo)</option>
            </select>
            {location.countryCode === 'IN' && (
              <p className="mt-1.5 text-[11px] leading-snug text-on-surface-variant">
                Note: For Indian cities, Open-Meteo provides US/EU AQI (not official CPCB AQI). The
                selected index is clearly labeled everywhere.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Step 2: Household Composition */}
      <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5">
        <h3 className="text-sm font-bold text-on-surface">2. Household Profile</h3>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="hh-size" className="mb-1.5 block text-xs font-semibold text-on-surface">
              Household Size (1–20)
            </label>
            <input
              id="hh-size"
              type="number"
              min={1}
              max={20}
              step={1}
              value={householdSize}
              aria-invalid={errors.some((err) => /household size/i.test(err))}
              onChange={(e) => setHouseholdSize(e.target.value)}
              className="w-full rounded-lg border border-outline-variant/80 bg-surface px-3 py-2.5 text-sm text-on-surface tabular-nums"
            />
          </div>

          <button
            type="button"
            aria-pressed={hasChildren}
            onClick={() => setHasChildren((v) => !v)}
            className={`flex flex-col justify-between rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
              hasChildren
                ? 'border-secondary bg-surface-container-low'
                : 'border-outline-variant/60 bg-surface-container-lowest'
            }`}
          >
            <span className="text-xs font-bold text-on-surface">Children in Household</span>
            <span className="mt-1 text-xs font-semibold text-secondary">
              {hasChildren ? 'Included (higher sensitivity rules)' : 'Not selected'}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={hasOlderAdults}
            onClick={() => setHasOlderAdults((v) => !v)}
            className={`flex flex-col justify-between rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
              hasOlderAdults
                ? 'border-secondary bg-surface-container-low'
                : 'border-outline-variant/60 bg-surface-container-lowest'
            }`}
          >
            <span className="text-xs font-bold text-on-surface">Older Adults (65+)</span>
            <span className="mt-1 text-xs font-semibold text-secondary">
              {hasOlderAdults ? 'Included (precautionary alerts)' : 'Not selected'}
            </span>
          </button>
        </div>
      </div>

      {/* Step 3: Commute & Work Arrangement */}
      <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5">
        <h3 className="text-sm font-bold text-on-surface">3. Daily Commute & Work Arrangement</h3>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="commute-method" className="mb-1.5 block text-xs font-semibold text-on-surface">
              Primary Commute Method
            </label>
            <select
              id="commute-method"
              value={commuteMethod}
              onChange={(e) => setCommuteMethod(e.target.value as CommuteMethod)}
              className="w-full rounded-lg border border-outline-variant/80 bg-surface px-3 py-2.5 text-sm text-on-surface"
            >
              <option value="private_vehicle">Private Vehicle</option>
              <option value="public_transit">Public Transportation</option>
              <option value="carpool">Carpooling</option>
              <option value="cycling">Cycling</option>
              <option value="walking">Walking</option>
              <option value="remote">Remote / No Daily Commute</option>
            </select>
          </div>

          <div>
            <label htmlFor="commute-dist" className="mb-1.5 block text-xs font-semibold text-on-surface">
              One-Way Distance (km)
            </label>
            <input
              id="commute-dist"
              type="number"
              min={0}
              max={250}
              step={0.5}
              disabled={commuteMethod === 'remote'}
              aria-invalid={errors.some((err) => /commute distance/i.test(err))}
              value={commuteMethod === 'remote' ? '0' : commuteDistanceKm}
              onChange={(e) => setCommuteDistanceKm(e.target.value)}
              className="w-full rounded-lg border border-outline-variant/80 bg-surface px-3 py-2.5 text-sm text-on-surface tabular-nums disabled:opacity-50"
            />
          </div>

          <div>
            <label htmlFor="work-arr" className="mb-1.5 block text-xs font-semibold text-on-surface">
              Work Arrangement
            </label>
            <select
              id="work-arr"
              value={workArrangement}
              onChange={(e) => setWorkArrangement(e.target.value as WorkArrangement)}
              className="w-full rounded-lg border border-outline-variant/80 bg-surface px-3 py-2.5 text-sm text-on-surface"
            >
              <option value="on_site">On-Site</option>
              <option value="hybrid">Hybrid</option>
              <option value="remote">Fully Remote</option>
            </select>
          </div>
        </div>
      </div>

      {/* Step 4: Outdoor Preferences & Indoor Facilities */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5">
          <h3 className="text-sm font-bold text-on-surface">4. Outdoor Activity Preferences</h3>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            Used to tailor exertion and safe-window alerts.
          </p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Outdoor activity preferences">
            {OUTDOOR_OPTIONS.map((opt) => {
              const active = outdoorPreferences.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleOutdoor(opt.id)}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-secondary bg-surface-container-low text-on-surface'
                      : 'border-outline-variant/60 bg-surface text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5">
          <h3 className="text-sm font-bold text-on-surface">5. Indoor Air Facilities</h3>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            Customizes indoor ventilation, exhaust, and HEPA guidance.
          </p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Indoor air facilities">
            {INDOOR_OPTIONS.map((opt) => {
              const active = indoorFacilities.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleIndoor(opt.id)}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-secondary bg-surface-container-low text-on-surface'
                      : 'border-outline-variant/60 bg-surface text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Validation Errors */}
      {errors.length > 0 && (
        <div
          ref={errorSummaryRef}
          tabIndex={-1}
          role="alert"
          className="rounded-xl border border-error/40 bg-error-container/70 p-4 text-xs text-on-error-container space-y-1"
        >
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Please fix the following before saving:</span>
          </div>
          <ul className="list-disc pl-6 space-y-0.5">
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl bg-secondary-container/60 p-3.5 text-xs font-semibold text-on-secondary-fixed"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Household profile saved locally and applied to live recommendations.</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-4 py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-container-low cursor-pointer"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          className="rounded-lg bg-secondary px-5 py-2.5 text-sm font-semibold text-on-secondary transition-colors hover:bg-on-secondary-fixed-variant cursor-pointer"
        >
          Save Profile & Personalize
        </button>
      </div>
    </form>
  );
}
