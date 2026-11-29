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

interface AirQualityForecastChartProps {
  hourly: HourlyAirQualityPoint[];
  scale: AqiScale;
  metricMode: 'aqi' | 'pm25';
}

export function AirQualityForecastChart({
  hourly,
  scale,
  metricMode,
}: AirQualityForecastChartProps) {
  const chartData = hourly.map((item) => ({
    label: item.hourLabel.replace(' UTC', ''),
    fullLabel: item.hourLabel,
    aqi: scale === 'european_aqi' ? item.europeanAqi : item.usAqi,
    pm25: item.pm25,
    pm10: item.pm10,
  }));

  const hasValidPoints = chartData.some((pt) =>
    metricMode === 'aqi' ? pt.aqi !== null : pt.pm25 !== null
  );

  if (!hasValidPoints) {
    return (
      <div className="flex h-56 items-center justify-center rounded-lg bg-surface-container-low p-6 text-center text-xs text-on-surface-variant">
        Hourly {metricMode === 'aqi' ? 'AQI' : 'PM2.5'} forecast values are currently unavailable
        from Open-Meteo for this location.
      </div>
    );
  }

  const dataKey = metricMode === 'aqi' ? 'aqi' : 'pm25';
  const threshold =
    metricMode === 'pm25' ? 35.5 : scale === 'european_aqi' ? 60 : 100;
  const thresholdLabel =
    metricMode === 'pm25'
      ? '35.5 µg/m³ Sensitive'
      : scale === 'european_aqi'
      ? '60 EU AQI Poor'
      : '100 US AQI Sensitive';

  return (
    <div className="h-64 w-full">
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
            labelFormatter={(label) => `Forecast Hour: ${label} UTC`}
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
  );
}
