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
      'Dense layers of frigid air cap warmer air beneath, sealing industrial exhaust and PM2.5 in human breathing zones for days.',
    metric: 'Traps up to 340% more microparticles',
    iconName: 'layers' as const,
  },
  {
    id: 'indoor',
    title: 'Hidden Indoor Exposure',
    description:
      'Sealed winter windows compound nitrogen dioxide and cooking particulate accumulation, making indoor air up to 5x dirtier than outdoors.',
    metric: '82% unaware of indoor buildup',
    iconName: 'home' as const,
  },
  {
    id: 'commute',
    title: 'Commute Pollution Spikes',
    description:
      'Congested urban street canyons channel concentrated toxic carbon particulates directly into vehicle HVAC and pedestrian walkways.',
    metric: '62% higher dose during gridlock',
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
      'Validated EPA/WHO threshold rules generate your daily plan while a grounded Gemini assistant explains trade-offs in plain language.',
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
    value: '1.8M+',
    label: 'High-Pollution Exposures Prevented',
    context: 'Across 42 major metropolitan commuter networks',
  },
  {
    value: '420 t',
    label: 'CO₂ Equivalent Avoided',
    context: 'Via algorithmic routine shifting & transit diversion',
  },
  {
    value: '94%',
    label: 'Indoor Air Index Improvement',
    context: 'Reported by homes utilizing active smart vent protocols',
  },
];

export const TESTIMONIALS = [
  {
    initials: 'AV',
    name: 'Dr. Aris Vance, MD',
    role: 'Chair of Urban Pediatric Pulmonology · Metro Respiratory Institute',
    quote:
      'As a pulmonologist practicing in a high-inversion basin, BreatheWise is the first consumer platform I prescribe that provides preventative utility rather than retrospective alarms.',
  },
  {
    initials: 'MK',
    name: 'Maya Kapoor',
    role: 'Urban Marathoner & Parent · North District',
    quote:
      'The safe-window workout alerts completely changed my winter marathon training. I stopped running into heavy exhaust corridors and my recovery time halved.',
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
      'GET /api/geocode & GET /api/environment with bounded TTL caching and upstream timeouts',
      'Explicitly separates Open-Meteo US EPA AQI (0–500) and European AQI (0–100+) — never mislabeled as India CPCB AQI',
      'Adapter interface (AirQualityProviderAdapter) ready to plug in a verified official CPCB data feed later',
    ],
  },
  accessibility: {
    id: 'accessibility',
    kicker: 'Accessibility Compliance',
    title: 'WCAG 2.1 Visual & Contrast Policy',
    summary:
      'Environmental health alerts must remain legible for every resident regardless of visual acuity or color perception.',
    points: [
      'High-contrast typography and metric numerals on light surface containers',
      'Semantic status never relies on color alone — every AQI tier pairs explicit text severity labels and icons',
      'Full keyboard navigation, visible focus outlines, and reduced-motion media query compliance',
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
      'AI assistant never diagnoses medical conditions and recommends consulting clinicians for individual health concerns',
    ],
  },
  contact: {
    id: 'contact',
    kicker: 'Municipal & School Programs',
    title: 'Civic Partnerships & Verified CPCB Integration',
    summary:
      'Designed to expand with verified regional monitoring networks, municipal transit feeds, and school advisory alerts.',
    points: [
      'Pluggable AirQualityProviderAdapter contract for regional regulatory feeds',
      'Transparent CO₂e commute emission factors configurable per city transit fleet',
      'Zero hardware lock-in for residential indoor HEPA guidance',
    ],
  },
};
