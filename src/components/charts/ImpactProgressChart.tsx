import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getLocalDateKey } from '../../services/storageService';
import type { ImpactRecord } from '../../types/breathewise';

interface ImpactProgressChartProps {
  records: ImpactRecord[];
}

export function ImpactProgressChart({ records }: ImpactProgressChartProps) {
  // Build last 7 local calendar days series (YYYY-MM-DD)
  const days: Array<{ dateKey: string; label: string; co2Kg: number; actions: number }> = [];
  const today = new Date();

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const dateKey = getLocalDateKey(d);
    const label = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });
    days.push({ dateKey, label, co2Kg: 0, actions: 0 });
  }

  for (const record of records) {
    const bucket = days.find((d) => d.dateKey === record.date);
    if (bucket) {
      bucket.co2Kg = Number((bucket.co2Kg + record.co2AvoidedKg).toFixed(2));
      bucket.actions += 1;
    }
  }

  const totalWeekCo2 = days.reduce((sum, d) => sum + d.co2Kg, 0);

  if (totalWeekCo2 === 0 && records.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-lg bg-surface-container-low p-6 text-center text-xs text-on-surface-variant">
        No sustainable commutes or daily actions logged yet. Log a commute or daily choice below to
        visualize your 7-day estimated CO₂ avoided.
      </div>
    );
  }

  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={days} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#dce9ff" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: '#45464d' }}
            tickLine={false}
            axisLine={{ stroke: '#c6c6cd' }}
          />
          <YAxis
            tick={{ fontSize: 11, fill: '#45464d' }}
            tickLine={false}
            axisLine={false}
            width={42}
            unit=" kg"
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#ffffff',
              borderColor: '#c6c6cd',
              borderRadius: '10px',
              fontSize: '12px',
              color: '#0b1c30',
            }}
            formatter={(value: unknown, name: unknown) => {
              if (name === 'co2Kg') return [`${value} kg CO₂e`, 'Estimated CO₂ Avoided'];
              return [`${value}`, 'Actions'];
            }}
          />
          <Bar
            dataKey="co2Kg"
            fill="#006a61"
            radius={[6, 6, 0, 0]}
            maxBarSize={36}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
