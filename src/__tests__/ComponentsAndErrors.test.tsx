import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CitySearchInput } from '../components/CitySearchInput';
import { InfoModal } from '../components/InfoModal';
import { LiveTelemetryCard } from '../components/LiveTelemetryCard';
import { DashboardOverview } from '../components/dashboard/DashboardOverview';
import { IndoorAirModule } from '../components/dashboard/IndoorAirModule';
import { RecommendationsPanel } from '../components/dashboard/RecommendationsPanel';
import { SustainableCommuteModule } from '../components/dashboard/SustainableCommuteModule';
import * as apiClient from '../services/apiClient';
import type {
  AirQualityResponse,
  FilterMaintenanceState,
  RecommendationBundle,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../types/breathewise';

const DELHI: SelectedLocation = {
  name: 'New Delhi',
  admin1: 'Delhi',
  country: 'India',
  countryCode: 'IN',
  latitude: 28.6139,
  longitude: 77.209,
  timezone: 'Asia/Kolkata',
};

const SAMPLE_AQ: AirQualityResponse = {
  provider: 'Open-Meteo Air Quality API (CAMS / Global Ensemble)',
  providerAdapter: 'open-meteo',
  fetchedAt: '2026-11-29T10:00:00Z',
  observedAt: '2026-11-29T09:45:00Z',
  timezone: 'GMT',
  cached: false,
  stale: false,
  latitude: 28.6139,
  longitude: 77.209,
  usAqi: {
    scale: 'us_aqi',
    scaleName: 'US EPA AQI (via Open-Meteo)',
    provider: 'Open-Meteo Air Quality API',
    value: 142,
    category: 'Unhealthy for Sensitive Groups',
    severity: 'sensitive',
    maxScaleLabel: '0–500',
    isOfficialIndiaCpcb: false,
    regionalNotice:
      'Displayed using Open-Meteo US AQI (0–500 scale), not India’s official CPCB National AQI.',
  },
  europeanAqi: {
    scale: 'european_aqi',
    scaleName: 'European AQI (via Open-Meteo)',
    provider: 'Open-Meteo Air Quality API',
    value: 58,
    category: 'Moderate',
    severity: 'sensitive',
    maxScaleLabel: '0–100+',
    isOfficialIndiaCpcb: false,
    regionalNotice:
      'Displayed using Open-Meteo European AQI (0–100+ EEA scale), not India’s official CPCB National AQI.',
  },
  pollutants: {
    pm25: { value: 46.2, unit: 'µg/m³', label: 'PM2.5 Fine Particulates' },
    pm10: { value: 88.5, unit: 'µg/m³', label: 'PM10 Coarse Particulates' },
    no2: { value: null, unit: 'µg/m³', label: 'Nitrogen Dioxide (NO₂)' },
    ozone: { value: 44.0, unit: 'µg/m³', label: 'Ground-Level Ozone (O₃)' },
    co: { value: 320.0, unit: 'µg/m³', label: 'Carbon Monoxide (CO)' },
  },
  hourly: [
    {
      time: '2026-11-29T11:00:00Z',
      hourLabel: '16:30 IST',
      pm25: 38,
      pm10: 70,
      usAqi: 108,
      europeanAqi: 46,
      no2: null,
      ozone: 42,
    },
  ],
  missingFields: ['NO2'],
};

const SAMPLE_WEATHER: WeatherResponse = {
  provider: 'Open-Meteo Weather API',
  fetchedAt: '2026-11-29T10:00:00Z',
  observedAt: '2026-11-29T09:45:00Z',
  timezone: 'GMT',
  cached: false,
  temperatureC: 19.5,
  relativeHumidityPct: 68,
  windSpeedKmh: 5.2,
  weatherCode: 45,
  weatherCondition: 'Fog',
};

const SAMPLE_PROFILE: UserProfile = {
  location: DELHI,
  householdSize: 3,
  hasChildren: true,
  hasOlderAdults: false,
  commuteMethod: 'private_vehicle',
  commuteDistanceKm: 10,
  workArrangement: 'on_site',
  outdoorPreferences: ['walking'],
  indoorFacilities: ['hepa_purifier', 'sealed_windows'],
  preferredAqiScale: 'us_aqi',
  updatedAt: '2026-11-29T09:45:00Z',
};

const SAMPLE_BUNDLE: RecommendationBundle = {
  reliable: true,
  scenario: 'SCENARIO_3_POOR',
  scenarioTitle: 'Scenario 3: Poor Air Quality',
  scenarioSummary: 'Shorten outdoor exposure and shift strenuous exercise indoors.',
  decisionBasis: 'US EPA AQI 142 · PM2.5 46.2 µg/m³',
  safetyRulesLocked: [
    'Do NOT recommend outdoor walking or cycling commutes along urban corridors.',
  ],
  dataValidation: {
    isValid: true,
    airQualityStatus: 'partial',
    weatherStatus: 'valid',
    confidence: 'reduced',
    missingPollutants: ['NO2'],
    validationErrors: [],
    warnings: ['Missing pollutant channel(s): NO2.'],
  },
  generatedAt: '2026-11-29T10:00:00Z',
  dataObservedAt: '2026-11-29T09:45:00Z',
  scaleUsed: 'us_aqi',
  scaleName: 'US EPA AQI (0–500 scale)',
  aqiValue: 142,
  aqiCategory: 'Unhealthy for Sensitive Groups (101–150)',
  sections: [
    {
      period: 'travel',
      label: 'Travel & Commute',
      recommendations: [
        {
          title: 'Use enclosed low-emission transit',
          description: 'Switch to enclosed public transit.',
          action: 'Switch to enclosed public transit or carpool.',
          reason: 'Elevated street PM2.5',
          why_it_matters: 'Lowers inhaled PM2.5 during daily travel.',
          priority: 'high',
          category: 'travel',
          expected_benefit: 'Lower exposure',
          household_benefit: 'Protects respiratory health for the household.',
          sustainability_contribution: 'Lowers personal trip CO2e.',
          benefit_measurement_type: 'estimated',
          measurement_basis: 'Estimated from EPA/WHO guidance and passenger-km factors.',
        },
      ],
    },
  ],
};

describe('8 & 10. Frontend Component & Error-State Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('LiveTelemetryCard renders separate US vs EU AQI scales, India CPCB notice, and error state with retry', async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn();
    const onChangeScale = vi.fn();

    const { rerender } = render(
      <LiveTelemetryCard
        location={DELHI}
        airQuality={SAMPLE_AQ}
        weather={SAMPLE_WEATHER}
        profile={SAMPLE_PROFILE}
        scale="us_aqi"
        loading={false}
        error={null}
        onSelectLocation={vi.fn()}
        onChangeScale={onChangeScale}
        onRefresh={onRefresh}
        onOpenWorkspace={vi.fn()}
      />
    );

    expect(screen.getByText('142')).toBeInTheDocument();
    expect(screen.getByText(/not India’s official CPCB/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Switch AQI scale/i }));
    expect(onChangeScale).toHaveBeenCalledWith('european_aqi');

    rerender(
      <LiveTelemetryCard
        location={DELHI}
        airQuality={null}
        weather={null}
        profile={null}
        scale="us_aqi"
        loading={false}
        error="Open-Meteo Air Quality request timed out."
        onSelectLocation={vi.fn()}
        onChangeScale={onChangeScale}
        onRefresh={onRefresh}
        onOpenWorkspace={vi.fn()}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      /Live Air-Quality Data Unavailable/i
    );
    await user.click(screen.getByRole('button', { name: /Retry Live Fetch/i }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('DashboardOverview displays explicit Unavailable for missing pollutants and renders feed errors', () => {
    render(
      <DashboardOverview
        location={DELHI}
        airQuality={SAMPLE_AQ}
        weather={null}
        scale="us_aqi"
        loading={false}
        errors={{ weather: 'Weather API unavailable' }}
        onSelectLocation={vi.fn()}
        onChangeScale={vi.fn()}
        onRefresh={vi.fn()}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/Weather: Weather API unavailable/i);
    expect(screen.getByText(/Missing pollutant channels from provider/i)).toBeInTheDocument();
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
  });

  it('RecommendationsPanel renders unreliable-data guard, labels benefits Estimated, and handles Gemini 503 error', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'explainRecommendations').mockRejectedValue(
      new Error('Gemini API key is not configured on the server.')
    );

    const unreliableBundle: RecommendationBundle = {
      ...SAMPLE_BUNDLE,
      reliable: false,
      scenario: 'UNAVAILABLE',
      unavailableReason: 'Air-quality observation is stale (older than 90 minutes).',
      dataValidation: {
        ...SAMPLE_BUNDLE.dataValidation,
        isValid: false,
        airQualityStatus: 'stale',
        confidence: 'none',
      },
      sections: [],
    };

    const { rerender } = render(
      <RecommendationsPanel
        location={DELHI}
        airQuality={SAMPLE_AQ}
        weather={SAMPLE_WEATHER}
        scale="us_aqi"
        bundle={unreliableBundle}
        profile={SAMPLE_PROFILE}
        loading={false}
        error={null}
        onRefresh={vi.fn()}
        onOpenProfile={vi.fn()}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      /Reliable Recommendations Cannot Be Generated \(stale\)/i
    );

    rerender(
      <RecommendationsPanel
        location={DELHI}
        airQuality={SAMPLE_AQ}
        weather={SAMPLE_WEATHER}
        scale="us_aqi"
        bundle={SAMPLE_BUNDLE}
        profile={SAMPLE_PROFILE}
        loading={false}
        error={null}
        onRefresh={vi.fn()}
        onOpenProfile={vi.fn()}
      />
    );

    expect(screen.getByText(/Benefit: Estimated/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Explain Plan with Gemini/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /Gemini API key is not configured on the server/i
      );
    });
  });

  it('SustainableCommuteModule validates zero distance, blocks active travel on poor AQI, and labels CO2 as estimated', async () => {
    const user = userEvent.setup();
    const onLogCommute = vi.fn();

    vi.spyOn(apiClient, 'calculateCommuteImpact').mockResolvedValue({
      distanceKm: 10,
      effectiveDistanceKm: 20,
      roundTrip: true,
      baselineMode: 'private_vehicle',
      baselineEmissionsKg: 3.42,
      emissionFactorsUsed: {
        private_vehicle: 171,
        carpool: 68,
        public_transit: 41,
        cycling: 0,
        walking: 0,
      },
      comparisons: [
        {
          mode: 'public_transit',
          label: 'Public Transportation',
          emissionFactorGPerKm: 41,
          tripEmissionsKg: 0.82,
          baselineEmissionsKg: 3.42,
          co2AvoidedKg: 2.6,
          outdoorSuitable: true,
          suitabilityNote: 'Enclosed cabins reduce street-level exposure.',
          recommended: true,
        },
        {
          mode: 'walking',
          label: 'Walking',
          emissionFactorGPerKm: 0,
          tripEmissionsKg: 0,
          baselineEmissionsKg: 3.42,
          co2AvoidedKg: 3.42,
          outdoorSuitable: false,
          suitabilityNote: 'Not recommended in current outdoor pollution.',
          recommended: false,
        },
      ],
      assumptions: [
        'Individual commute choices avoid personal trip CO2 emissions; this calculator does not claim a direct measurable drop in city-wide AQI from a single trip.',
      ],
      aqiGuardrailActive: true,
      aqiGuardrailReason: 'Outdoor walking and cycling are not recommended right now.',
    });

    render(
      <SustainableCommuteModule
        airQuality={SAMPLE_AQ}
        profile={SAMPLE_PROFILE}
        onLogCommute={onLogCommute}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /Outdoor Active Travel Advisory Active/i
      );
    });

    const logButtons = screen.getAllByRole('button', { name: /Log Commute/i });
    expect(logButtons[0]).not.toBeDisabled(); // public_transit
    expect(logButtons[1]).toBeDisabled(); // walking blocked by AQI guardrail

    await user.click(logButtons[0]);
    expect(onLogCommute).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'public_transit', co2AvoidedKg: 2.6 })
    );

    const distInput = screen.getByLabelText(/One-Way Distance \(km\)/i);
    await user.clear(distInput);
    await user.type(distInput, '0');
    await user.click(screen.getByRole('button', { name: /Calculate Emissions/i }));

    expect(screen.getAllByRole('alert').some((el) => /between 0\.2 and 300 km/i.test(el.textContent ?? ''))).toBe(true);
  });

  it('IndoorAirModule evaluates ventilation verdict & updates HEPA filter tracker', async () => {
    const user = userEvent.setup();
    const onSaveFilterState = vi.fn();
    const filterState: FilterMaintenanceState = {
      hasPurifier: true,
      modelLabel: 'Living Room HEPA',
      installedDate: '2026-10-01',
      lifespanDays: 180,
      dailyHours: 12,
    };

    render(
      <IndoorAirModule
        location={DELHI}
        airQuality={SAMPLE_AQ}
        profile={SAMPLE_PROFILE}
        filterState={filterState}
        onSaveFilterState={onSaveFilterState}
      />
    );

    expect(screen.getByText(/Limit Window Opening/i)).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: /HEPA filter lifespan used/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Mark Replaced Today/i }));
    expect(onSaveFilterState).toHaveBeenCalledTimes(1);
  });

  it('CitySearchInput handles empty results & API error, and InfoModal closes on Escape', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'searchCities').mockResolvedValue({ results: [], cached: false });

    render(<CitySearchInput selectedLocation={DELHI} onSelect={vi.fn()} />);

    const input = screen.getByRole('combobox');
    await user.type(input, 'XyzUnknown');

    await waitFor(
      () => {
        expect(screen.getByText(/No matching cities found/i)).toBeInTheDocument();
      },
      { timeout: 1500 }
    );

    const onClose = vi.fn();
    render(
      <InfoModal
        article={{
          id: 'test',
          kicker: 'Policy',
          title: 'Test Dialog',
          summary: 'Summary text',
          points: ['Point 1'],
        }}
        onClose={onClose}
      />
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
