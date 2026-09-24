// @ts-nocheck — JS→TS 迁移阶段暂不收紧隐式 any；后续按模块补类型
const DAY_MS = 86_400_000;
// 北京时间固定 UTC+8（无夏令时）：当地 06:00 == 前一日 22:00 UTC。
const SIX_AM_CST_UTC_OFFSET_MS = 22 * 3_600_000;

/**
 * 计算距离下一个北京时间 06:00 的毫秒数。
 * 以 UTC 当日为锚构造 22:00 UTC 时间点，已过则顺延一天。
 */
export function computeNextMorningRefreshDelay(now = new Date()) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new TypeError('now must be a valid Date');
  }
  const utcMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  let candidate = utcMidnight + SIX_AM_CST_UTC_OFFSET_MS;
  if (candidate <= now.getTime()) candidate += DAY_MS;
  return candidate - now.getTime();
}

/**
 * 每日推荐定时刷新器：每天北京时间 06:00 触发一次快照刷新。
 *
 * - start({ catchUp }) 启动时先补跑一次 refreshIfOutdated：当日缓存仍新鲜时
 *   service 会直接命中同日快照，不会调用 CLI，因此 nodemon 频繁重启也安全；
 * - 到点触发与补跑共用同一个合并入口，并发天然去重；
 * - 刷新失败保留既有快照（3 天保留窗口内继续对外服务），只记录无敏感字段的告警。
 */
export function createDailyMusicRefreshScheduler({
  service,
  now = () => new Date(),
  scheduleTimer = (callback, delayMs) => setTimeout(callback, delayMs),
  cancelTimer = (handle) => clearTimeout(handle),
} = {}) {
  if (!service || typeof service.refreshIfOutdated !== 'function') {
    throw new TypeError('service must expose refreshIfOutdated');
  }

  let handle;

  function run() {
    Promise.resolve(service.refreshIfOutdated()).catch(() => {
      console.warn('[music] scheduled daily refresh failed; serving retained snapshots');
    });
  }

  function scheduleNext() {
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
