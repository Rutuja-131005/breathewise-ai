# BreatheWise – Urban Air Quality Assistant

BreatheWise is a full-stack urban air-quality intelligence and respiratory protection web application. It combines live multi-pollutant and meteorological telemetry from Open-Meteo with a deterministic, scale-aware EPA/WHO decision engine, a facility-aware indoor air protocol, a sustainable commute emissions calculator, and a grounded Google Gemini assistant.

---

## 1. Project Overview

BreatheWise translates raw air-quality and weather measurements into clear, household-specific daily guidance without relying on an LLM to invent safety thresholds. A Node.js/Express backend fetches and caches live environmental telemetry, validates data integrity before running a deterministic rule engine, and optionally passes the locked decision context to Google Gemini (`@google/genai`) for plain-language explanations and Q&A.

The React + TypeScript frontend provides a public overview landing page with a live city telemetry card and a 7-module interactive workspace (`Live Air & Weather`, `Daily Plan`, `Indoor Air`, `Commute Planner`, `Impact Dashboard`, `Gemini Assistant`, and `Household Profile`).

---

## 2. Selected Challenge Vertical

**Urban Environmental Health & Sustainable Living — Winter Smog & Urban Air Defense**

BreatheWise addresses seasonal urban smog episodes, thermal inversions, indoor particulate accumulation, and high-exposure daily commuting by pairing personal respiratory exposure reduction with measurable low-emission travel choices.

---

## 3. Problem Statement

Urban residents face compounding air-quality challenges that standard AQI widgets fail to address:

- **Atmospheric Inversion Traps:** Cold winter air caps warmer surface layers, concentrating `PM2.5`, `PM10`, and traffic `NO₂` at breathing height.
- **Hidden Indoor Buildup:** Sealing windows against outdoor smog traps indoor cooking `PM2.5`, `NO₂`, and aerosols inside the home.
- **Commute Exposure vs. Emissions Trade-offs:** Active travel (walking or cycling) lowers tailpipe emissions but increases inhaled pollutant dose during high-AQI episodes.
- **Scale Confusion & Unreliable AI Advice:** Users and generic chatbots frequently conflate US EPA AQI (`0–500`) with European EEA AQI (`0–100+`), mislabel global models as local regulatory indices (such as India CPCB AQI), or generate confident advice from stale, incomplete, or fabricated readings.

---

## 4. Proposed Solution

BreatheWise enforces a **deterministic-first, safety-locked architecture**:

1. **Live Telemetry Ingestion:** Server-side Express services retrieve current pollutants, 24-hour hourly forecasts, weather conditions, and city coordinates from Open-Meteo with bounded timeouts and TTL caching.
2. **Strict Data Validation Gate:** Before generating guidance, the backend checks numeric bounds, missing pollutant channels, observation staleness (`> 90 minutes`), future clock skew (`> 30 minutes`), and meteorological contradictions. Unreliable feeds explicitly block confident recommendations rather than falling back to guessed values.
3. **Deterministic Decision Engine:** Classifies conditions into four severity scenarios (`SCENARIO_1_GOOD` through `SCENARIO_4_SEVERE`) using explicit, scale-specific breakpoints and tailors advice across five daily time windows for the user's household profile.
4. **Grounded AI Layer:** Google Gemini receives the locked scenario, safety directives, verified readings, and deterministic recommendations as system-constrained context, ensuring natural-language explanations and chat replies never contradict safety rules or fabricate measurements.

---

## 5. Key Features

- **Live Air Quality & Weather Dashboard** (`src/components/LiveTelemetryCard.tsx`, `src/components/dashboard/DashboardOverview.tsx`):
  - Displays live `PM2.5`, `PM10`, `NO₂`, `O₃`, and `CO` concentrations (`µg/m³`), US EPA AQI (`0–500`), European AQI (`0–100+`), temperature, relative humidity, wind speed, WMO weather condition, and a wind-dispersion note.
  - Interactive 24-hour Recharts area chart (`src/components/charts/AirQualityForecastChart.tsx`) toggling between AQI and `PM2.5` with a sensitive-threshold reference line.
- **Global City Search & Quick Presets** (`src/components/CitySearchInput.tsx`):
  - Debounced Open-Meteo city search plus instant presets for New Delhi, Mumbai, Bengaluru, London, and New York.
- **Context-Aware Daily Action Plan** (`src/components/dashboard/RecommendationsPanel.tsx`):
  - Produces structured guidance across `Morning`, `Travel & Commute`, `Outdoor Activities`, `Indoor Environment`, and `Evening & Sleep`.
  - Every recommendation includes five structured fields (`action`, `why_it_matters`, `household_benefit`, `sustainability_contribution`, `measurement_basis`) and a `benefit_measurement_type` tag (`estimated` vs. `directly_measured`).
- **Privacy-First Household Onboarding** (`src/components/forms/OnboardingProfileForm.tsx`):
  - Captures city, preferred AQI scale, household size (`1–20`), children/older-adult vulnerability flags, commute mode, one-way commute distance (`0–250 km`), work arrangement (`on_site`, `hybrid`, `remote`), outdoor activity preferences, and indoor facilities—stored locally in `localStorage` without collecting names, emails, or street addresses.
- **Facility-Aware Indoor Air Module & HEPA Tracker** (`src/components/dashboard/IndoorAirModule.tsx`):
  - Computes a live outdoor-to-indoor ventilation verdict, identifies the cleanest 24-hour forecast window when outdoor pollution is elevated, tailors cooking exhaust and dust-control steps, includes an evidence note contrasting houseplants with mechanical True HEPA (`H13`) filtration, and persists a HEPA filter replacement reminder.
- **Sustainable Commute Planner** (`src/components/dashboard/SustainableCommuteModule.tsx`):
  - Compares `Private Vehicle`, `Carpooling`, `Public Transportation`, `Cycling`, and `Walking` across customizable `g CO₂e/km` factors and automatically blocks recommending/logging walking and cycling when `US AQI >= 101` or `PM2.5 >= 35.5 µg/m³`.
- **Environmental Impact Dashboard** (`src/components/dashboard/EnvironmentalImpactModule.tsx`, `src/components/charts/ImpactProgressChart.tsx`):
  - Logs sustainable commutes and quick daily choices to browser `localStorage`, tracks 7-day and cumulative `CO₂e` avoided, and renders a 7-day Recharts bar chart.
- **Grounded Gemini AI Assistant & Plan Explainer** (`src/components/chat/GeminiChatPanel.tsx`, `server/services/geminiService.ts`):
  - Provides starter prompts, multi-turn chat (up to the last 10 messages), and on-demand plain-language briefings of the daily plan.

---

## 6. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19 (`19.0.1`), TypeScript (`7.0.2`), Vite (`8.3.0`), Tailwind CSS v4 (`@tailwindcss/vite`, `tailwindcss`), Lucide React (`0.546.0`), Recharts (`3.11.2`) |
| **Backend** | Node.js (`>= 22`, ESM), Express (`4.21.2`), `tsx` (`4.21.0`), `dotenv` (`17.2.3`) |
| **AI Integration** | `@google/genai` (`3.6.1`) using model `gemini-4-hydrogen` |
| **External APIs** | Open-Meteo Air Quality API, Open-Meteo Weather Forecast API, Open-Meteo Geocoding API |
| **Caching & Persistence** | In-memory `TtlCache` (`server/utils/cache.ts`); browser `localStorage` (`src/services/storageService.ts`) |
| **Testing** | Node.js built-in test runner (`node:test`, `node:assert/strict`) executed via `tsx --test` |

---

## 7. System Architecture

A single Express server (`server.ts`) mounts the `/api` router (`server/routes/api.ts`) and serves the frontend (Vite middleware in development; built static assets from `dist/` in production).

```text
breathewise-ai/
├── index.html                          # SPA root HTML, fonts, and metadata
├── package.json                        # Dependencies and npm scripts
├── package-lock.json                   # Locked npm dependency tree
├── server.ts                           # Express entry point & Vite/static SPA host
├── tsconfig.json                       # TypeScript compiler configuration
├── vite.config.ts                      # Vite + React + Tailwind v4 configuration
├── .env.example                        # Environment variable placeholders
├── .gitignore                          # Excludes node_modules, dist, .env, logs
├── server/
│   ├── middleware/
│   │   └── rateLimit.ts                # Sliding-window in-memory IP rate limiter
│   ├── routes/
│   │   └── api.ts                      # REST endpoints (/health, /geocode, /environment, etc.)
│   ├── services/
│   │   ├── airQualityService.ts        # Open-Meteo AQ adapter & US/EU AQI interpreters
│   │   ├── environmentalImpactService.ts # Commute CO2e calculator & AQI guardrail
│   │   ├── geminiService.ts            # Grounded Gemini chat & deterministic plan explainer
│   │   ├── geocodingService.ts         # Open-Meteo city search with 60-min TTL cache
│   │   ├── recommendationService.ts    # Input validator, weather checks, 4-scenario rule engine
│   │   ├── weatherService.ts           # Open-Meteo weather client & WMO code mapping
│   │   └── __tests__/
│   │       ├── qaAudit.test.ts         # QA regression tests (validation, personas, commute math)
│   │       └── recommendationService.test.ts # Decision engine & validation unit tests
│   └── utils/
│       ├── cache.ts                    # Bounded in-memory TtlCache
│       └── validation.ts               # Sanitization, strict bounds, profile & fetch helpers
└── src/
    ├── App.tsx                         # Top-level view state, telemetry & profile orchestration
    ├── index.css                       # Tailwind v4 theme tokens, focus & reduced-motion rules
    ├── main.tsx                        # React 19 root mount
    ├── components/
    │   ├── CitySearchInput.tsx         # Debounced geocoding search + preset city pills
    │   ├── InfoModal.tsx               # Accessible documentation/policy modal
    │   ├── LiveTelemetryCard.tsx       # Hero live AQI, pollutant & weather card
    │   ├── Navbar.tsx                  # Sticky responsive navigation bar
    │   ├── charts/
    │   │   ├── AirQualityForecastChart.tsx # 24h Recharts AreaChart (AQI / PM2.5)
    │   │   └── ImpactProgressChart.tsx # 7-day Recharts BarChart (CO2e avoided)
    │   ├── chat/
    │   │   └── GeminiChatPanel.tsx     # Grounded Gemini Q&A chat UI
    │   ├── dashboard/
    │   │   ├── DashboardOverview.tsx   # Telemetry, weather dispersion & multi-pollutant grid
    │   │   ├── EnvironmentalImpactModule.tsx # Quick logger, weekly KPIs & history table
    │   │   ├── IndoorAirModule.tsx     # Ventilation verdict, HEPA guidance & filter tracker
    │   │   ├── RecommendationsPanel.tsx # 5-period daily plan & Gemini explainer trigger
    │   │   └── SustainableCommuteModule.tsx # 5-mode commute CO2e comparison & logging
    │   └── forms/
    │       └── OnboardingProfileForm.tsx # Household profile configuration form
    ├── data/
    │   └── breathewiseData.ts          # Landing copy, problem cards & governance modal articles
    ├── pages/
    │   ├── LandingPage.tsx             # Overview landing page
    │   └── WorkspacePage.tsx           # 7-tab interactive workspace shell
    ├── services/
    │   ├── apiClient.ts                # Typed fetch wrapper with AbortController timeouts
    │   └── storageService.ts           # localStorage persistence & preset cities
    └── types/
        └── breathewise.ts              # Shared frontend/backend TypeScript contracts
```

### Backend REST Endpoints (`server/routes/api.ts`)

| Method & Path | Rate Limit | Purpose |
| :--- | :--- | :--- |
| `GET /api/health` | None | Returns service status, upstream provider names, and whether `GEMINI_API_KEY` is configured (boolean only). |
| `GET /api/geocode?q=` | 60 req/min | Searches cities via Open-Meteo Geocoding (`>= 2` chars). |
| `GET /api/environment` | 60 req/min | Fetches live air quality and weather concurrently (`Promise.allSettled`) for `lat`, `lon`, and optional `refresh=true`. |
| `POST /api/recommendations` | 60 req/min | Runs `generateDeterministicRecommendations` over validated environmental and household profile inputs. |
| `POST /api/recommendations/explain` | 20 req/min | Recomputes the deterministic plan server-side and generates a Gemini plain-language brief (if reliable). |
| `POST /api/commute/calculate` | 60 req/min | Computes 5-mode commute emissions and live AQI suitability guardrails. |
| `POST /api/chat` | 20 req/min | Executes the deterministic engine first and returns a grounded Gemini reply. |

---

## 8. Application Workflow

1. **Initial Load:** `App.tsx` loads any saved `UserProfile`, `SelectedLocation` (defaulting to New Delhi), `ImpactRecord[]`, and `FilterMaintenanceState` from `localStorage`, then requests `GET /api/environment` for the active location.
2. **Hero & Dashboard Telemetry:** `LiveTelemetryCard` and `DashboardOverview` display live AQI (US or European scale), pollutant concentrations, weather dispersion context, and the 24-hour forecast.
3. **Automatic Rule Evaluation:** Once environment data finishes loading (or when the user changes scale or updates their profile), `App.tsx` calls `POST /api/recommendations` to generate the five-period daily plan.
4. **Profile Personalization:** Submitting `OnboardingProfileForm` validates inputs client-side, persists the profile to `localStorage`, updates the active city and AQI scale, and redirects to the `Daily Plan` tab.
5. **Indoor & Commute Actions:**
   - `IndoorAirModule` evaluates outdoor `US AQI`/`PM2.5` thresholds against `indoorFacilities` and saves HEPA filter replacement state to `localStorage`.
   - `SustainableCommuteModule` calls `POST /api/commute/calculate` and lets users log eligible trips into `ImpactRecord[]` (visualized in `EnvironmentalImpactModule`).
6. **Grounded AI Guidance:** Clicking **Explain Plan with Gemini** or sending a message in `GeminiChatPanel` posts live context to `/api/recommendations/explain` or `/api/chat`, where the server re-runs the deterministic decision engine before calling Gemini.

---

## 9. Recommendation Engine Logic

Implemented in `server/services/recommendationService.ts` across three deterministic stages:

### Stage 1: Input & Weather Integrity Validation (`validateEnvironmentalInputs`, `evaluateWeatherConsistency`)
- **Strict Bounds:** Rejects `US AQI` or `European AQI` outside `0–500`, negative concentrations, or physically implausible pollutant values (`PM2.5 > 2000`, `PM10 > 3000`, `NO₂ > 2000`, `O₃ > 1500`, `CO > 100000` µg/m³).
- **Freshness Gate:** Marks observations older than `90 minutes` (`MAX_DATA_AGE_MS`) or more than `30 minutes` in the future (`MAX_FUTURE_SKEW_MS`) as `stale`/`invalid`.
- **Fail-Closed Behavior:** When air-quality data is unavailable, stale, or invalid—or when both the active AQI index and `PM2.5`/`PM10` are missing—the engine returns `reliable: false`, `scenario: 'UNAVAILABLE'`, and an empty `sections` array rather than fabricating advice.
- **Weather Consistency:** Checks temperature (`-80` to `60 °C`), humidity (`0–100%`), wind speed (`0–250 km/h`), snowfall WMO codes (`71–77, 85–86`) above `12 °C`, freezing precipitation codes (`56, 57, 66, 67`) above `10 °C`, clear-sky code `0` contradicting storm/rain/fog text, and AQ/weather timestamp drift `> 6 hours`. Conflicting or missing weather drops `confidence` to `'reduced'` and omits weather modifiers cleanly.

### Stage 2: Scale-Aware Scenario Classification (`classifyDecisionScenario`)
Numeric AQI scales are **never** treated as interchangeable:
- **US EPA AQI (`0–500`):** `0–50` → `SCENARIO_1_GOOD`, `51–100` → `SCENARIO_2_MODERATE`, `101–150` → `SCENARIO_3_POOR`, `151–500` → `SCENARIO_4_SEVERE`.
- **European EEA AQI (`0–100+`):** `0–20` → `SCENARIO_1_GOOD`, `21–40` → `SCENARIO_2_MODERATE`, `41–60` → `SCENARIO_3_POOR`, `> 60` → `SCENARIO_4_SEVERE`.
- **Pollutant Escalation (`escalateTo`):** Even if the headline index is lower, individual pollutants escalate the scenario monotonically (`SCENARIO_RANK`) at:
  - `PM2.5`: `>= 12.1` (Moderate), `>= 35.5` (Poor), `>= 55.5 µg/m³` (Severe)
  - `PM10`: `>= 55` (Moderate), `>= 155` (Poor), `>= 255 µg/m³` (Severe)
  - `NO₂`: `>= 100` (Poor), `>= 200 µg/m³` (Severe, WHO 1-hour guideline)
  - `O₃`: `>= 180` (Poor), `>= 240 µg/m³` (Severe)

### Stage 3: Context-Aware Generation (`generateDeterministicRecommendations`)
Tailors recommendations across `morning`, `travel`, `outdoor`, `indoor`, and `evening` using:
- Validated meteorological flags (`windSpeed < 7 km/h` stagnant air; `humidity >= 80%` or WMO fog codes `45`/`48`).
- Household vulnerability (`hasChildren`, `hasOlderAdults`, `householdSize`).
- Work/commute profile (`commuteMethod`, `commuteDistanceKm`, `workArrangement`).
- Household equipment (`hepa_purifier`, `kitchen_exhaust`, `ac_recirculation`, `cross_ventilation`).
- Cleanest upcoming forecast hour from `airQuality.hourly`.

---

## 10. AI Integration

Implemented in `server/services/geminiService.ts` using `@google/genai` (`GoogleGenAI`) with `MODEL_NAME = 'gemini-4-hydrogen'` and `thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }`.

- **Rule-First Grounding:** Both `generateGroundedChatReply` and `explainRecommendationBundleWithGemini` invoke `generateDeterministicRecommendations()` on the server *before* constructing the prompt.
- **Locked Context Injection:** `buildContextBlock()` serializes the locked scenario ID, exact AQI scale name and category, `safetyRulesLocked`, data-validation warnings, pollutant readings, validated weather (omitted if `conflicting`), household profile, and deterministic recommendations.
- **System Guardrails:** `CHAT_SYSTEM_INSTRUCTION` and `EXPLAINER_SYSTEM_INSTRUCTION` prohibit overriding locked safety rules, fabricating readings, diagnosing medical conditions, guaranteeing 100% outdoor safety, claiming potted plants remove pollutants, or claiming a single trip measurably lowers city-wide AQI.
- **Unreliable Data Short-Circuit:** If `decisionBundle.reliable === false`, `/api/recommendations/explain` returns a deterministic refusal message (`model: 'deterministic-guard'`) without calling the Gemini API.
- **Graceful Degradation:** If `GEMINI_API_KEY` is missing or left as a placeholder, deterministic forecasts, daily plans, indoor guidance, and commute calculations remain fully functional while AI endpoints return HTTP `503`.

---

## 11. API Integrations and Data Sources

| Source | Endpoint | Data Retrieved | Caching & Attribution |
| :--- | :--- | :--- | :--- |
| **Open-Meteo Air Quality API** | `https://air-quality-api.open-meteo.com/v1/air-quality` | Current & 48h hourly `pm2_5`, `pm10`, `nitrogen_dioxide`, `ozone`, `carbon_monoxide`, `us_aqi`, `european_aqi` (`timezone=GMT`) | 10-minute in-memory `TtlCache` (max 200 entries); slices next 24 UTC hours |
| **Open-Meteo Weather API** | `https://api.open-meteo.com/v1/forecast` | Current `temperature_2m`, `relative_humidity_2m`, `wind_speed_10m`, `weather_code` (`timezone=GMT`) | 10-minute in-memory `TtlCache` (max 200 entries); mapped via WMO labels |
| **Open-Meteo Geocoding API** | `https://geocoding-api.open-meteo.com/v1/search` | Top 8 matching cities with `latitude`, `longitude`, `admin1`, `country_code`, `timezone` | 60-minute in-memory `TtlCache` (max 300 entries) |
| **Google Gemini API** | `@google/genai` SDK (`gemini-4-hydrogen`) | Grounded explanation briefs & conversational Q&A | Server-side only; rate-limited to 20 req/min per client |

**Regional AQI Transparency (`AirQualityProviderAdapter`):** `server/services/airQualityService.ts` defines an `AirQualityProviderAdapter` contract (`'open-meteo' | 'cpcb-adapter-ready'`) so a verified official India CPCB feed can be plugged in later. Currently, when an Indian city (`countryCode === 'IN'`) is selected, the UI explicitly discloses that values come from Open-Meteo's US AQI or European AQI—not India's official CPCB National AQI.

---

## 12. Environmental Impact Calculation

Implemented in `server/services/environmentalImpactService.ts`:

### Emission Factors (`DEFAULT_EMISSION_FACTORS`, `g CO₂e / passenger-km`)
Based on DEFRA / UK DESNZ & IEA passenger transport averages (customizable in the UI between `0` and `1000 g/km`):
- `private_vehicle`: `171`
- `carpool`: `68`
- `public_transit`: `41`
- `cycling`: `0`
- `walking`: `0`

### Formulas
- $\text{effective\_distance\_km} = \text{roundTrip} ? \text{distanceKm} \times 2 : \text{distanceKm}$
- $\text{trip\_emissions\_kg} = \frac{\text{effective\_distance\_km} \times \text{emission\_factor}}{1000}$
- $\text{co2\_avoided\_kg} = \max\left(0,\; \text{baseline\_emissions\_kg} - \text{trip\_emissions\_kg}\right)$

### Live AQI Safety Guardrail
- Activates when `usAqi >= 101` or `pm25 >= 35.5 µg/m³`.
- Marks `walking` and `cycling` as `outdoorSuitable: false`, disables logging them in `SustainableCommuteModule.tsx`, and recommends the lowest-emission eligible enclosed mode (applying distance practicality filters of `<= 4 km` for walking and `<= 18 km` for cycling when air quality is suitable).
- Calculations explicitly state they estimate personal trip `CO₂e` avoided and do not claim a directly measured city-wide AQI reduction.

---

## 13. Installation Instructions

**Prerequisites:**
- Node.js `>= 22.0.0` (tested on Node `v22.17.0`)
- npm `>= 10`

**Steps:**
```bash
git clone <your-repository-url>
cd breathewise-ai
npm install
```

---

## 14. Environment Variables

Copy `.env.example` to `.env` before running locally if you want to enable the Gemini AI assistant:

```bash
cp .env.example .env
```

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Optional (required for AI endpoints) | — | Server-side Google Gemini API key used by `server/services/geminiService.ts`. If omitted, deterministic air-quality, weather, daily plan, indoor, and commute features still operate. |
| `PORT` | Optional | `3000` | Port on which the Express server listens (`0.0.0.0:$PORT`). |
| `NODE_ENV` | Optional | `development` | Set to `production` to serve prebuilt static files from `dist/` instead of Vite dev middleware. |

---

## 15. Running Locally

### Development Mode (Express + Vite HMR)
```bash
npm run dev
```
Open `http://localhost:3000`.

### Production Build & Run
```bash
npm run build
```
Then start with `NODE_ENV=production`:
- **macOS / Linux:**
  ```bash
  NODE_ENV=production npm start
  ```
- **Windows (PowerShell):**
  ```powershell
  $env:NODE_ENV="production"; npm start
  ```

### Type Checking
```bash
npm run lint
```

---

## 16. Testing

Run the automated backend test suite:

```bash
npm test
```

This executes `tsx --test server/services/__tests__/*.test.ts`, covering:
- **`server/services/__tests__/recommendationService.test.ts`:**
  - Scenarios 1–4 (`SCENARIO_1_GOOD` through `SCENARIO_4_SEVERE`) and 5-part impact field completeness.
  - Scale non-interchangeability (verifying numeric value `52` maps to Moderate on US EPA AQI vs. Poor/Scenario 3 on European AQI).
  - Rejection of invalid AQI (`< 0` / `> 500`) and stale observations (`> 90 minutes`).
  - Partial-pollutant detection (`confidence: 'reduced'`) and conflicting/unavailable weather degradation (e.g., snowfall code at `32 °C`).
- **`server/services/__tests__/qaAudit.test.ts`:**
  - Strict profile & coordinate validation (`validateUserProfile`, `parseLatitude`, `parseLongitude`, `parseBoundedNumber`).
  - Persona-specific wording checks (older-adult-only households do not receive child-specific directives; remote profiles receive local-errand guidance).
  - Commute `CO₂e` calculation verification, missing-AQ warnings, and absence of city-wide AQI reduction claims.

> **Note:** Automated tests currently cover backend services and validation utilities. There is no automated browser/UI test suite configured in the repository.

---

## 17. Security Considerations

**Implemented Protections:**
- **Server-Side Secret Isolation:** `GEMINI_API_KEY` is read exclusively in `server/services/geminiService.ts` and `server/routes/api.ts`; `vite.config.ts` does not expose environment secrets to the client bundle, and `/api/health` returns only a boolean status.
- **HTTP Hardening:** `server.ts` disables `x-powered-by`, enforces a `64kb` JSON body limit, and sets `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.
- **Input Sanitization & Validation:** `server/utils/validation.ts` strips control characters, enforces strict string length caps, bounds numeric inputs, validates household profiles, and bounds upstream fetch calls to `8000 ms` via `AbortController`.
- **Rate Limiting:** `server/middleware/rateLimit.ts` restricts standard `/api/*` endpoints to `60 req/min` and Gemini AI endpoints (`/api/chat`, `/api/recommendations/explain`) to `20 req/min`.
- **Data Minimization:** No PII (names, emails, street addresses) is collected or stored server-side.

**Operational Caveats:**
- Rate limiting is in-memory per process and inspects `req.headers['x-forwarded-for']` directly; if deployed without a trusted reverse proxy stripping spoofed headers, clients could forge `X-Forwarded-For`.
- AI endpoints are unauthenticated and protected solely by IP rate limiting; deploy behind authentication or tighter gateway quotas if exposing publicly at scale.
- `POST /api/recommendations`, `/api/recommendations/explain`, and `/api/chat` accept client-submitted `airQuality`/`weather` JSON snapshots, which are re-validated server-side for bounds, staleness, and weather consistency before use.

---

## 18. Accessibility

- **Keyboard Focus & Reduced Motion (`src/index.css`):** Global `:focus-visible` outlines (`2px solid` secondary teal) on interactive controls and `@media (prefers-reduced-motion: reduce)` overrides.
- **Non-Color-Only Semantics:** Severity badges in `LiveTelemetryCard.tsx`, `DashboardOverview.tsx`, and `RecommendationsPanel.tsx` pair status icons (`CheckCircle2`, `ShieldAlert`, `AlertTriangle`) with explicit text labels (`Good`, `Moderate`, `Unhealthy`, etc.) and `tabular-nums` alignment.
- **ARIA & Semantic Landmarks:** Uses `<header>`, `<main>`, `<nav>` (`aria-label`), `<footer>`, `<dl>` definition lists, `aria-current="page"`, `aria-expanded`, `aria-busy`, `role="alert"`, `role="status"`, `role="listbox"`/`"option"` (`CitySearchInput.tsx`), and `role="dialog"` with `aria-modal="true"` and `Escape`-key dismissal (`InfoModal.tsx`).

---

## 19. Assumptions and Limitations

- **No Backend Database:** User profiles, selected locations, HEPA filter reminders, and impact history exist only in browser `localStorage`; clearing site data or switching browsers resets them.
- **Modeled vs. Regulatory Sensor Data:** Open-Meteo provides Copernicus CAMS / global ensemble modeled air-quality feeds rather than ground regulatory station feeds (e.g., official India CPCB AQI is not connected; the `AirQualityProviderAdapter` interface is provided as a future extension point).
- **Estimated Benefits:** Household health benefits and indoor air improvements are deterministic estimates derived from EPA/WHO guidance—not direct measurements from physical in-home IoT air monitors.
- **Illustrative Landing-Page Showcase Content:** The aggregate impact statistics (`IMPACT_STATS`) and clinician/resident quotes (`TESTIMONIALS`) in `src/data/breathewiseData.ts` are static illustrative landing-page content and are separate from the live `localStorage`-backed Impact Dashboard.
- **Single-Instance In-Memory Caches:** `TtlCache` and rate-limit buckets reside in process memory and reset on server restart.
- **Chart Time Labels:** 24-hour forecast labels in `AirQualityForecastChart.tsx` display in `UTC`.

---

## 20. Future Scope

- Implement a verified regional regulatory `AirQualityProviderAdapter` (such as an official India CPCB or US AirNow data source) alongside Open-Meteo.
- Harden rate limiting (`req.ip` behind trusted proxy configuration) and add optional authentication / quota controls for public Gemini deployments.
- Add optional encrypted cloud sync for multi-device household profiles and impact history.
- Convert 24-hour forecast timestamps to the selected city's local timezone in chart labels.
- Add end-to-end UI and accessibility regression tests (e.g., Playwright + axe-core) alongside the existing backend unit test suite.
