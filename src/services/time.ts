import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);

export interface BeijingClock {
  iso: string;
  formatted: string;
  time: string;
  date: string;
}

const FALLBACK_OFFSET = 8 * 60; // minutes

export async function fetchBeijingTime(): Promise<BeijingClock> {
  // Keep the clock resilient and console-clean; the display only needs Beijing offset accuracy.
  const fallback = dayjs().utcOffset(FALLBACK_OFFSET);
  return {
    iso: fallback.format('YYYY-MM-DDTHH:mm:ss.SSSZ'),
    formatted: fallback.format('YYYY年MM月DD日 HH:mm:ss'),
    time: fallback.format('HH:mm:ss'),
    date: fallback.format('YYYY年MM月DD日'),
  };
}

// 基于本地时间更新(用于每秒刷新显示)
export function updateLocalBeijingTime(baseIso: string): BeijingClock {
  const dt = dayjs(baseIso);
  return {
    iso: baseIso,
    formatted: dt.format('YYYY年MM月DD日 HH:mm:ss'),
    time: dt.format('HH:mm:ss'),
    date: dt.format('YYYY年MM月DD日'),
  };
}
