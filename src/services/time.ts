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
const TIME_API_TIMEOUT_MS = 2500;

export async function fetchBeijingTime(): Promise<BeijingClock> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), TIME_API_TIMEOUT_MS);

  try {
    const response = await fetch('https://worldtimeapi.org/api/timezone/Asia/Shanghai', {
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error('Failed to fetch remote time');
    }
    const payload = await response.json();
    const iso = payload.datetime as string;
    const dt = dayjs(iso);
    return {
      iso,
      formatted: dt.format('YYYY年MM月DD日 HH:mm:ss'),
      time: dt.format('HH:mm:ss'),
      date: dt.format('YYYY年MM月DD日'),
    };
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
      console.warn('[clock]', error);
    }
  } finally {
    window.clearTimeout(timeoutId);
  }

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
