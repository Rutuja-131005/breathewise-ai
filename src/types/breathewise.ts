export type AqiScale = 'us_aqi' | 'european_aqi';

export type CommuteMethod =
  | 'private_vehicle'
  | 'public_transit'
  | 'carpool'
  | 'cycling'
  | 'walking'
  | 'remote';

export type WorkArrangement = 'on_site' | 'hybrid' | 'remote';

export type OutdoorActivity =
  | 'jogging'
  | 'walking'
  | 'cycling'
  | 'kids_outdoor_play'
  | 'gardening';

export type IndoorFacility =
  | 'hepa_purifier'
  | 'kitchen_exhaust'
  | 'ac_recirculation'
  | 'cross_ventilation'
  | 'sealed_windows';

export interface SelectedLocation {
  name: string;
  admin1?: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

export interface UserProfile {
  location: SelectedLocation;
  householdSize: number;
  hasChildren: boolean;
  hasOlderAdults: boolean;
  commuteMethod: CommuteMethod;
  commuteDistanceKm: number;
  workArrangement: WorkArrangement;
  outdoorPreferences: OutdoorActivity[];
  indoorFacilities: IndoorFacility[];
  preferredAqiScale: AqiScale;
  updatedAt: string;
}

export interface PollutantReading {
  value: number | null;
  unit: string;
  label: string;
}

export interface AqiScaleInterpretation {
  scale: AqiScale;
  scaleName: string;
  provider: string;
  value: number | null;
  category: string;
  severity:
    | 'good'
    | 'moderate'
    | 'sensitive'
    | 'unhealthy'
    | 'very_unhealthy'
    | 'hazardous'
    | 'unavailable';
  maxScaleLabel: string;
  isOfficialIndiaCpcb: false;
  regionalNotice?: string;
}

export interface HourlyAirQualityPoint {
  time: string;
  hourLabel: string;
  pm25: number | null;
  pm10: number | null;
  usAqi: number | null;
  europeanAqi: number | null;
  no2: number | null;
  ozone: number | null;
}

export interface AirQualityResponse {
  provider: string;
  providerAdapter: 'open-meteo' | 'cpcb-adapter-ready';
  fetchedAt: string;
  observedAt: string | null;
  timezone: string;
  cached: boolean;
  stale: boolean;
  latitude: number;
  longitude: number;
  usAqi: AqiScaleInterpretation;
  europeanAqi: AqiScaleInterpretation;
  pollutants: {
    pm25: PollutantReading;
    pm10: PollutantReading;
    no2: PollutantReading;
    ozone: PollutantReading;
    co: PollutantReading;
  };
  hourly: HourlyAirQualityPoint[];
  missingFields: string[];
}

export interface WeatherResponse {
  provider: string;
  fetchedAt: string;
  observedAt: string | null;
  timezone: string;
  cached: boolean;
  temperatureC: number | null;
  relativeHumidityPct: number | null;
  windSpeedKmh: number | null;
  weatherCode: number | null;
  weatherCondition: string;
}

export interface EnvironmentBundle {
  location: SelectedLocation;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  errors: {
    airQuality?: string;
    weather?: string;
  };
}

export type DecisionScenarioId =
  | 'SCENARIO_1_GOOD'
  | 'SCENARIO_2_MODERATE'
  | 'SCENARIO_3_POOR'
  | 'SCENARIO_4_SEVERE'
  | 'UNAVAILABLE';

export type BenefitMeasurementType = 'estimated' | 'directly_measured';

export type RecommendationPriority = 'high' | 'medium' | 'low';
export type RecommendationCategory = 'indoor' | 'travel' | 'health' | 'sustainability';

export interface Recommendation {
  title: string;
  description: string;
  action: string;
  reason: string;
  why_it_matters: string;
  priority: RecommendationPriority;
  category: RecommendationCategory;
  expected_benefit: string;
  household_benefit: string;
  sustainability_contribution: string;
  benefit_measurement_type: BenefitMeasurementType;
  measurement_basis: string;
}

export interface RecommendationSection {
  period: 'morning' | 'travel' | 'outdoor' | 'indoor' | 'evening';
  label: string;
  recommendations: Recommendation[];
}

export interface DataValidationReport {
  isValid: boolean;
  airQualityStatus: 'valid' | 'partial' | 'stale' | 'invalid' | 'unavailable';
  weatherStatus: 'valid' | 'conflicting' | 'unavailable';
  confidence: 'high' | 'reduced' | 'none';
  missingPollutants: string[];
  validationErrors: string[];
  warnings: string[];
}

export interface RecommendationBundle {
  reliable: boolean;
  unavailableReason?: string;
  scenario: DecisionScenarioId;
  scenarioTitle: string;
  scenarioSummary: string;
  decisionBasis: string;
  safetyRulesLocked: string[];
  dataValidation: DataValidationReport;
  generatedAt: string;
  dataObservedAt: string | null;
  scaleUsed: AqiScale;
  scaleName: string;
  aqiValue: number | null;
  aqiCategory: string;
  sections: RecommendationSection[];
}

export interface RecommendationExplanationResponse {
  explanation: string;
  model: string;
  scenario: DecisionScenarioId;
  scenarioTitle: string;
  safetyRulesEnforced: string[];
  generatedAt: string;
}

export interface EmissionFactors {
  private_vehicle: number; // g CO2e / km
  public_transit: number;
  carpool: number;
  cycling: number;
  walking: number;
}

export interface CommuteModeComparison {
  mode: Exclude<CommuteMethod, 'remote'>;
  label: string;
  emissionFactorGPerKm: number;
  tripEmissionsKg: number;
  baselineEmissionsKg: number;
  co2AvoidedKg: number;
  outdoorSuitable: boolean;
  suitabilityNote: string;
  recommended: boolean;
}

export interface CommuteCalculationRequest {
  distanceKm: number;
  roundTrip: boolean;
  baselineMode: Exclude<CommuteMethod, 'remote'>;
  emissionFactors?: Partial<EmissionFactors>;
  airQualityContext?: {
    usAqi: number | null;
    pm25: number | null;
    observedAt: string | null;
  };
}

export interface CommuteCalculationResult {
  distanceKm: number;
  effectiveDistanceKm: number;
  roundTrip: boolean;
  baselineMode: Exclude<CommuteMethod, 'remote'>;
  baselineEmissionsKg: number;
  emissionFactorsUsed: EmissionFactors;
  comparisons: CommuteModeComparison[];
  assumptions: string[];
  aqiGuardrailActive: boolean;
  aqiGuardrailReason?: string;
}

export interface ImpactRecord {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string;
  type: 'commute' | 'daily_choice';
  label: string;
  mode?: Exclude<CommuteMethod, 'remote'> | 'remote';
  distanceKm?: number;
  co2AvoidedKg: number;
  notes?: string;
}

export interface FilterMaintenanceState {
  hasPurifier: boolean;
  modelLabel: string;
  installedDate: string; // YYYY-MM-DD
  lifespanDays: number;
  dailyHours: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface ChatRequest {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  context: {
    location: SelectedLocation | null;
    airQuality: AirQualityResponse | null;
    weather: WeatherResponse | null;
    profile: UserProfile | null;
    preferredScale: AqiScale;
  };
}

export interface ChatResponse {
  reply: string;
  model: string;
  generatedAt: string;
  groundedWithLiveData: boolean;
  decisionScenario?: DecisionScenarioId;
}
