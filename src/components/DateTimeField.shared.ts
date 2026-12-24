import { format } from 'date-fns';
import { parseLocalDate, parseTime } from '../lib/validation';

export function toPickerDate(mode: 'date' | 'time', value: string, fallback?: Date): Date {
  if (mode === 'date') return parseLocalDate(value) ?? fallback ?? new Date();
  const t = parseTime(value);
  const d = fallback ? new Date(fallback) : new Date();
  if (t) d.setHours(t.hours, t.minutes, 0, 0);
  return d;
}

export function formatFieldValue(mode: 'date' | 'time', value: string): string | null {
  if (mode === 'date') {
    const d = parseLocalDate(value);
    return d ? format(d, 'EEE, d MMM yyyy') : null;
  }
  const t = parseTime(value);
  if (!t) return null;
  const d = new Date();
  d.setHours(t.hours, t.minutes, 0, 0);
  return format(d, 'h:mm a');
}
