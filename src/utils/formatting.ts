import type { AqiScaleInterpretation } from '../types/breathewise';

export function getSeverityBadgeClass(
  severity: AqiScaleInterpretation['severity'] | undefined
): string {
  switch (severity) {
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
}

export function formatObservedTimestamp(
  isoString: string | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string | null {
  if (!isoString) return null;
  const parsed = Date.parse(isoString);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toLocaleString(
    undefined,
    options ?? {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }
  );
}

/**
 * Formats an ISO UTC timestamp into the selected city's local time (e.g. "06:30 IST")
 * when a valid IANA timezone is available, falling back cleanly to UTC.
 */
export function formatHourForTimezone(
  isoUtc: string,
  timezone?: string
): string {
  const normalized = isoUtc.endsWith('Z') ? isoUtc : `${isoUtc}Z`;
  const ms = Date.parse(normalized);
  if (!Number.isFinite(ms)) {
    return `${isoUtc.slice(11, 16)} UTC`;
  }

  if (timezone) {
    try {
      const formatter = new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: timezone,
        timeZoneName: 'short',
      });
      return formatter.format(new Date(ms));
    } catch {
      // Invalid IANA timezone string falls back to UTC below
    }
  }

  return `${normalized.slice(11, 16)} UTC`;
}
