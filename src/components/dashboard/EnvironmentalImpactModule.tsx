import { useState } from 'react';
import { CheckCircle2, Info, Leaf, Plus, Trash2 } from 'lucide-react';
import { getLocalDateKey } from '../../services/storageService';
import { ImpactProgressChart } from '../charts/ImpactProgressChart';
import type { ImpactRecord } from '../../types/breathewise';

interface EnvironmentalImpactModuleProps {
  records: ImpactRecord[];
  onAddRecord: (record: Omit<ImpactRecord, 'id' | 'timestamp'>) => void;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
}

const DAILY_CHOICES = [
  {
    label: 'Worked remotely instead of driving (12 km round-trip est.)',
    co2AvoidedKg: 2.05,
    mode: 'remote' as const,
    notes: '12 km × 171 g/km ÷ 1,000',
  },
  {
    label: 'Took metro/bus instead of solo car (10 km round-trip est.)',
    co2AvoidedKg: 1.3,
    mode: 'public_transit' as const,
    notes: '10 km × (171 − 41) g/km ÷ 1,000',
  },
  {
    label: 'Carpooled school run or errands (8 km round-trip est.)',
    co2AvoidedKg: 0.82,
    mode: 'carpool' as const,
    notes: '8 km × (171 − 68) g/km ÷ 1,000',
  },
  {
    label: 'Combined errands into one off-peak trip (6 km avoided est.)',
    co2AvoidedKg: 1.03,
    mode: 'carpool' as const,
    notes: '6 km × 171 g/km ÷ 1,000',
  },
];

export function EnvironmentalImpactModule({
  records,
  onAddRecord,
  onDeleteRecord,
  onClearAll,
}: EnvironmentalImpactModuleProps) {
  const [feedback, setFeedback] = useState('');

  const now = new Date();
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(now.getDate() - 6);
  const cutoffDate = getLocalDateKey(sevenDaysAgo);

  const weeklyRecords = records.filter((r) => r.date >= cutoffDate);
  const weeklyCo2 = weeklyRecords.reduce((sum, r) => sum + r.co2AvoidedKg, 0);
  const totalCo2 = records.reduce((sum, r) => sum + r.co2AvoidedKg, 0);
  const commuteTrips = records.filter((r) => r.type === 'commute').length;

  const handleQuickLog = (choice: (typeof DAILY_CHOICES)[number]) => {
    const today = getLocalDateKey();
    onAddRecord({
      date: today,
      type: 'daily_choice',
      label: choice.label,
      mode: choice.mode,
      co2AvoidedKg: choice.co2AvoidedKg,
      notes: choice.notes,
    });
    setFeedback(`Recorded "${choice.label}" (+${choice.co2AvoidedKg.toFixed(2)} kg CO₂e avoided).`);
    window.setTimeout(() => setFeedback(''), 3500);
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5">
          <p className="text-xs font-semibold text-on-surface-variant">
            Last 7 Days · Est. CO₂ Avoided
          </p>
          <p className="mt-1.5 text-3xl font-extrabold text-secondary tabular-nums">
            {weeklyCo2.toFixed(2)} kg
          </p>
          <p className="mt-1 text-xs text-on-surface-variant tabular-nums">
            {weeklyRecords.length} sustainable actions this week
          </p>
        </div>

        <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5">
          <p className="text-xs font-semibold text-on-surface-variant">
            Cumulative Est. CO₂ Avoided
          </p>
          <p className="mt-1.5 text-3xl font-extrabold text-on-surface tabular-nums">
            {totalCo2.toFixed(2)} kg
          </p>
          <p className="mt-1 text-xs text-on-surface-variant tabular-nums">
            {records.length} persisted activity records
          </p>
        </div>

        <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5">
          <p className="text-xs font-semibold text-on-surface-variant">
            Logged Sustainable Commutes
          </p>
          <p className="mt-1.5 text-3xl font-extrabold text-on-surface tabular-nums">
            {commuteTrips}
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Saved locally across browser sessions
          </p>
        </div>
      </div>

      {/* Daily Sustainable Choices Logger */}
      <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6">
        <div className="flex items-center gap-2">
          <Leaf className="h-5 w-5 text-secondary" aria-hidden="true" />
          <h2 className="text-base font-bold text-on-surface">Log Daily Sustainable Choices</h2>
        </div>
        <p className="mt-1 text-xs text-on-surface-variant">
          Click an action you completed today. Records persist in browser storage so progress stays
          intact after refreshing.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {DAILY_CHOICES.map((choice) => (
            <button
              key={choice.label}
              type="button"
              onClick={() => handleQuickLog(choice)}
              className="flex items-center justify-between gap-3 rounded-lg border border-outline-variant/60 bg-surface-container-low p-3.5 text-left transition-colors hover:border-secondary hover:bg-surface-container cursor-pointer"
            >
              <div>
                <p className="text-xs font-bold text-on-surface">{choice.label}</p>
                <p className="mt-0.5 font-mono text-[11px] text-on-surface-variant">
                  {choice.notes}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-secondary px-2.5 py-1.5 text-xs font-semibold text-on-secondary tabular-nums">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {choice.co2AvoidedKg.toFixed(2)} kg
              </span>
            </button>
          ))}
        </div>

        {feedback && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-lg bg-secondary-container/70 px-3.5 py-2.5 text-xs font-semibold text-on-secondary-fixed"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{feedback}</span>
          </div>
        )}
      </div>

      {/* Weekly Progress Chart */}
      <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6">
        <h3 className="text-base font-bold text-on-surface">
          7-Day Estimated CO₂ Avoided Progress
        </h3>
        <p className="mt-0.5 mb-4 text-xs text-on-surface-variant">
          Daily sum of estimated CO₂e avoided from logged commutes and sustainable daily choices
        </p>
        <ImpactProgressChart records={records} />
      </div>

      {/* Activity & Commute History Table */}
      <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-bold text-on-surface">
              Sustainable Commute & Activity History
            </h3>
            <p className="text-xs text-on-surface-variant">
              Persisted in browser local storage
            </p>
          </div>
          {records.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onClearAll();
                setFeedback('Cleared all sustainable commute and activity history.');
                window.setTimeout(() => setFeedback(''), 3500);
              }}
              className="inline-flex min-h-8 items-center text-xs font-semibold text-error hover:underline underline-offset-4 cursor-pointer"
            >
              Clear All History
            </button>
          )}
        </div>

        {records.length === 0 ? (
          <div className="rounded-lg bg-surface-container-low p-6 text-center text-xs text-on-surface-variant">
            No history entries yet. Log a sustainable commute from the Sustainable Commute tab or
            click one of the daily choices above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-outline-variant/50 text-on-surface-variant">
                  <th className="py-2.5 pr-4 font-semibold">Date</th>
                  <th className="py-2.5 pr-4 font-semibold">Action / Commute</th>
                  <th className="py-2.5 pr-4 font-semibold">Formula Basis</th>
                  <th className="py-2.5 pr-4 text-right font-semibold">Est. CO₂ Avoided</th>
                  <th className="py-2.5 text-right font-semibold">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-surface-container-low/60">
                    <td className="py-2.5 pr-4 font-mono text-on-surface-variant whitespace-nowrap">
                      {rec.date}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-on-surface">{rec.label}</td>
                    <td className="py-2.5 pr-4 text-on-surface-variant">
                      {rec.notes || 'Standard emission factor comparison'}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-bold text-secondary tabular-nums whitespace-nowrap">
                      {rec.co2AvoidedKg.toFixed(2)} kg
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteRecord(rec.id);
                          setFeedback(`Removed record "${rec.label}".`);
                          window.setTimeout(() => setFeedback(''), 3000);
                        }}
                        aria-label={`Delete record ${rec.label}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-md text-on-surface-variant hover:bg-error-container hover:text-on-error-container cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex items-start gap-2 rounded-lg bg-surface-container p-3.5 text-xs text-on-surface-variant">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
          <span>
            <strong className="text-on-surface">Transparent accounting:</strong> Estimated CO₂e
            avoided uses <code className="font-mono">distance_km × (baseline − chosen) ÷ 1,000</code>.
            Individual choices reduce your personal transport emissions and do not claim a direct
            measured reduction in city-wide AQI.
          </span>
        </div>
      </div>
    </div>
  );
}
