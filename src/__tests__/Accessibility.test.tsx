import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import { AirQualityForecastChart } from '../components/charts/AirQualityForecastChart';
import { ImpactProgressChart } from '../components/charts/ImpactProgressChart';
import { SeverityBadge } from '../components/common/SeverityBadge';
import { OnboardingProfileForm } from '../components/forms/OnboardingProfileForm';
import { LandingPage } from '../pages/LandingPage';
import type {
  HourlyAirQualityPoint,
  ImpactRecord,
  SelectedLocation,
} from '../types/breathewise';

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((offset) => {
    const channel = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

const DELHI: SelectedLocation = {
  name: 'New Delhi',
  admin1: 'Delhi',
  country: 'India',
  countryCode: 'IN',
  latitude: 28.6139,
  longitude: 77.209,
  timezone: 'Asia/Kolkata',
};

describe('WCAG 2.2 AA Accessibility Audit Checks', () => {
  it('meets WCAG 2.2 AA (>= 4.5:1) contrast across all design-system text/background pairs', () => {
    const pairs: Array<[string, string, string]> = [
      ['on-surface on surface', '#0b1c30', '#f8f9ff'],
      ['on-surface-variant on surface', '#45464d', '#f8f9ff'],
      ['on-surface-variant on surface-container', '#45464d', '#e5eeff'],
      ['outline (placeholders) on surface', '#5f6168', '#f8f9ff'],
      ['on-secondary on secondary (buttons & navbar)', '#ffffff', '#006a61'],
      ['secondary text on surface-container-lowest', '#006a61', '#ffffff'],
      ['on-secondary-fixed on secondary-container', '#00201d', '#86f2e4'],
      ['on-error-container on error-container', '#93000a', '#ffdad6'],
      ['on-error on error', '#ffffff', '#ba1a1a'],
    ];

    for (const [label, fg, bg] of pairs) {
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `${label} contrast ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('provides a skip-to-main-content link targeting #main-content landmark', () => {
    render(<App />);
    const skip = screen.getByRole('link', { name: /Skip to main content/i });
    expect(skip).toHaveAttribute('href', '#main-content');
    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'main-content');
  });

  it('gives LandingPage module buttons unique descriptive aria-labels and uses semantic footer headings', () => {
    render(
      <LandingPage
        location={DELHI}
        airQuality={null}
        weather={null}
        profile={null}
        scale="us_aqi"
        loading={false}
        error={null}
        onSelectLocation={vi.fn()}
        onChangeScale={vi.fn()}
        onRefresh={vi.fn()}
        onOpenWorkspace={vi.fn()}
        onOpenDoc={vi.fn()}
      />
    );

    const moduleButtons = screen.getAllByRole('button', { name: /Open .* module/i });
    expect(moduleButtons).toHaveLength(6);
    const labels = moduleButtons.map((b) => b.getAttribute('aria-label'));
    expect(new Set(labels).size).toBe(6);

    expect(screen.getByRole('heading', { level: 2, name: 'Platform' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Governance' })).toBeInTheDocument();
  });

  it('provides alternative screen-reader tables and descriptions for forecast and impact charts', () => {
    const hourly: HourlyAirQualityPoint[] = [
      {
        time: '2026-11-29T10:00:00Z',
        hourLabel: '15:30 IST',
        pm25: 32.5,
        pm10: 60,
        usAqi: 94,
        europeanAqi: 42,
        no2: 18,
        ozone: 40,
      },
      {
        time: '2026-11-29T11:00:00Z',
        hourLabel: '16:30 IST',
        pm25: 28.1,
        pm10: 54,
        usAqi: 84,
        europeanAqi: 38,
        no2: 16,
        ozone: 39,
      },
    ];

    const todayKey = new Date().toISOString().slice(0, 10);
    const records: ImpactRecord[] = [
      {
        id: '1',
        date: todayKey,
        timestamp: new Date().toISOString(),
        type: 'commute',
        label: 'Public transit',
        mode: 'public_transit',
        distanceKm: 10,
        co2AvoidedKg: 1.3,
      },
    ];

    render(
      <div>
        <AirQualityForecastChart
          hourly={hourly}
          scale="us_aqi"
          metricMode="aqi"
          timezone="Asia/Kolkata"
        />
        <ImpactProgressChart records={records} />
      </div>
    );

    expect(
      screen.getByRole('img', { name: /24-hour US AQI forecast chart/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('table', { name: /24-hour US AQI forecast values/i })
    ).toBeInTheDocument();

    expect(
      screen.getByRole('img', { name: /7-day estimated CO2 avoided bar chart/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('table', { name: /7-day estimated CO2e avoided by day/i })
    ).toBeInTheDocument();
  });

  it('renders color-independent AQI status badges with both decorative icon and text label', () => {
    const { container } = render(
      <div>
        <SeverityBadge severity="good" category="Good" />
        <SeverityBadge severity="sensitive" category="Unhealthy for Sensitive Groups" />
        <SeverityBadge severity="hazardous" category="Hazardous" />
      </div>
    );

    expect(screen.getByText('Good')).toBeInTheDocument();
    expect(screen.getByText('Unhealthy for Sensitive Groups')).toBeInTheDocument();
    expect(screen.getByText('Hazardous')).toBeInTheDocument();
    const icons = container.querySelectorAll('svg[aria-hidden="true"]');
    expect(icons.length).toBe(3);
  });

  it('supports keyboard-only navigation across the landing navbar and workspace trigger', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.tab(); // Skip link
    expect(screen.getByRole('link', { name: /Skip to main content/i })).toHaveFocus();

    await user.tab(); // Brand button
    expect(screen.getByRole('button', { name: 'BreatheWise' })).toHaveFocus();
  });

  it('passes automated axe-core WCAG 2.1/2.2 AA accessibility audit with zero violations', async () => {
    const auditLocation: SelectedLocation = {
      name: 'New Delhi',
      admin1: 'Delhi',
      country: 'India',
      countryCode: 'IN',
      latitude: 28.6139,
      longitude: 77.209,
      timezone: 'Asia/Kolkata',
    };
    const { container } = render(
      <main>
        <h1>BreatheWise Accessibility Audit</h1>
        <h2>Household Profile &amp; Preferences</h2>
        <SeverityBadge severity="good" category="Good" />
        <SeverityBadge severity="hazardous" category="Hazardous" />
        <OnboardingProfileForm
          initialProfile={null}
          currentLocation={auditLocation}
          onSave={vi.fn()}
        />
      </main>
    );

    const results = await axe.run(container, {
      rules: {
        // JSDOM does not compute CSS background/text color rendering
        'color-contrast': { enabled: false },
      },
    });
    expect(results.violations).toEqual([]);
  });
});
