const DAY_MS = 86_400_000;
// 北京时间固定 UTC+8（无夏令时）：当地 06:00 == 前一日 22:00 UTC。
const SIX_AM_CST_UTC_OFFSET_MS = 22 * 3_600_000;

/**
 * 计算距离下一个北京时间 06:00 的毫秒数。
 * 以 UTC 当日为锚构造 22:00 UTC 时间点，已过则顺延一天。
 */
export function computeNextMorningRefreshDelay(now: Date = new Date()): number {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new TypeError('now must be a valid Date');
  }
  const utcMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  let candidate = utcMidnight + SIX_AM_CST_UTC_OFFSET_MS;
  if (candidate <= now.getTime()) candidate += DAY_MS;
  return candidate - now.getTime();
}

type RefreshableService = {
  refreshIfOutdated(): Promise<unknown>;
};

type TimerHandle = ReturnType<typeof setTimeout> & { unref?: () => void };

export type DailyMusicRefreshScheduler = {
  start(options?: { catchUp?: boolean }): void;
  stop(): void;
};

export function createDailyMusicRefreshScheduler({
  service,
  now = () => new Date(),
  scheduleTimer = (callback: () => void, delayMs: number) => setTimeout(callback, delayMs) as TimerHandle,
  cancelTimer = (handle: TimerHandle) => clearTimeout(handle),
}: {
  service: RefreshableService;
  now?: () => Date;
  scheduleTimer?: (callback: () => void, delayMs: number) => TimerHandle;
  cancelTimer?: (handle: TimerHandle) => void;
}): DailyMusicRefreshScheduler {
  if (!service || typeof service.refreshIfOutdated !== 'function') {
    throw new TypeError('service must expose refreshIfOutdated');
  }

  let handle: TimerHandle | undefined;

  function run(): void {
    Promise.resolve(service.refreshIfOutdated()).catch(() => {
      console.warn('[music] scheduled daily refresh failed; serving retained snapshots');
    });
  }

  function scheduleNext(): void {
    const delay = computeNextMorningRefreshDelay(now());
    handle = scheduleTimer(() => {
      run();
      scheduleNext();
    }, delay);
    // 不阻止进程自然退出
    handle?.unref?.();
  }

  return Object.freeze({
    start({ catchUp = true } = {}) {
      if (handle !== undefined) return;
      if (catchUp) run();
      scheduleNext();
    },
    stop() {
      if (handle === undefined) return;
      cancelTimer(handle);
      handle = undefined;
    },
  });
}
