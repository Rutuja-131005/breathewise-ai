import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudSun,
  Droplets,
  Info,
  RefreshCw,
  ShieldAlert,
  Thermometer,
  Wind,
} from 'lucide-react';
import { AirQualityForecastChart } from '../charts/AirQualityForecastChart';
import { CitySearchInput } from '../CitySearchInput';
import type {
  AirQualityResponse,
  AqiScale,
  SelectedLocation,
  WeatherResponse,
} from '../../types/breathewise';

interface DashboardOverviewProps {
  location: SelectedLocation;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  scale: AqiScale;
  loading: boolean;
  errors: { airQuality?: string; weather?: string; general?: string };
  onSelectLocation: (loc: SelectedLocation) => void;
  onChangeScale: (scale: AqiScale) => void;
  onRefresh: () => void;
}

export function DashboardOverview({
  location,
  airQuality,
  weather,
  scale,
  loading,
  errors,
  onSelectLocation,
  onChangeScale,
  onRefresh,
}: DashboardOverviewProps) {
  const [chartMetric, setChartMetric] = useState<'aqi' | 'pm25'>('aqi');

  const activeScale = airQuality
    ? scale === 'european_aqi'
      ? airQuality.europeanAqi
      : airQuality.usAqi
    : null;

  const formattedObserved = airQuality?.observedAt
    ? new Date(airQuality.observedAt).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : 'Unavailable';

  const severityStyles = (() => {
    switch (activeScale?.severity) {
      case 'good':
        return 'bg-secondary-container text-on-secondary-fixed';
      case 'moderate':
      case 'sensitive':
        return 'bg-surface-container-high text-on-surface';
      case 'unhealthy':
      case 'very_unhealthy':
      case 'hazardous':
        return 'bg-error-container text-on-error-container';
      default:
        return 'bg-surface-container text-on-surface-variant';
    }
  })();

  const pollutantList = airQuality
    ? [
        airQuality.pollutants.pm25,
        airQuality.pollutants.pm10,
        airQuality.pollutants.no2,
        airQuality.pollutants.ozone,
        airQuality.pollutants.co,
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Location Selection & Controls */}
      <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-8">
            <CitySearchInput
              selectedLocation={location}
              onSelect={onSelectLocation}
              label="Location Selection (Open-Meteo Geocoding)"
            />
          </div>

          <div className="flex flex-wrap items-end justify-between gap-2 lg:col-span-4 lg:justify-end lg:pt-5">
            <div
              role="group"
              aria-label="AQI Scale"
              className="inline-flex rounded-lg bg-surface-container-low p-1"
            >
              <button
                type="button"
                onClick={() => onChangeScale('us_aqi')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  scale === 'us_aqi'
                    ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                US AQI
              </button>
              <button
                type="button"
                onClick={() => onChangeScale('european_aqi')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  scale === 'european_aqi'
                    ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                European AQI
              </button>
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-low disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* Error Alerts */}
      {(errors.general || errors.airQuality || errors.weather) && (
        <div
          role="alert"
          className="rounded-xl border border-error/40 bg-error-container/70 p-4 text-xs text-on-error-container space-y-1"
        >
          <p className="font-bold">Live Environmental Feed Issue</p>
          {errors.general && <p>{errors.general}</p>}
          {errors.airQuality && <p>Air Quality: {errors.airQuality}</p>}
          {errors.weather && <p>Weather: {errors.weather}</p>}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !airQuality && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 animate-pulse" aria-busy="true">
          <div className="h-52 rounded-xl bg-surface-container-low lg:col-span-7" />
          <div className="h-52 rounded-xl bg-surface-container-low lg:col-span-5" />
        </div>
      )}

      {/* Primary Live AQ + Weather Row */}
      {(airQuality || weather) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Air Quality Card */}
          <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6 lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant/40 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-secondary">
                  Live Air Quality
                </p>
                <h2 className="mt-1 text-lg font-bold text-on-surface">
                  {location.name}
                  {location.admin1 ? `, ${location.admin1}` : ''} · {location.country}
                </h2>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  Provider: {airQuality?.provider ?? 'Unavailable'}
                  {airQuality?.cached ? ' · Cached (≤10 min)' : ' · Live'}
                </p>
              </div>
              <div className="text-right text-xs text-on-surface-variant">
                <p className="font-semibold text-on-surface">Observed</p>
                <p className="font-mono text-[11px]">{formattedObserved}</p>
              </div>
            </div>

            {airQuality && activeScale ? (
              <div className="mt-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-surface-container-low p-4">
                  <div className="flex items-baseline gap-3">
                    <span className="text-5xl font-extrabold tracking-tight text-on-surface tabular-nums">
                      {activeScale.value !== null ? activeScale.value : 'N/A'}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-on-surface">{activeScale.scaleName}</p>
                      <p className="text-[11px] text-on-surface-variant">
                        Index range: {activeScale.maxScaleLabel}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${severityStyles}`}
                  >
                    {activeScale.severity === 'good' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : activeScale.severity === 'moderate' ||
                      activeScale.severity === 'sensitive' ? (
                      <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{activeScale.category}</span>
                  </div>
                </div>

                {/* Secondary index comparison */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
                  <span>
                    US AQI:{' '}
                    <strong className="text-on-surface tabular-nums">
                      {airQuality.usAqi.value ?? 'N/A'}
                    </strong>{' '}
                    ({airQuality.usAqi.category})
                  </span>
                  <span>
                    European AQI:{' '}
                    <strong className="text-on-surface tabular-nums">
                      {airQuality.europeanAqi.value ?? 'N/A'}
                    </strong>{' '}
                    ({airQuality.europeanAqi.category})
                  </span>
                </div>

                {/* Provider-aware India / CPCB notice */}
                {activeScale.regionalNotice && (
                  <div className="flex items-start gap-2 rounded-lg bg-surface-container-high p-3 text-xs leading-relaxed text-on-surface">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
                    <span>{activeScale.regionalNotice}</span>
                  </div>
                )}

                {airQuality.stale && (
                  <div className="rounded-lg bg-error-container/70 p-3 text-xs font-semibold text-on-error-container">
                    Observation timestamp is older than 90 minutes. Refresh to check for newer
                    readings.
                  </div>
                )}

                {airQuality.missingFields.length > 0 && (
                  <p className="text-xs text-on-surface-variant">
                    Missing pollutant channels from provider:{' '}
                    <span className="font-semibold text-on-surface">
                      {airQuality.missingFields.join(', ')}
                    </span>
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-4 text-sm text-on-surface-variant">
                Air-quality measurements are unavailable for this location.
              </p>
            )}
          </div>

          {/* Live Weather Card */}
          <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6 lg:col-span-5 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3 border-b border-outline-variant/40 pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-secondary">
                    Weather Context
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-on-surface">
                    {weather ? weather.weatherCondition : 'Weather Unavailable'}
                  </h2>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    Provider: {weather?.provider ?? 'Open-Meteo Weather API'}
                  </p>
                </div>
                <CloudSun className="h-6 w-6 text-secondary shrink-0" aria-hidden="true" />
              </div>

              {weather ? (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg bg-surface-container-low p-3.5">
                    <Thermometer className="h-4 w-4 text-secondary" aria-hidden="true" />
                    <p className="mt-2 text-[11px] font-semibold text-on-surface-variant">
                      Temperature
                    </p>
                    <p className="mt-0.5 text-xl font-bold text-on-surface tabular-nums">
                      {weather.temperatureC !== null ? `${weather.temperatureC}°C` : 'N/A'}
                    </p>
                  </div>

                  <div className="rounded-lg bg-surface-container-low p-3.5">
                    <Droplets className="h-4 w-4 text-secondary" aria-hidden="true" />
                    <p className="mt-2 text-[11px] font-semibold text-on-surface-variant">
                      Humidity
                    </p>
                    <p className="mt-0.5 text-xl font-bold text-on-surface tabular-nums">
                      {weather.relativeHumidityPct !== null
                        ? `${weather.relativeHumidityPct}%`
                        : 'N/A'}
                    </p>
                  </div>

                  <div className="rounded-lg bg-surface-container-low p-3.5">
                    <Wind className="h-4 w-4 text-secondary" aria-hidden="true" />
                    <p className="mt-2 text-[11px] font-semibold text-on-surface-variant">
                      Wind Speed
                    </p>
                    <p className="mt-0.5 text-xl font-bold text-on-surface tabular-nums">
                      {weather.windSpeedKmh !== null ? `${weather.windSpeedKmh}` : 'N/A'}
                      <span className="ml-0.5 text-[11px] font-normal text-on-surface-variant">
                        km/h
                      </span>
                    </p>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-sm text-on-surface-variant">
                  Weather data could not be loaded right now.
                </p>
              )}
            </div>

            <div className="mt-4 rounded-lg bg-surface-container p-3.5 text-xs leading-relaxed text-on-surface-variant">
              <strong className="text-on-surface">Dispersion note:</strong>{' '}
              {weather?.windSpeedKmh !== null && weather?.windSpeedKmh !== undefined
                ? weather.windSpeedKmh < 7
                  ? `Low surface wind (${weather.windSpeedKmh} km/h) reduces atmospheric mixing and can allow particulates to linger near street level.`
                  : `Moderate-to-active wind (${weather.windSpeedKmh} km/h) supports faster dispersion of localized street exhaust.`
                : 'Wind speed is currently unavailable to estimate local dispersion.'}
            </div>
          </div>
        </div>
      )}

      {/* Multi-Pollutant Grid */}
      {airQuality && (
        <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-bold text-on-surface">
                Multi-Pollutant Concentrations
              </h3>
              <p className="text-xs text-on-surface-variant">
                Direct Open-Meteo pollutant readings (missing values shown explicitly as Unavailable)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {pollutantList.map((p) => (
              <div key={p.label} className="rounded-lg bg-surface-container p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  {p.label}
                </p>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold text-on-surface tabular-nums">
                    {p.value !== null ? p.value : '—'}
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    {p.value !== null ? p.unit : 'Unavailable'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 24-Hour Recharts Forecast */}
      {airQuality && (
        <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-on-surface">
                24-Hour Air Quality Forecast
              </h3>
              <p className="text-xs text-on-surface-variant">
                Hourly progression from Open-Meteo to identify cleaner ventilation and outdoor
                windows
              </p>
            </div>

            <div className="inline-flex rounded-lg bg-surface-container-low p-1">
              <button
                type="button"
                onClick={() => setChartMetric('aqi')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  chartMetric === 'aqi'
                    ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {scale === 'european_aqi' ? 'European AQI' : 'US AQI'}
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('pm25')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  chartMetric === 'pm25'
                    ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                PM2.5 (µg/m³)
              </button>
            </div>
          </div>

          <AirQualityForecastChart
            hourly={airQuality.hourly}
            scale={scale}
            metricMode={chartMetric}
          />
        </div>
      )}
    </div>
  );
}
