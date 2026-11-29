import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AqiScale, HourlyAirQualityPoint } from '../../types/breathewise';
import { getSensitiveReferenceThreshold } from '../../utils/aqiThresholds';
import { formatHourForTimezone } from '../../utils/formatting';

interface AirQualityForecastChartProps {
  hourly: HourlyAirQualityPoint[];
  scale: AqiScale;
  metricMode: 'aqi' | 'pm25';
  timezone?: string;
}

export function AirQualityForecastChart({
  hourly,
  scale,
  metricMode,
  timezone,
}: AirQualityForecastChartProps) {
  const chartData = hourly.map((item) => {
    const localLabel = formatHourForTimezone(item.time, timezone);
    const shortLabel = localLabel.split(' ')[0] ?? localLabel;
    return {
      label: shortLabel,
      fullLabel: localLabel,
      aqi: scale === 'european_aqi' ? item.europeanAqi : item.usAqi,
      pm25: item.pm25,
      pm10: item.pm10,
    };
  });

  const validPoints = chartData.filter((pt) =>
    metricMode === 'aqi' ? pt.aqi !== null : pt.pm25 !== null
  );

  if (validPoints.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-lg bg-surface-container-low p-6 text-center text-xs text-on-surface-variant">
        Hourly {metricMode === 'aqi' ? 'AQI' : 'PM2.5'} forecast values are currently unavailable
        from Open-Meteo for this location.
      </div>
    );
  }

  const dataKey = metricMode === 'aqi' ? 'aqi' : 'pm25';
  const { value: threshold, label: thresholdLabel } = getSensitiveReferenceThreshold(
    metricMode,
    scale
  );

  const values = validPoints.map((p) => (metricMode === 'aqi' ? p.aqi! : p.pm25!));
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const metricLabel =
    metricMode === 'pm25'
      ? 'PM2.5 (µg/m³)'
      : scale === 'european_aqi'
      ? 'European AQI'
      : 'US AQI';

  return (
    <div>
      <div
        className="h-64 w-full"
        role="img"
        aria-label={`24-hour ${metricLabel} forecast chart ranging from ${minVal} to ${maxVal} across ${validPoints.length} hourly points. Sensitive threshold reference is ${thresholdLabel}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 12, right: 16, left: -12, bottom: 4 }}>
            <defs>
              <linearGradient id="bwForecastFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#006a61" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#006a61" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#dce9ff" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#45464d' }}
              tickLine={false}
              axisLine={{ stroke: '#c6c6cd' }}
              interval={2}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#45464d' }}
              tickLine={false}
              axisLine={false}
              width={44}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#ffffff',
                borderColor: '#c6c6cd',
                borderRadius: '10px',
                fontSize: '12px',
                color: '#0b1c30',
              }}
              formatter={(value: unknown) => {
                if (value === null || value === undefined) return ['Unavailable', ''];
                if (metricMode === 'pm25') return [`${value} µg/m³`, 'PM2.5'];
                return [
                  `${value}`,
                  scale === 'european_aqi' ? 'European AQI' : 'US AQI',
                ];
              }}
              labelFormatter={(_label, payload) => {
                const full = payload?.[0]?.payload?.fullLabel;
                return `Forecast Hour: ${full ?? _label}`;
              }}
            />
            <ReferenceLine
              y={threshold}
              stroke="#ba1a1a"
              strokeDasharray="4 4"
              label={{
                value: thresholdLabel,
                position: 'insideTopRight',
                fill: '#ba1a1a',
                fontSize: 10,
                fontWeight: 600,
              }}
            />
            <Area
              type="monotone"
              dataKey={dataKey}
              stroke="#006a61"
              strokeWidth={2.5}
              fill="url(#bwForecastFill)"
              connectNulls
              activeDot={{ r: 5, fill: '#006a61', stroke: '#ffffff', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Screen-reader accessible textual data table for the forecast chart */}
      <table className="sr-only">
        <caption>24-hour {metricLabel} forecast values</caption>
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">{metricLabel}</th>
          </tr>
        </thead>
        <tbody>
          {chartData.map((pt) => {
            const val = metricMode === 'aqi' ? pt.aqi : pt.pm25;
            return (
              <tr key={pt.fullLabel}>
                <td>{pt.fullLabel}</td>
                <td>{val !== null ? val : 'Unavailable'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
