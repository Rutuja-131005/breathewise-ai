export interface DocArticle {
  id: string;
  kicker: string;
  title: string;
  summary: string;
  points: string[];
}

export const PROBLEM_CARDS = [
  {
    id: 'inversion',
    title: 'The Inversion Effect',
    description:
      'Shallow winter boundary layers and calm surface winds trap vehicle exhaust and fine PM2.5 close to ground-level breathing zones.',
    metric: 'WHO 24h PM2.5 guideline: 15 µg/m³',
    iconName: 'layers' as const,
  },
  {
    id: 'indoor',
    title: 'Hidden Indoor Exposure',
    description:
      'Sealed winter windows combine infiltrating outdoor particulates with cooking NO₂ and aerosols unless vented or filtered.',
    metric: 'Targets source control + True HEPA',
    iconName: 'home' as const,
  },
  {
    id: 'commute',
    title: 'Commute Pollution Spikes',
    description:
      'Active walking or cycling along busy corridors raises breathing rate during smog spikes, increasing inhaled particulate dose.',
    metric: 'Active guardrail at US AQI ≥ 101',
    iconName: 'traffic' as const,
  },
];

export const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Hyperlocal Sensing',
    description:
      'Live Open-Meteo Air Quality, Weather, and Geocoding feeds surface PM2.5, PM10, NO₂, O₃, CO, and meteorological dispersion in real time.',
  },
  {
    step: '02',
    title: 'Deterministic & Gemini AI Guidance',
    description:
      'Validated EPA/WHO threshold rules generate your daily plan while a grounded Gemini explainer summarizes trade-offs in plain language.',
  },
  {
    step: '03',
    title: 'Actionable Protection & Tracking',
    description:
      'Follow facility-aware indoor HEPA protocols, compare commute emissions safely, and persist your weekly sustainability progress.',
  },
];

export const IMPACT_STATS = [
  {
    value: '4',
    label: 'Deterministic Severity Scenarios',
    context: 'Scale-specific US EPA (0–500) and European EEA (0–100+) classification',
  },
  {
    value: '90 min',
    label: 'Strict Observation Freshness Gate',
    context: 'Refuses confident advice on stale, missing, or conflicting telemetry',
  },
  {
    value: '5 Modes',
    label: 'Transparent Commute CO₂e Accounting',
    context: 'DEFRA/IEA passenger-km factors with live outdoor AQI safety guardrails',
  },
];

export const TESTIMONIALS = [
  {
    initials: 'DE',
    name: 'Deterministic-First Safety Layer',
    role: 'Server-Side Rule Engine · recommendationService.ts',
    quote:
      'Air-quality thresholds, pollutant escalations, and weather consistency checks execute deterministically on the server before Gemini generates any plain-language explanation.',
  },
  {
    initials: 'PT',
    name: 'Provider & Scale Transparency',
    role: 'Open-Meteo CAMS Telemetry · airQualityService.ts',
    quote:
      'Every reading distinguishes directly measured/modeled Open-Meteo feeds from estimated household impacts and explicitly labels US AQI vs. European AQI—never mislabeled as India CPCB AQI.',
  },
];

export const DOC_ARTICLES: Record<string, DocArticle> = {
  api: {
    id: 'api',
    kicker: 'Developer Platform',
    title: 'BreatheWise API & Provider-Aware AQI Architecture',
    summary:
      'Server-side Express endpoints harmonize Open-Meteo Air Quality, Weather, and Geocoding feeds while preserving strict AQI scale attribution.',
    points: [
      'GET /api/geocode & GET /api/environment with bounded TTL caching, request coalescing, and 8s upstream timeouts',
      'Explicitly separates Open-Meteo US EPA AQI (0–500) and European AQI (0–100+) — never mislabeled as India CPCB AQI',
      'Adapter interface (AirQualityProviderAdapter) ready to plug in a verified official CPCB data feed later',
    ],
  },
  accessibility: {
    id: 'accessibility',
    kicker: 'Accessibility Compliance',
    title: 'WCAG 2.1 AA Visual & Keyboard Accessibility Policy',
    summary:
      'Environmental health alerts must remain legible and operable for every resident regardless of visual acuity, motor ability, or color perception.',
    points: [
      'High-contrast typography and metric numerals on light surface containers',
      'Semantic status never relies on color alone — every AQI tier pairs explicit text severity labels and icons',
      'Keyboard navigation, visible focus outlines, modal focus trapping, and reduced-motion media query compliance',
    ],
  },
  privacy: {
    id: 'privacy',
    kicker: 'Data Governance',
    title: 'Sensor Data & Household Privacy Architecture',
    summary:
      'BreatheWise minimizes personal data collection: no exact home addresses, names, or unnecessary personal details are requested.',
    points: [
      'Household profile, HEPA filter reminder, and impact history persist locally in your browser',
      'City-level coordinates are sent to Open-Meteo solely to fetch public environmental feeds',
      'Gemini API credentials stay strictly server-side and are never exposed to the browser',
    ],
  },
  standards: {
    id: 'standards',
    kicker: 'Clinical Methodology',
    title: 'Deterministic Health Advisory Logic',
    summary:
      'Daily recommendations use transparent, deterministic thresholds rather than LLM-invented medical rules.',
    points: [
      'Refuses to fabricate recommendations if live air-quality readings are missing or stale (> 90 minutes old)',
      'Blocks recommending walking or cycling when live US AQI >= 101 or PM2.5 >= 35.5 µg/m³',
      'Gemini explainer never diagnoses medical conditions and recommends consulting clinicians for individual health concerns',
    ],
  },
  contact: {
    id: 'contact',
    kicker: 'Civic Extensibility',
    title: 'Regional Monitoring & Transit Factor Extensibility',
    summary:
      'Designed to expand with verified regional monitoring networks and localized municipal transit emission factors.',
    points: [
      'Pluggable AirQualityProviderAdapter contract for regional regulatory feeds',
      'Transparent CO₂e commute emission factors configurable per city transit fleet',
      'Zero hardware lock-in for residential indoor HEPA guidance',
    ],
  },
};
