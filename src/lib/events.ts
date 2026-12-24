/** Real events (Google Events via the `events-feed` edge function). */

export interface CityEvent {
  id: string;
  title: string;
  /** e.g. "Dec 7" (no year). */
  startDateLabel: string;
  /** e.g. "Sat, Dec 7, 7 – 10 PM". */
  when: string;
  venueName: string;
  address: string;
  description: string;
  thumbnail: string | null;
  link: string | null;
  tickets: Array<{ source: string; link: string }>;
}

export type EventWhen = 'any' | 'today' | 'tomorrow' | 'weekend' | 'week';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/**
 * Parses "Dec 7" into a local date. The year is inferred: a month more than
 * two months in the past is treated as next year (feeds only list upcoming events).
 */
export function parseEventDate(label: string, now: Date = new Date()): Date | null {
  const m = /^\s*([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})\b/.exec(label ?? '');
  if (!m) return null;
  const month = MONTHS.indexOf(m[1].toLowerCase());
  const day = Number(m[2]);
  if (month < 0 || day < 1 || day > 31) return null;
  let year = now.getFullYear();
  if (month < now.getMonth() - 2) year += 1;
  const d = new Date(year, month, day);
  return d.getMonth() === month ? d : null;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Filters events by a quick date chip; events with unknown dates only show for "any". */
export function filterEventsByWhen(events: CityEvent[], when: EventWhen, now: Date = new Date()): CityEvent[] {
  if (when === 'any') return events;
  const today = startOfDay(now);
  const dayMs = 86_400_000;
  return events.filter((e) => {
    const d = parseEventDate(e.startDateLabel, now);
    if (!d) return false;
    const diff = Math.round((d.getTime() - today.getTime()) / dayMs);
    if (when === 'today') return diff === 0;
    if (when === 'tomorrow') return diff === 1;
    if (when === 'week') return diff >= 0 && diff <= 7;
    // weekend: the coming Sat/Sun (or today if it is the weekend)
    const dow = d.getDay();
    return diff >= 0 && diff <= 7 && (dow === 0 || dow === 6);
  });
}

/** Case-insensitive match across title, venue, address and description. */
export function matchesEventQuery(e: CityEvent, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return `${e.title} ${e.venueName} ${e.address} ${e.description}`.toLowerCase().includes(q);
}
