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
  try {
    const response = await fetch('https://worldtimeapi.org/api/timezone/Asia/Shanghai');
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
    console.warn('[clock]', error);
  const fallback = dayjs().utcOffset(FALLBACK_OFFSET);
    return {
      iso: fallback.toISOString(),
      formatted: fallback.format('YYYY年MM月DD日 HH:mm:ss'),
      time: fallback.format('HH:mm:ss'),
      date: fallback.format('YYYY年MM月DD日'),
    };
  }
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
