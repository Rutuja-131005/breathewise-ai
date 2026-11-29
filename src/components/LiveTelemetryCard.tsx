import {
  AlertTriangle,
  ArrowUpRight,
  Baby,
  CheckCircle2,
  CloudSun,
  Info,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Users,
  Wind,
} from 'lucide-react';
import { PRESET_CITIES } from '../services/storageService';
import type {
  AirQualityResponse,
  AqiScale,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../types/breathewise';

interface LiveTelemetryCardProps {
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
}

export function LiveTelemetryCard({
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
}: LiveTelemetryCardProps) {
  const activeScale = airQuality
    ? scale === 'european_aqi'
      ? airQuality.europeanAqi
      : airQuality.usAqi
    : null;

  const severityBadgeClass = (() => {
    switch (activeScale?.severity) {
      case 'good':
        return 'bg-secondary-container text-on-secondary-fixed';
      case 'moderate':
        return 'bg-surface-container-high text-on-surface';
      case 'sensitive':
        return 'bg-surface-container-highest text-on-surface';
      case 'unhealthy':
      case 'very_unhealthy':
      case 'hazardous':
        return 'bg-error-container text-on-error-container';
      default:
        return 'bg-surface-container text-on-surface-variant';
    }
  })();

  const formattedTime = airQuality?.observedAt
    ? new Date(airQuality.observedAt).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const pm25 = airQuality?.pollutants.pm25.value ?? null;
  const pm10 = airQuality?.pollutants.pm10.value ?? null;

  return (
    <div className="w-full rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6 shadow-sm flex flex-col justify-between">
      <div>
        {/* Quick Live City Selector (replaces static mock districts with real Open-Meteo cities) */}
        <div
          role="tablist"
          aria-label="Select live monitoring city"
          className="mb-4 grid grid-cols-3 sm:grid-cols-5 gap-1 rounded-lg bg-surface-container-low p-1"
        >
          {PRESET_CITIES.map((city) => {
            const active =
              city.name === location.name && city.countryCode === location.countryCode;
            return (
              <button
                key={`${city.name}-${city.countryCode}`}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectLocation(city)}
                className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                  active
                    ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {city.name}
              </button>
            );
          })}
        </div>

        {/* Station Header */}
        <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-outline-variant/40">
          <div className="flex items-start gap-2.5 min-w-0">
            <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-secondary" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate text-base font-semibold leading-tight text-on-surface">
                {location.name}
                {location.admin1 ? ` · ${location.admin1}` : `, ${location.country}`}
              </p>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                Open-Meteo Live Feed
                {formattedTime ? ` · Updated ${formattedTime}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                onChangeScale(scale === 'us_aqi' ? 'european_aqi' : 'us_aqi')
              }
              className="rounded-md bg-surface-container px-2.5 py-1 text-[11px] font-semibold text-on-surface hover:bg-surface-container-high whitespace-nowrap cursor-pointer"
              title="Switch AQI scale"
            >
              {scale === 'us_aqi' ? 'US AQI' : 'EU AQI'}
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Refresh live air quality data"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-surface-container-low text-on-surface hover:bg-surface-container disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Loading State */}
        {loading && !airQuality && (
          <div className="mt-4 space-y-3 animate-pulse" aria-busy="true">
            <div className="h-28 rounded-lg bg-surface-container-low" />
            <div className="grid grid-cols-2 gap-3">
              <div className="h-20 rounded-lg bg-surface-container" />
              <div className="h-20 rounded-lg bg-surface-container" />
            </div>
          </div>
        )}

        {/* Error State (never silently fakes sample data) */}
        {error && !airQuality && !loading && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-error/40 bg-error-container/70 p-4 text-xs text-on-error-container"
          >
            <p className="font-bold">Live Air-Quality Data Unavailable</p>
            <p className="mt-1 leading-relaxed">{error}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="mt-3 rounded-md bg-error px-3 py-1.5 text-xs font-semibold text-on-error cursor-pointer"
            >
              Retry Live Fetch
            </button>
          </div>
        )}

        {/* Live Data Display */}
        {airQuality && activeScale && (
          <>
            <div className="mt-4 rounded-lg bg-surface-container-low p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div className="flex items-baseline gap-2">
                  <span className="font-sans text-5xl sm:text-6xl font-extrabold tracking-tight text-on-surface tabular-nums">
                    {activeScale.value !== null ? activeScale.value : '—'}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                      {scale === 'european_aqi' ? 'EU AQI' : 'US AQI'}
                    </span>
                    <span className="text-[11px] text-on-surface-variant">
                      Scale {activeScale.maxScaleLabel}
                    </span>
                  </div>
                </div>

                <div
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${severityBadgeClass}`}
                >
                  {activeScale.severity === 'good' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : activeScale.severity === 'moderate' ||
                    activeScale.severity === 'sensitive' ? (
                    <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="whitespace-nowrap">{activeScale.category}</span>
                </div>
              </div>

              {/* Scale Bar */}
              <div className="mt-4">
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container-highest flex">
                  <div className="h-full bg-tertiary-fixed-dim" style={{ width: '25%' }} />
                  <div className="h-full bg-secondary-fixed" style={{ width: '25%' }} />
                  <div className="h-full bg-error" style={{ width: '35%' }} />
                  <div className="h-full bg-error-container" style={{ width: '15%' }} />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] font-medium text-on-surface-variant tabular-nums">
                  {scale === 'european_aqi' ? (
                    <>
                      <span>0 Good</span>
                      <span>40 Fair</span>
                      <span>80 Poor</span>
                      <span>100+ Ext. Poor</span>
                    </>
                  ) : (
                    <>
                      <span>0 Good</span>
                      <span>100 Mod</span>
                      <span>200 Unhealthy</span>
                      <span>300+ Haz</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* India / Regional Scale Transparency Disclosure */}
            {activeScale.regionalNotice && (
              <div className="mt-3 flex items-start gap-2 rounded-lg bg-surface-container-high px-3 py-2 text-[11px] leading-snug text-on-surface">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary" aria-hidden="true" />
                <span>{activeScale.regionalNotice}</span>
              </div>
            )}

            {/* Pollutant Breakdown */}
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-surface-container p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  PM2.5 Fine Dust
                </p>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-xl font-bold text-on-surface tabular-nums">
                    {pm25 !== null ? pm25.toFixed(1) : 'N/A'}
                  </span>
                  <span className="text-xs text-on-surface-variant">µg/m³</span>
                </div>
                <p className="mt-1 text-xs font-semibold text-on-surface-variant">
                  {pm25 !== null
                    ? `${(pm25 / 15).toFixed(1)}x WHO 24h guideline`
                    : 'Not reported by station'}
                </p>
              </div>

              <div className="rounded-lg bg-surface-container p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  PM10 Coarse
                </p>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-xl font-bold text-on-surface tabular-nums">
                    {pm10 !== null ? pm10.toFixed(1) : 'N/A'}
                  </span>
                  <span className="text-xs text-on-surface-variant">µg/m³</span>
                </div>
                <p className="mt-1 text-xs font-semibold text-secondary">
                  {weather
                    ? `${weather.temperatureC ?? '—'}°C · ${weather.weatherCondition}`
                    : 'Weather loading…'}
                </p>
              </div>
            </div>

            {/* Weather & Wind Context */}
            {weather && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-container-high px-3.5 py-2.5 text-xs text-on-surface">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CloudSun className="h-4 w-4 text-secondary shrink-0" aria-hidden="true" />
                  <span>{weather.weatherCondition}</span>
                </span>
                <span className="inline-flex items-center gap-3 font-mono text-[11px] text-on-surface-variant tabular-nums">
                  <span>{weather.temperatureC !== null ? `${weather.temperatureC}°C` : '—'}</span>
                  <span>
                    {weather.relativeHumidityPct !== null
                      ? `${weather.relativeHumidityPct}% RH`
                      : '—'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Wind className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                    {weather.windSpeedKmh !== null ? `${weather.windSpeedKmh} km/h` : '—'}
                  </span>
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Profile & Open Full Dashboard Bar */}
      <div className="mt-4 pt-3.5 border-t border-outline-variant/40 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant">
          {profile ? (
            <>
              <span className="inline-flex items-center gap-1 font-medium text-on-surface">
                <Users className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                Household of {profile.householdSize}
              </span>
              {profile.hasChildren && (
                <span className="inline-flex items-center gap-1 font-semibold text-secondary">
                  <Baby className="h-3.5 w-3.5" aria-hidden="true" />
                  Children active
                </span>
              )}
            </>
          ) : (
            <span>Complete onboarding to tailor alerts to your household</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenWorkspace('overview')}
          className="inline-flex items-center gap-1 text-xs font-semibold text-secondary hover:text-on-secondary-fixed-variant hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Open Full Dashboard</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
