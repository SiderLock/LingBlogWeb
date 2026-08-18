import type { TimelineDocument, TimelineEntry, TimelineEvent } from '../types/models';
import { getPublicTimelineEntries, toTimelineEvent } from './timelineDocument.ts';

export const TIMELINE_EVENT_TYPES = [
  'milestone',
  'feature',
  'update',
  'launch',
  'optimization',
  'fix',
  'refactor',
  'perf',
] as const satisfies readonly TimelineEvent['type'][];

export type TimelineEventType = (typeof TIMELINE_EVENT_TYPES)[number];

export interface TimelineQuietInterval {
  from: string;
  to: string;
  /** Number of calendar days without an event between the endpoints. */
  days: number;
}

export interface TimelineMonth {
  key: string;
  label: string;
  year: number;
  month: number;
  events: TimelineEvent[];
  eventCount: number;
  /** Event counts by normalized type. Types absent from a month remain zero. */
  typeDensity: Record<TimelineEventType, number>;
  /** Type counts normalized to the month event count. */
  typeShare: Record<TimelineEventType, number>;
  recentEvent: TimelineEvent;
  latestEvent: TimelineEvent;
  quietIntervals: TimelineQuietInterval[];
  /** Alias for consumers that use the score/timeline vocabulary. */
  restIntervals: TimelineQuietInterval[];
  quietDays: number;
}

export type TimelineViewport = number | { width: number };

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length > 0 ? text : null;
}

function normalizeId(value: unknown): string | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : null;
  }
  return normalizeText(value);
}

function normalizeDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const date = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;

  // Date.UTC maps years 0–99 to 1900–1999. Construct from an epoch and set
  // the full year explicitly so historical four-digit years remain exact.
  const parsed = new Date(0);
  parsed.setUTCHours(0, 0, 0, 0);
  parsed.setUTCFullYear(year, month - 1, day);
  if (
    parsed.getUTCFullYear() !== year
    || parsed.getUTCMonth() !== month - 1
    || parsed.getUTCDate() !== day
  ) {
    return null;
  }

  return date;
}

function isTimelineEventType(value: unknown): value is TimelineEventType {
  return typeof value === 'string'
    && (TIMELINE_EVENT_TYPES as readonly string[]).includes(value);
}

/**
 * Convert API/JSON input to the runtime timeline contract without mutating it.
 * Records that cannot identify an event or contain an impossible date are
 * omitted; display-only optional values receive conservative defaults.
 */
export function normalizeTimelineEvent(input: unknown): TimelineEvent | null {
  if (!isRecord(input)) return null;

  const id = normalizeId(input.id);
  const date = normalizeDate(input.date);
  const title = normalizeText(input.title);
  if (!id || !date || !title) return null;

  const description = typeof input.description === 'string' ? input.description.trim() : '';
  const icon = typeof input.icon === 'string' && input.icon.trim().length > 0
    ? input.icon.trim()
    : 'history';
  const type = isTimelineEventType(input.type) ? input.type : 'update';
  const releaseId = typeof input.releaseId === 'string' ? input.releaseId : null;

  return { id, date, title, description, type, icon, releaseId };
}

function createTypeRecord(): Record<TimelineEventType, number> {
  return TIMELINE_EVENT_TYPES.reduce<Record<TimelineEventType, number>>((record, type) => {
    record[type] = 0;
    return record;
  }, {} as Record<TimelineEventType, number>);
}

function compareIds(a: string, b: string): number {
  const numericA = Number(a);
  const numericB = Number(b);
  if (Number.isFinite(numericA) && Number.isFinite(numericB) && numericA !== numericB) {
    return numericB - numericA;
  }
  return b.localeCompare(a, 'en');
}

function compareEventsDescending(a: TimelineEvent, b: TimelineEvent): number {
  const dateOrder = b.date.localeCompare(a.date);
  return dateOrder !== 0 ? dateOrder : compareIds(a.id, b.id);
}

function daysBetween(from: string, to: string): number {
  const fromTime = Date.parse(`${from}T00:00:00Z`);
  const toTime = Date.parse(`${to}T00:00:00Z`);
  return Math.round((toTime - fromTime) / 86_400_000);
}

function monthKey(date: string): string {
  return date.slice(0, 7);
}

function createMonth(key: string, events: TimelineEvent[]): TimelineMonth {
  const [yearText, monthText] = key.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const typeDensity = createTypeRecord();
  events.forEach(event => {
    typeDensity[event.type] += 1;
  });
  const eventCount = events.length;
  const typeShare = TIMELINE_EVENT_TYPES.reduce<Record<TimelineEventType, number>>((record, type) => {
    record[type] = eventCount === 0 ? 0 : typeDensity[type] / eventCount;
    return record;
  }, {} as Record<TimelineEventType, number>);
  const recentEvent = events[0];
  if (!recentEvent) {
    throw new Error('Timeline month cannot be created without events');
  }

  const monthLabel = `${yearText}年${monthText}月`;
  return {
    key,
    label: monthLabel,
    year,
    month,
    events,
    eventCount,
    typeDensity,
    typeShare,
    recentEvent,
    latestEvent: recentEvent,
    quietIntervals: [],
    restIntervals: [],
    quietDays: 0,
  };
}

/**
 * Group normalized timeline records by the months represented in the data.
 * Empty/future months are never fabricated. Returned months and events are
 * newest-first, with IDs as a deterministic tie-breaker.
 */
export function groupTimelineByMonth(events: readonly unknown[] | TimelineDocument): TimelineMonth[] {
  const source = !Array.isArray(events) && typeof events === 'object' && events !== null && 'entries' in events
    ? getPublicTimelineEntries(events as TimelineDocument)
      .map(toTimelineEvent)
      .filter((event): event is TimelineEvent => event !== null)
    : (events as readonly unknown[]);
  const normalized = source
    .map(item => {
      if (isRecord(item) && isRecord(item.git) && isRecord(item.content) && isRecord(item.presentation)) {
        return toTimelineEvent(item as unknown as TimelineEntry);
      }
      return normalizeTimelineEvent(item);
    })
    .filter((event): event is TimelineEvent => event !== null)
    .filter((event): event is TimelineEvent => event !== null)
    .sort(compareEventsDescending);

  const grouped = new Map<string, TimelineEvent[]>();
  normalized.forEach(event => {
    const key = monthKey(event.date);
    const monthEvents = grouped.get(key);
    if (monthEvents) {
      monthEvents.push(event);
    } else {
      grouped.set(key, [event]);
    }
  });

  const months = Array.from(grouped.entries())
    .sort(([keyA], [keyB]) => keyB.localeCompare(keyA))
    .map(([key, monthEvents]) => createMonth(key, monthEvents));

  const ascending = [...normalized].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id, 'en'));
  ascending.slice(1).forEach((event, index) => {
    const previous = ascending[index];
    if (!previous) return;
    // A month is the smallest visual score unit. Gaps between records inside
    // one month are not rendered as quiet intervals; only a pause crossing
    // from one active month to another belongs to the month score metadata.
    if (monthKey(previous.date) === monthKey(event.date)) return;
    const days = daysBetween(previous.date, event.date) - 1;
    if (days <= 0) return;
    const interval: TimelineQuietInterval = { from: previous.date, to: event.date, days };
    const month = months.find(candidate => candidate.key === monthKey(event.date));
    if (!month) return;
    month.quietIntervals.push(interval);
    month.restIntervals = month.quietIntervals;
    month.quietDays += days;
  });

  return months;
}

function viewportWidth(viewport: TimelineViewport): number {
  return typeof viewport === 'number' ? viewport : viewport.width;
}

/** Return a responsive month slice that always contains the requested month. */
export function getMonthWindow(
  months: readonly TimelineMonth[],
  activeKey: string,
  viewport: TimelineViewport,
): TimelineMonth[] {
  if (months.length === 0) return [];
  const width = viewportWidth(viewport);
  const count = width <= 768 ? 3 : width < 1280 ? 5 : 6;
  if (months.length <= count) return [...months];

  const activeIndex = Math.max(0, months.findIndex(month => month.key === activeKey));
  const maxStart = months.length - count;
  const centeredStart = activeIndex - Math.floor(count / 2);
  const start = Math.min(maxStart, Math.max(0, centeredStart));
  return months.slice(start, start + count);
}
