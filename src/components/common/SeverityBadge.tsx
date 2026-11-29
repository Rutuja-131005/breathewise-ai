import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { AqiScaleInterpretation } from '../../types/breathewise';
import { getSeverityBadgeClass } from '../../utils/formatting';

interface SeverityBadgeProps {
  severity: AqiScaleInterpretation['severity'];
  category: string;
}

export function SeverityBadge({ severity, category }: SeverityBadgeProps) {
  const badgeClass = getSeverityBadgeClass(severity);

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${badgeClass}`}
    >
      {severity === 'good' ? (
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
      ) : severity === 'moderate' || severity === 'sensitive' ? (
        <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span className="whitespace-nowrap">{category}</span>
    </div>
  );
}
