import type { TimelineEvent } from '../types/models';
import type { TimelineMonth } from './timeline';

export type TimelineStage = 'cover' | 'opening' | 'score' | 'closing' | 'detail';

export interface TimelineHighlightSegment {
  text: string;
  highlighted: boolean;
}

export const TIMELINE_STATE_STORAGE_KEY = 'chronicle:timeline-state';

export interface TimelineRestorationState {
  monthKey: string;
  eventId?: string;
  scrollY: number;
  focusId?: string;
}

export interface TimelineEntryState {
  stage: 'cover' | 'detail';
  event: TimelineEvent | null;
  monthKey: string;
  invalidEventId: string | null;
}

/** Vue Router query values are string, string[] or undefined. Keep only one safe id. */
export function readTimelineEventQuery(value: unknown): string | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (typeof candidate !== 'string') return null;
  const normalized = candidate.trim();
  return normalized.length > 0 ? normalized : null;
}

/** Split a title without changing its order when the optional highlight is absent. */
export function splitTimelineHighlight(text: string, highlight: string): TimelineHighlightSegment[] {
  if (!highlight) return [{ text, highlighted: false }];
  const start = text.indexOf(highlight);
  if (start < 0) return [{ text, highlighted: false }];
  const segments: TimelineHighlightSegment[] = [];
  if (start > 0) segments.push({ text: text.slice(0, start), highlighted: false });
  segments.push({ text: highlight, highlighted: true });
  if (start + highlight.length < text.length) {
    segments.push({ text: text.slice(start + highlight.length), highlighted: false });
  }
  return segments;
}

export function resolveTimelineEntryState(
  months: readonly TimelineMonth[],
  queryValue: unknown,
  fallbackMonthKey = months[0]?.key ?? '',
): TimelineEntryState {
  const eventId = readTimelineEventQuery(queryValue);
  if (!eventId) {
    return { stage: 'cover', event: null, monthKey: fallbackMonthKey, invalidEventId: null };
  }

  for (const month of months) {
    const event = month.events.find(candidate => candidate.id === eventId);
    if (event) {
      return { stage: 'detail', event, monthKey: month.key, invalidEventId: null };
    }
  }

  return {
    stage: 'cover',
    event: null,
    monthKey: fallbackMonthKey,
    invalidEventId: eventId,
  };
}

export function shiftTimelineMonth(
  months: readonly TimelineMonth[],
  activeKey: string,
  direction: -1 | 1,
): string {
  if (months.length === 0) return '';
  const index = months.findIndex(month => month.key === activeKey);
  const safeIndex = index < 0 ? 0 : index;
  const nextIndex = Math.max(0, Math.min(months.length - 1, safeIndex + direction));
  return months[nextIndex]?.key ?? months[safeIndex]?.key ?? '';
}

export function parseTimelineRestoration(value: string | null): TimelineRestorationState | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.monthKey !== 'string' || record.monthKey.trim() === '') return null;
    const state: TimelineRestorationState = {
      monthKey: record.monthKey,
      scrollY: typeof record.scrollY === 'number' && Number.isFinite(record.scrollY)
        ? Math.max(0, record.scrollY)
        : 0,
    };
    if (typeof record.eventId === 'string') state.eventId = record.eventId;
    if (typeof record.focusId === 'string') state.focusId = record.focusId;
    return state;
  } catch {
    return null;
  }
}

export function serializeTimelineRestoration(state: TimelineRestorationState): string {
  return JSON.stringify({
    monthKey: state.monthKey,
    eventId: state.eventId,
    scrollY: Math.max(0, Math.round(state.scrollY)),
    focusId: state.focusId,
  });
}
