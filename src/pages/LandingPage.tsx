import {
  Accessibility,
  AirVent,
  ArrowRight,
  BadgeCheck,
  Bot,
  CalendarClock,
  CloudCog,
  Compass,
  Fan,
  Footprints,
  Gauge,
  Home,
  Layers,
  Leaf,
  Route,
  Shield,
  TrafficCone,
  TrendingUp,
  Wind,
} from 'lucide-react';
import { LiveTelemetryCard } from '../components/LiveTelemetryCard';
import {
  DOC_ARTICLES,
  IMPACT_STATS,
  PIPELINE_STEPS,
  PROBLEM_CARDS,
  TESTIMONIALS,
  type DocArticle,
} from '../data/breathewiseData';
import type {
  AirQualityResponse,
  AqiScale,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../types/breathewise';

interface LandingPageProps {
  location: SelectedLocation;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  profile: UserProfile | null;
  scale: AqiScale;
  loading: boolean;
  error: string | null;
  onSelectLocation: (loc: SelectedLocation) => void;
  onChangeScale: (scale: AqiScale) => void;
  onRefresh: () => void;
  onOpenWorkspace: (tab?: string) => void;
  onOpenDoc: (doc: DocArticle) => void;
}

const LANDING_FEATURES = [
  {
    id: 'multi-gas',
    kicker: 'Multi-Gas Telemetry',
    title: 'Real-Time AQI & Multi-Pollutant Tracking',
    description:
      'Live Open-Meteo breakdowns for PM2.5, PM10, Nitrogen Dioxide (NO₂), Ground Ozone (O₃), and Carbon Monoxide (CO) with provider-aware US and European AQI scales.',
    metricPreview: 'Open-Meteo Air Quality + Weather',
    spanWide: true,
    targetTab: 'overview',
  },
  {
    id: 'routine',
    kicker: 'Deterministic Rules',
    title: 'Dynamic Daily Routine Scheduler',
    description:
      'Transparent Morning, Travel, Outdoor, Indoor, and Evening guidance tailored to live AQI, weather dispersion, and household vulnerability.',
    metricPreview: '5 daily time windows',
    spanWide: false,
    targetTab: 'recommendations',
  },
  {
    id: 'indoor-protocol',
    kicker: 'Smart Home Protocol',
    title: 'Certified Indoor Air Protocol',
    description:
      'Facility-aware ventilation windows, cooking exhaust habits, dust reduction, and a persisted HEPA filter replacement tracker.',
    metricPreview: 'HEPA filter tracker included',
    spanWide: false,
    targetTab: 'indoor',
  },
  {
    id: 'travel-planner',
    kicker: 'Low-Emission Commute',
    title: 'Low-Emission Smart Travel Planner',
    description:
      'Compare Private Vehicle, Public Transit, Carpooling, Cycling, and Walking with configurable CO₂e factors and live AQI safety guardrails.',
    metricPreview: '5 modes · transparent CO₂e math',
    spanWide: true,
    targetTab: 'commute',
  },
  {
    id: 'assistant',
    kicker: 'Grounded AI',
    title: 'Gemini Daily Plan Explainer',
    description:
      'Generate plain-language household briefings grounded in your live Open-Meteo telemetry, locked safety rules, and household profile.',
    metricPreview: 'Server-side Gemini explainer',
    spanWide: false,
    targetTab: 'recommendations',
  },
  {
    id: 'civic-impact',
    kicker: 'Impact Tracking',
    title: 'Environmental Impact Dashboard',
    description:
      'Log daily sustainable choices and low-emission commutes with 7-day Recharts progress charts persisted across browser sessions.',
    metricPreview: 'Persisted CO₂e history',
    spanWide: false,
    targetTab: 'impact',
  },
];

export function LandingPage({
  location,
  airQuality,
  weather,
  profile,
  scale,
  loading,
  error,
  onSelectLocation,
  onChangeScale,
  onRefresh,
  onOpenWorkspace,
  onOpenDoc,
}: LandingPageProps) {
  const renderFeatureIcon = (id: string) => {
    switch (id) {
      case 'multi-gas':
        return <Gauge className="h-5 w-5 text-secondary" aria-hidden="true" />;
      case 'routine':
        return <CalendarClock className="h-5 w-5 text-secondary" aria-hidden="true" />;
      case 'indoor-protocol':
        return <Fan className="h-5 w-5 text-secondary" aria-hidden="true" />;
      case 'travel-planner':
        return <Route className="h-5 w-5 text-secondary" aria-hidden="true" />;
      case 'assistant':
        return <Bot className="h-5 w-5 text-secondary" aria-hidden="true" />;
      default:
        return <Leaf className="h-5 w-5 text-secondary" aria-hidden="true" />;
    }
  };

  return (
    <>
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-6 lg:px-8 focus:outline-none">
        {/* SECTION 1: HERO */}
        <section className="relative pt-10 pb-16 lg:pt-14 lg:pb-24">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 left-1/2 -z-10 h-96 w-full max-w-3xl -translate-x-1/2 rounded-full bg-secondary-container/30 blur-3xl"
          />

          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Hero Left Copy Column */}
            <div className="flex flex-col justify-center lg:col-span-6">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-secondary">
                <CloudCog className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Winter Smog & Urban Air Defense System</span>
              </div>

              <h1
                className="mt-4 font-extrabold tracking-tight text-on-surface text-balance"
                style={{ fontSize: 'clamp(2.25rem, 2.5vw + 1.25rem, 3.75rem)', lineHeight: 1.08 }}
              >
                Breathe Better. Live Smarter.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-on-surface-variant">
                AI-powered environmental intelligence protecting your family and community from
                severe urban air pollution with live Open-Meteo forecasts, deterministic routine
                guidance, indoor air protocols, and sustainable commute planning.
              </p>

              {/* CTA Action Row */}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenWorkspace('profile')}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-secondary px-5 py-3 text-sm font-semibold text-on-secondary shadow-sm transition-colors duration-150 hover:bg-on-secondary-fixed-variant whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{profile ? 'Update Household Profile' : 'Get Started Free'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenWorkspace('overview')}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-outline-variant/60 bg-surface-container-low px-5 py-3 text-sm font-semibold text-on-surface transition-colors duration-150 hover:bg-surface-container whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Compass className="h-4 w-4 text-secondary" aria-hidden="true" />
                  <span>Explore Live Dashboard</span>
                </button>
              </div>

              <p className="mt-6 text-xs font-medium text-on-surface-variant">
                Live Open-Meteo Air Quality & Weather
                <span aria-hidden="true" className="mx-2 text-outline-variant">·</span>
                Deterministic EPA/WHO Rules
                <span aria-hidden="true" className="mx-2 text-outline-variant">·</span>
                Gemini Plan Explainer
              </p>
            </div>

            {/* Hero Right Live Telemetry Card */}
            <div className="flex items-stretch lg:col-span-6">
              <LiveTelemetryCard
                location={location}
                airQuality={airQuality}
                weather={weather}
                profile={profile}
                scale={scale}
                loading={loading}
                error={error}
                onSelectLocation={onSelectLocation}
                onChangeScale={onChangeScale}
                onRefresh={onRefresh}
                onOpenWorkspace={onOpenWorkspace}
              />
            </div>
          </div>
        </section>

        {/* SECTION 2: PROBLEM FRAMING / WINTER SMOG CRISIS */}
        <section id="threat" className="py-14 lg:py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-error">
              The Invisible Crisis
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-on-surface sm:text-3xl text-balance">
              Why Winter Air Threatens Urban Health
            </h2>
            <p className="mt-3 text-base leading-relaxed text-on-surface-variant">
              Colder air traps concentrated micro-pollutants close to the ground, dramatically
              escalating daily exposure without visual warning.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {PROBLEM_CARDS.map((card) => {
              const Icon =
                card.iconName === 'layers'
                  ? Layers
                  : card.iconName === 'home'
                  ? Home
                  : TrafficCone;
              const MetricIcon =
                card.iconName === 'layers'
                  ? TrendingUp
                  : card.iconName === 'home'
                  ? Wind
                  : Footprints;

              return (
                <article
                  key={card.id}
                  className="flex flex-col justify-between rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6"
                >
                  <div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-container-high text-on-surface">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 text-base font-bold text-on-surface">{card.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
                      {card.description}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center gap-2 border-t border-outline-variant/40 pt-4 text-xs font-semibold text-secondary">
                    <MetricIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{card.metric}</span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* SECTION 3: HOW IT WORKS (3-STEP PIPELINE) */}
        <section id="pipeline" className="my-6 rounded-2xl bg-surface-container-low p-8 lg:p-12">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-secondary">
              Operational Pipeline
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-on-surface sm:text-3xl text-balance">
              Three Steps to Total Respiratory Resilience
            </h2>
            <p className="mt-2 text-base text-on-surface-variant">
              Transforming live atmospheric data into transparent daily protection.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
            {PIPELINE_STEPS.map((item) => (
              <div key={item.step} className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-bold text-on-secondary tabular-nums">
                    {item.step}
                  </span>
                  <div className="hidden h-px flex-1 bg-outline-variant/60 md:block" />
                </div>
                <h3 className="text-base font-bold text-on-surface">{item.title}</h3>
                <p className="text-sm leading-relaxed text-on-surface-variant">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 4: FEATURE HIGHLIGHTS BENTO GRID */}
        <section id="features" className="py-14 lg:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-secondary">
                Engineered Features
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-on-surface sm:text-3xl text-balance">
                Precision Urban Defense
              </h2>
              <p className="mt-2 text-base text-on-surface-variant">
                Every module below is live and connected to real atmospheric APIs and server-side
                engines.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenWorkspace('overview')}
              className="text-sm font-semibold text-secondary hover:text-on-secondary-fixed-variant hover:underline underline-offset-4 cursor-pointer"
            >
              Launch Full App
            </button>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {LANDING_FEATURES.map((feature) => (
              <div
                key={feature.id}
                className={`flex flex-col justify-between rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6 transition-colors duration-150 hover:border-secondary/60 ${
                  feature.spanWide ? 'md:col-span-2' : 'md:col-span-1'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-secondary">
                      {feature.kicker}
                    </span>
                    {renderFeatureIcon(feature.id)}
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-on-surface">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
                    {feature.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between gap-4 border-t border-outline-variant/40 pt-4">
                  <span className="text-xs font-medium text-on-surface-variant">
                    {feature.metricPreview}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace(feature.targetTab)}
                    aria-label={`Open ${feature.title} module`}
                    className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-secondary hover:text-on-secondary-fixed-variant hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Open Module</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 5: IMPACT STATISTICS */}
        <section id="impact" className="rounded-2xl bg-surface-container p-8 lg:p-12">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-secondary">
              Engine Architecture
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-on-surface sm:text-3xl text-balance">
              Transparent, Safety-First Design
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {IMPACT_STATS.map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-6 text-center"
              >
                <p className="text-4xl font-extrabold tracking-tight text-on-surface sm:text-5xl tabular-nums">
                  {stat.value}
                </p>
                <p className="mt-2 text-sm font-bold text-secondary">{stat.label}</p>
                <p className="mt-1 text-xs text-on-surface-variant">{stat.context}</p>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 6: ARCHITECTURE & METHODOLOGY GUARANTEES */}
        <section id="validation" className="py-14 lg:py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-secondary">Methodology</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-on-surface sm:text-3xl text-balance">
              Built for Scientific & Safety Reliability
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {TESTIMONIALS.map((item) => (
              <article
                key={item.name}
                className="flex flex-col justify-between rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6"
              >
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-secondary">
                    <BadgeCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Verified System Principle</span>
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-on-surface">{item.quote}</p>
                </div>

                <footer className="mt-6 flex items-center gap-3 border-t border-outline-variant/40 pt-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-container-high text-xs font-bold text-on-surface">
                    {item.initials}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-on-surface">{item.name}</p>
                    <p className="text-xs text-on-surface-variant">{item.role}</p>
                  </div>
                </footer>
              </article>
            ))}
          </div>
        </section>

        {/* CALL TO ACTION BANNER */}
        <section className="pb-16 lg:pb-20">
          <div className="flex flex-col items-center rounded-2xl bg-surface-container-highest p-8 text-center lg:p-12">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-on-secondary shadow-sm">
              <Shield className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-2xl font-bold tracking-tight text-on-surface sm:text-3xl text-balance">
              Shield Your Air Starting Today
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-on-surface-variant">
              Personalize your city, household sensitivity profile, and indoor facilities in under
              two minutes with zero hardware required.
            </p>
            <button
              type="button"
              onClick={() => onOpenWorkspace('profile')}
              className="mt-6 inline-flex items-center justify-center rounded-lg bg-secondary px-6 py-3 text-sm font-semibold text-on-secondary shadow-sm transition-colors duration-150 hover:bg-on-secondary-fixed-variant cursor-pointer"
            >
              Configure Household Profile
            </button>
          </div>
        </section>
      </main>

      {/* SECTION 7: COMPREHENSIVE ACCESSIBLE FOOTER */}
      <footer className="border-t border-outline-variant/50 bg-surface-container-low">
        <div className="mx-auto max-w-6xl px-6 py-12 lg:px-8">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            <div className="md:col-span-4">
              <div className="flex items-center gap-2">
                <AirVent className="h-5 w-5 text-secondary" aria-hidden="true" />
                <span className="text-base font-extrabold tracking-tight text-on-surface">
                  BreatheWise
                </span>
              </div>
              <p className="mt-3 max-w-xs text-xs leading-relaxed text-on-surface-variant">
                Empirical atmospheric intelligence safeguarding urban communities through defensive
                telemetry and adaptive lifestyle guidance.
              </p>
            </div>

            <div className="md:col-span-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface">Platform</h2>
              <ul className="mt-3 space-y-1 text-xs text-on-surface-variant">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace('overview')}
                    className="inline-flex min-h-7 items-center py-0.5 hover:text-secondary hover:underline underline-offset-4 cursor-pointer"
                  >
                    Live Air Dashboard
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace('recommendations')}
                    className="inline-flex min-h-7 items-center py-0.5 hover:text-secondary hover:underline underline-offset-4 cursor-pointer"
                  >
                    Daily Action Plan
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace('indoor')}
                    className="inline-flex min-h-7 items-center py-0.5 hover:text-secondary hover:underline underline-offset-4 cursor-pointer"
                  >
                    Indoor HEPA Protocol
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenDoc(DOC_ARTICLES.api)}
                    className="inline-flex min-h-7 items-center py-0.5 font-medium hover:text-secondary hover:underline underline-offset-4 cursor-pointer"
                  >
                    Developer API Docs
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface">
                Governance
              </h2>
              <ul className="mt-3 space-y-1 text-xs text-on-surface-variant">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenDoc(DOC_ARTICLES.accessibility)}
                    className="inline-flex min-h-7 items-center py-0.5 hover:text-secondary hover:underline underline-offset-4 cursor-pointer"
                  >
                    WCAG 2.1 AA Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenDoc(DOC_ARTICLES.privacy)}
                    className="inline-flex min-h-7 items-center py-0.5 hover:text-secondary hover:underline underline-offset-4 cursor-pointer"
                  >
                    Sensor Data Privacy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenDoc(DOC_ARTICLES.standards)}
                    className="inline-flex min-h-7 items-center py-0.5 hover:text-secondary hover:underline underline-offset-4 cursor-pointer"
                  >
                    Health Advisory Logic
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenDoc(DOC_ARTICLES.contact)}
                    className="inline-flex min-h-7 items-center py-0.5 hover:text-secondary hover:underline underline-offset-4 cursor-pointer"
                  >
                    Civic Partnerships
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4">
              <div className="rounded-xl bg-surface-container p-4">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-on-surface">
                  <BadgeCheck className="h-4 w-4 text-secondary shrink-0" aria-hidden="true" />
                  <span>Live Telemetry Providers</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">
                  Live air-quality, geocoding, and weather feeds powered by Open-Meteo (Copernicus
                  CAMS & global meteorological models). Provider-aware AQI architecture supports
                  adding a verified CPCB adapter.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-outline-variant/40 pt-6 text-xs text-on-surface-variant">
            <div className="flex items-center gap-2">
              <Accessibility className="h-4 w-4 text-secondary shrink-0" aria-hidden="true" />
              <span>Conforms to WCAG 2.1 AA Visual & Keyboard Accessibility Standards</span>
            </div>
            <p>© 2026 BreatheWise · Open-Meteo Telemetry & Deterministic Guidance</p>
          </div>
        </div>
      </footer>
    </>
  );
}
