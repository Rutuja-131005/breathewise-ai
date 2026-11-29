import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type {
  AirQualityResponse,
  AqiScale,
  ChatRequest,
  ChatResponse,
  RecommendationBundle,
  RecommendationExplanationResponse,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../../src/types/breathewise.js';
import { generateDeterministicRecommendations } from './recommendationService.js';

const MODEL_NAME = 'gemini-4-hydrogen';

const CHAT_SYSTEM_INSTRUCTION = `You are the BreatheWise Urban Air Quality Assistant.
You explain outputs from the BreatheWise deterministic rule-based decision engine in clear, everyday language.

STRICT NON-NEGOTIABLE SAFETY & ACCURACY RULES:
1. NEVER override, soften, or contradict the LOCKED RULE-BASED DECISION SCENARIO or SAFETY RULES provided in context.
2. NEVER diagnose medical conditions, prescribe medication, or provide clinical medical advice. Always recommend consulting a qualified healthcare professional for individual medical concerns or symptoms.
3. NEVER guarantee that any outdoor activity is 100% safe.
4. NEVER fabricate or guess live AQI readings, pollutant levels, or weather values. Only cite verified numbers present in the context block. If live data is unavailable, stale, or invalid, explicitly state that confident guidance cannot be generated from current data.
5. NEVER present AI-generated text as verified sensor data. Always cite the exact AQI scale used (US EPA AQI 0–500 or European EEA AQI 0–100+ — never call Open-Meteo AQI "India CPCB AQI").
6. When explaining any recommendation, clarify what action to take, why it matters, how it benefits the household, how it may support environmental sustainability, and whether the benefit is estimated rather than directly measured.
7. Do NOT make unsupported claims about indoor plants removing harmful pollutants, and do NOT claim an individual trip directly reduces city-wide measured AQI by a specific number.
8. Keep responses concise (under ~230 words unless the user asks for deeper detail), structured, and practical.
9. SCOPE BOUNDARY: If the user asks a question unrelated to air quality, weather, indoor air protection, respiratory precautions, or sustainable commuting, politely explain that you are focused on BreatheWise urban air-quality and sustainability guidance, and offer a relevant air-quality question you can help with instead.`;

const EXPLAINER_SYSTEM_INSTRUCTION = `You are the BreatheWise Decision Explainer.
Your sole role is to translate the provided deterministic rule-based recommendation output into a clear, human-friendly brief for the household.

HARD CONSTRAINTS:
1. You MUST strictly adhere to the LOCKED SCENARIO and LOCKED SAFETY RULES provided below. Do NOT override, downgrade, or contradict them.
2. NEVER invent new AQI values, pollutant readings, or weather facts not present in the input.
3. NEVER diagnose medical conditions or guarantee outdoor safety.
4. Clearly distinguish directly measured inputs (from Open-Meteo) from estimated household/sustainability benefits.
5. Structure your explanation in 4 concise short paragraphs or bullet sections covering:
   - What today's scenario and measurements mean in plain language (naming the exact AQI scale)
   - Top priority actions for this household today
   - How these steps protect the household and contribute to sustainability (noting estimated vs directly measured benefits)
   - Any data warnings (missing pollutants, weather conflicts, or clinical precaution reminder) if present.`;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.'
    );
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function handleGeminiError(err: unknown): never {
  const rawMessage = err instanceof Error ? err.message : 'Unknown Gemini API error';
  const status = (err as { status?: number })?.status;

  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    const rateErr = new Error(
      'Gemini API quota or rate limit was reached. Please wait briefly or check your API billing tier in Settings > Secrets.'
    );
    (rateErr as Error & { statusCode?: number }).statusCode = 429;
    throw rateErr;
  }

  if (
    status === 401 ||
    status === 403 ||
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('PERMISSION_DENIED')
  ) {
    const authErr = new Error(
      'Gemini API authentication failed. Please verify your GEMINI_API_KEY in Settings > Secrets.'
    );
    (authErr as Error & { statusCode?: number }).statusCode = 502;
    throw authErr;
  }

  const upstreamErr = new Error(
    'Unable to generate a Gemini explanation right now. Please try again in a moment.'
  );
  (upstreamErr as Error & { statusCode?: number }).statusCode = 502;
  throw upstreamErr;
}

function buildContextBlock(
  context: {
    location: SelectedLocation | null;
    airQuality: AirQualityResponse | null;
    weather: WeatherResponse | null;
    profile: UserProfile | null;
    preferredScale: AqiScale;
  },
  decisionBundle: RecommendationBundle
): string {
  const { location, airQuality, weather, profile } = context;
  const lines: string[] = ['--- LOCKED RULE-BASED DECISION LAYER OUTPUT ---'];

  lines.push(`Reliable Data: ${decisionBundle.reliable ? 'YES' : 'NO'}`);
  lines.push(`Locked Scenario: ${decisionBundle.scenario} (${decisionBundle.scenarioTitle})`);
  lines.push(`Scale Used: ${decisionBundle.scaleName}`);
  lines.push(`AQI Reading & Category: ${decisionBundle.aqiValue ?? 'Unavailable'} (${decisionBundle.aqiCategory})`);
  lines.push(`Decision Basis: ${decisionBundle.decisionBasis}`);
  lines.push(`Locked Safety Rules (MUST NOT BE OVERRIDDEN):`);
  for (const rule of decisionBundle.safetyRulesLocked) {
    lines.push(`- ${rule}`);
  }

  if (!decisionBundle.reliable && decisionBundle.unavailableReason) {
    lines.push(`Unavailability Reason: ${decisionBundle.unavailableReason}`);
  }

  if (decisionBundle.dataValidation.warnings.length > 0) {
    lines.push(`Data Validation Warnings: ${decisionBundle.dataValidation.warnings.join(' | ')}`);
  }

  lines.push('--- LIVE ENVIRONMENTAL & HOUSEHOLD CONTEXT ---');
  if (location) {
    lines.push(
      `City: ${location.name}${location.admin1 ? `, ${location.admin1}` : ''}, ${location.country} (${location.countryCode || 'N/A'})`
    );
  }

  if (airQuality) {
    lines.push(`Provider: ${airQuality.provider} | Observed (UTC): ${airQuality.observedAt ?? 'Unknown'}`);
    lines.push(
      `Pollutants: PM2.5=${airQuality.pollutants.pm25.value ?? 'Missing'} µg/m³, PM10=${airQuality.pollutants.pm10.value ?? 'Missing'} µg/m³, NO2=${airQuality.pollutants.no2.value ?? 'Missing'} µg/m³, O3=${airQuality.pollutants.ozone.value ?? 'Missing'} µg/m³, CO=${airQuality.pollutants.co.value ?? 'Missing'} µg/m³`
    );
  }

  if (weather && decisionBundle.dataValidation.weatherStatus === 'valid') {
    lines.push(
      `Weather (${weather.provider}): ${weather.weatherCondition}, ${weather.temperatureC ?? 'N/A'}°C, RH=${weather.relativeHumidityPct ?? 'N/A'}%, Wind=${weather.windSpeedKmh ?? 'N/A'} km/h`
    );
  } else {
    lines.push(`Weather Status: ${decisionBundle.dataValidation.weatherStatus} (do not rely on weather modifiers)`);
  }

  if (profile) {
    lines.push(
      `Household: size=${profile.householdSize}, children=${profile.hasChildren ? 'Yes' : 'No'}, olderAdults=${profile.hasOlderAdults ? 'Yes' : 'No'}, commute=${profile.commuteMethod} (${profile.commuteDistanceKm} km), work=${profile.workArrangement}, outdoor=${profile.outdoorPreferences.join(', ') || 'None'}, indoorFacilities=${profile.indoorFacilities.join(', ') || 'None'}`
    );
  } else {
    lines.push('Household Profile: Not configured yet');
  }

  if (decisionBundle.sections.length > 0) {
    lines.push('--- RULE-ENGINE RECOMMENDATIONS ---');
    for (const sec of decisionBundle.sections) {
      for (const rec of sec.recommendations) {
        lines.push(
          `[${sec.label} | ${rec.priority.toUpperCase()} | ${rec.category}] ${rec.title}: Action="${rec.action}" | Why="${rec.why_it_matters}" | Household="${rec.household_benefit}" | Sustainability="${rec.sustainability_contribution}" | Type=${rec.benefit_measurement_type}`
        );
      }
    }
  }

  lines.push('--- END CONTEXT ---');
  return lines.join('\n');
}

/**
 * Always executes the deterministic rule-based decision engine BEFORE calling Gemini
 * so Gemini explains locked safety decisions and never overrides them.
 */
export async function generateGroundedChatReply(
  req: ChatRequest
): Promise<ChatResponse> {
  const ai = getGeminiClient();

  // Execute rule-based decision layer FIRST
  const decisionBundle = generateDeterministicRecommendations({
    airQuality: req.context.airQuality,
    weather: req.context.weather,
    profile: req.context.profile,
    preferredScale: req.context.preferredScale,
  });

  const contextBlock = buildContextBlock(req.context, decisionBundle);

  const historyLines = req.history
    .slice(-8)
    .map((msg) => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`)
    .join('\n');

  const prompt = [
    contextBlock,
    historyLines ? `\nRecent Conversation:\n${historyLines}` : '',
    `\nCurrent User Question:\n${req.message}`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        systemInstruction: CHAT_SYSTEM_INSTRUCTION,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
      },
    });

    const reply = response.text?.trim();
    if (!reply) {
      throw new Error('Gemini returned an empty response. Please try asking again.');
    }

    return {
      reply,
      model: MODEL_NAME,
      generatedAt: new Date().toISOString(),
      groundedWithLiveData: decisionBundle.reliable,
      decisionScenario: decisionBundle.scenario,
    };
  } catch (err: unknown) {
    handleGeminiError(err);
  }
}

/**
 * Natural-language explainer for a deterministic RecommendationBundle.
 * Refuses to invoke Gemini for confident advice if data validation failed.
 */
export async function explainRecommendationBundleWithGemini(input: {
  location: SelectedLocation | null;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  profile: UserProfile | null;
  preferredScale: AqiScale;
}): Promise<RecommendationExplanationResponse> {
  // Always compute fresh deterministic decision bundle server-side so client cannot tamper with rules
  const decisionBundle = generateDeterministicRecommendations({
    airQuality: input.airQuality,
    weather: input.weather,
    profile: input.profile,
    preferredScale: input.preferredScale,
  });

  if (!decisionBundle.reliable) {
    return {
      explanation: `Confident natural-language recommendations cannot be generated right now. ${
        decisionBundle.unavailableReason ??
        'Verified live air-quality measurements are unavailable or stale.'
      } Please refresh live data before planning outdoor activity.`,
      model: 'deterministic-guard',
      scenario: decisionBundle.scenario,
      scenarioTitle: decisionBundle.scenarioTitle,
      safetyRulesEnforced: decisionBundle.safetyRulesLocked,
      generatedAt: new Date().toISOString(),
    };
  }

  const ai = getGeminiClient();
  const contextBlock = buildContextBlock(input, decisionBundle);

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `${contextBlock}\n\nProvide a clear, plain-language explanation of the locked decision scenario and key recommendations above for this household. Do not override any safety rule.`,
      config: {
        systemInstruction: EXPLAINER_SYSTEM_INSTRUCTION,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
      },
    });

    const explanation = response.text?.trim();
    if (!explanation) {
      throw new Error('Gemini returned an empty explanation.');
    }

    return {
      explanation,
      model: MODEL_NAME,
      scenario: decisionBundle.scenario,
      scenarioTitle: decisionBundle.scenarioTitle,
      safetyRulesEnforced: decisionBundle.safetyRulesLocked,
      generatedAt: new Date().toISOString(),
    };
  } catch (err: unknown) {
    handleGeminiError(err);
  }
}
