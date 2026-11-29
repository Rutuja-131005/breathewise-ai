import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  Car,
  CheckCircle2,
  Home,
  Info,
  Loader2,
  Moon,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Sunrise,
} from 'lucide-react';
import { explainRecommendations } from '../../services/apiClient';
import type {
  AirQualityResponse,
  AqiScale,
  DecisionScenarioId,
  RecommendationBundle,
  RecommendationExplanationResponse,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../../types/breathewise';

interface RecommendationsPanelProps {
  location: SelectedLocation;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  scale: AqiScale;
  bundle: RecommendationBundle | null;
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onOpenProfile: () => void;
}

const PERIOD_ICON = {
  morning: Sunrise,
  travel: Car,
  outdoor: Sun,
  indoor: Home,
  evening: Moon,
};

const PRIORITY_STYLE = {
  high: 'bg-error-container text-on-error-container',
  medium: 'bg-surface-container-high text-on-surface',
  low: 'bg-secondary-container text-on-secondary-fixed',
};

const SCENARIO_BANNER_STYLE: Record<DecisionScenarioId, string> = {
  SCENARIO_1_GOOD: 'bg-secondary-container/70 text-on-secondary-fixed',
  SCENARIO_2_MODERATE: 'bg-surface-container-high text-on-surface',
  SCENARIO_3_POOR: 'bg-surface-container-highest text-on-surface',
  SCENARIO_4_SEVERE: 'bg-error-container text-on-error-container',
  UNAVAILABLE: 'bg-error-container/75 text-on-error-container',
};

export function RecommendationsPanel({
  location,
  airQuality,
  weather,
  scale,
  bundle,
  profile,
  loading,
  error,
  onRefresh,
  onOpenProfile,
}: RecommendationsPanelProps) {
  const bundleKey = `${bundle?.generatedAt ?? 'none'}|${bundle?.scenario ?? 'none'}|${scale}`;
  const [explanationState, setExplanationState] = useState<{
    key: string;
    data: RecommendationExplanationResponse;
  } | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [explainErrorState, setExplainErrorState] = useState<{
    key: string;
    message: string;
  } | null>(null);

  const explanation =
    explanationState?.key === bundleKey ? explanationState.data : null;
  const explainError =
    explainErrorState?.key === bundleKey ? explainErrorState.message : '';

  const handleExplainWithGemini = async () => {
    const requestKey = bundleKey;
    setExplaining(true);
    setExplainErrorState(null);
    try {
      const result = await explainRecommendations({
        location,
        airQuality,
        weather,
        profile,
        preferredScale: scale,
      });
      setExplanationState({ key: requestKey, data: result });
    } catch (err) {
      setExplainErrorState({
        key: requestKey,
        message:
          err instanceof Error
            ? err.message
            : 'Unable to generate a natural-language explanation right now.',
      });
    } finally {
      setExplaining(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-secondary">
              Rule-Based Decision Layer + Gemini Explainer
            </p>
            <h2 className="mt-1 text-xl font-bold text-on-surface">
              Context-Aware Daily Air-Quality Plan
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-on-surface-variant max-w-2xl">
              Decisions are computed deterministically from validated live air quality, pollutants,
              scale-specific AQI bands, weather integrity, and household preferences before Gemini
              explains them in plain language.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenProfile}
              className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant/70 bg-surface-container-low px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
              <span>{profile ? 'Edit Household Profile' : 'Set Household Profile'}</span>
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Recalculate daily air-quality plan"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-secondary px-3.5 py-2 text-xs font-semibold text-on-secondary hover:bg-on-secondary-fixed-variant disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Recalculate</span>
            </button>
          </div>
        </div>

        {!profile && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-container-low p-3.5 text-xs text-on-surface">
            <span>
              Household profile not saved yet. Rules currently use conservative default household
              settings.
            </span>
            <button
              type="button"
              onClick={onOpenProfile}
              className="font-bold text-secondary hover:underline underline-offset-4 cursor-pointer"
            >
              Complete Onboarding
            </button>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-error/40 bg-error-container/70 p-4 text-xs text-on-error-container"
        >
          <p className="font-bold">Could not load recommendations</p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {loading && !bundle && (
        <div className="space-y-4 animate-pulse" aria-busy="true">
          <div className="h-32 rounded-xl bg-surface-container-low" />
          <div className="h-32 rounded-xl bg-surface-container-low" />
        </div>
      )}

      {/* Unreliable / Stale / Invalid Data Explicit Guard */}
      {bundle && !bundle.reliable && (
        <div
          role="alert"
          className="rounded-xl border border-error/40 bg-error-container/75 p-5 text-sm text-on-error-container flex items-start gap-3"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="space-y-2">
            <p className="font-bold">
              Reliable Recommendations Cannot Be Generated ({bundle.dataValidation.airQualityStatus})
            </p>
            <p className="text-xs leading-relaxed">
              {bundle.unavailableReason ||
                'Current air-quality measurements failed validation or are unavailable.'}
            </p>
            {bundle.dataValidation.validationErrors.length > 1 && (
              <ul className="list-disc pl-5 text-xs space-y-0.5">
                {bundle.dataValidation.validationErrors.slice(1).map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Active Validated Decision Scenario Summary + Gemini Explainer */}
      {bundle && bundle.reliable && (
        <div className="space-y-5">
          {/* Scenario Banner */}
          <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5 space-y-4">
            <div
              className={`rounded-lg p-4 flex flex-wrap items-start justify-between gap-4 ${SCENARIO_BANNER_STYLE[bundle.scenario]}`}
            >
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                  {bundle.scenario === 'SCENARIO_1_GOOD' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{bundle.scenarioTitle}</span>
                </div>
                <p className="text-sm font-medium leading-relaxed">{bundle.scenarioSummary}</p>
              </div>

              <div className="text-right text-xs tabular-nums shrink-0">
                <p className="font-bold">{bundle.scaleName}</p>
                <p className="font-mono text-sm font-extrabold">
                  {bundle.aqiValue ?? 'N/A'} · {bundle.aqiCategory}
                </p>
                <p className="mt-0.5">
                  Confidence: {bundle.dataValidation.confidence === 'high' ? 'High' : 'Reduced (partial data)'}
                </p>
              </div>
            </div>

            {/* Decision Basis & Validation Warnings */}
            <div className="text-xs text-on-surface-variant space-y-2">
              <p>
                <strong className="text-on-surface">Measured decision basis:</strong>{' '}
                {bundle.decisionBasis}
              </p>

              {bundle.dataValidation.warnings.length > 0 && (
                <div className="rounded-lg bg-surface-container-low p-3 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-on-surface">
                    <Info className="h-3.5 w-3.5 text-secondary shrink-0" aria-hidden="true" />
                    <span>Data Quality Notices</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {bundle.dataValidation.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Locked Safety Directives + Gemini Natural-Language Explainer Action */}
            <div className="border-t border-outline-variant/40 pt-4 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-xl">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-on-surface">
                  <ShieldCheck className="h-4 w-4 text-secondary shrink-0" aria-hidden="true" />
                  <span>Locked Safety Rules (Gemini Cannot Override)</span>
                </p>
                <ul className="list-disc pl-5 text-xs text-on-surface-variant space-y-0.5">
                  {bundle.safetyRulesLocked.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => void handleExplainWithGemini()}
                disabled={explaining}
                className="inline-flex items-center gap-2 rounded-lg bg-surface-container-high px-4 py-2.5 text-xs font-bold text-on-surface transition-colors hover:bg-surface-container-highest disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {explaining ? (
                  <Loader2 className="h-4 w-4 animate-spin text-secondary" aria-hidden="true" />
                ) : (
                  <Bot className="h-4 w-4 text-secondary" aria-hidden="true" />
                )}
                <span>{explaining ? 'Generating Brief…' : 'Explain Plan with Gemini'}</span>
              </button>
            </div>

            {/* Gemini Natural-Language Output */}
            {explainError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-error/40 bg-error-container/75 p-3.5 text-xs text-on-error-container"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{explainError}</span>
              </div>
            )}

            {explanation && (
              <div
                aria-live="polite"
                className="rounded-xl border border-secondary/35 bg-surface-container-low p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-secondary">
                    <Bot className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Gemini Natural-Language Explanation ({explanation.scenarioTitle})</span>
                  </span>
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    Rule-locked · {explanation.model}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-on-surface whitespace-pre-wrap">
                  {explanation.explanation}
                </p>
              </div>
            )}
          </div>

          {/* 5 Daily Period Sections with Complete 5-Part Impact Explanations */}
          {bundle.sections.map((section) => {
            const Icon = PERIOD_ICON[section.period];
            return (
              <section
                key={section.period}
                className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5"
              >
                <div className="flex items-center gap-2.5 border-b border-outline-variant/40 pb-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-container-high text-secondary">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-bold text-on-surface">{section.label}</h3>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4">
                  {section.recommendations.map((rec) => (
                    <article
                      key={rec.title}
                      className="rounded-lg bg-surface-container-low p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-secondary">
                          <span>{rec.category}</span>
                          <span aria-hidden="true" className="text-outline-variant">·</span>
                          <span className="text-on-surface-variant">
                            Benefit:{' '}
                            {rec.benefit_measurement_type === 'directly_measured'
                              ? 'Directly Measured'
                              : 'Estimated'}
                          </span>
                        </div>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${PRIORITY_STYLE[rec.priority]}`}
                        >
                          {rec.priority} priority
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-on-surface">{rec.title}</h4>

                      {/* 5 Structured Impact Explanation Fields */}
                      <dl className="grid grid-cols-1 gap-2.5 border-t border-outline-variant/40 pt-3 text-xs md:grid-cols-2">
                        <div>
                          <dt className="font-bold text-on-surface">What to do</dt>
                          <dd className="mt-0.5 leading-relaxed text-on-surface-variant">
                            {rec.action}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-bold text-on-surface">Why it matters</dt>
                          <dd className="mt-0.5 leading-relaxed text-on-surface-variant">
                            {rec.why_it_matters}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-bold text-secondary">Household benefit</dt>
                          <dd className="mt-0.5 leading-relaxed text-on-surface-variant">
                            {rec.household_benefit}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-bold text-secondary">Sustainability contribution</dt>
                          <dd className="mt-0.5 leading-relaxed text-on-surface-variant">
                            {rec.sustainability_contribution}
                          </dd>
                        </div>
                        <div className="md:col-span-2 border-t border-outline-variant/30 pt-2 text-[11px] text-on-surface-variant">
                          <strong className="text-on-surface">Measurement basis:</strong>{' '}
                          {rec.measurement_basis}
                        </div>
                      </dl>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
