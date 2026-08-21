import { onMounted, watch, type Ref } from 'vue';
import { useMotionLifecycle } from './useMotionLifecycle';

export interface AuroraStop {
  /** 光斑中心 X，占视口宽度比例（0~1） */
  x: number;
  /** 光斑中心 Y，占视口高度比例（0~1） */
  y: number;
  /** 光斑缩放 */
  scale: number;
  /** 光斑不透明度（内容轨道主动压暗，给正文让出可读性） */
  opacity: number;
}

/**
 * 滚动联动分区极光：每个轨道为每个光斑定义一个"光区"（位置/缩放/透明度），
 * 光斑随滚动进度在相邻轨道的光区之间插值漂移；停下即完全静止——
 * 空载时没有任何 CSS 动画，GPU 零开销。
 *
 * 光斑顺序：1 暖阳 (--aurora-1) · 2 青岚 (--aurora-2) · 3 金沙 (--aurora-3)
 * 5 个停点对应轨道 0~4（欢迎/关于我/博客/友链/编年史）。
 */
const ORB_ZONES: AuroraStop[][] = [
  // 光斑 1 · 暖阳
  [
    { x: 0.24, y: 0.24, scale: 1, opacity: 0.95 },
    { x: 0.15, y: 0.56, scale: 0.92, opacity: 0.85 },
    { x: 0.1, y: 0.3, scale: 0.8, opacity: 0.6 },
    { x: 0.14, y: 0.62, scale: 0.86, opacity: 0.66 },
    { x: 0.26, y: 0.78, scale: 0.9, opacity: 0.72 },
  ],
  // 光斑 2 · 青岚
  [
    { x: 0.84, y: 0.56, scale: 1, opacity: 0.9 },
    { x: 0.88, y: 0.28, scale: 0.95, opacity: 0.8 },
    { x: 0.9, y: 0.68, scale: 0.8, opacity: 0.55 },
    { x: 0.84, y: 0.4, scale: 0.9, opacity: 0.6 },
    { x: 0.72, y: 0.22, scale: 0.95, opacity: 0.75 },
  ],
  // 光斑 3 · 金沙
  [
    { x: 0.55, y: 0.88, scale: 1, opacity: 0.85 },
    { x: 0.62, y: 0.72, scale: 0.9, opacity: 0.72 },
    { x: 0.48, y: 0.92, scale: 0.76, opacity: 0.5 },
    { x: 0.56, y: 0.16, scale: 0.8, opacity: 0.55 },
    { x: 0.44, y: 0.5, scale: 0.85, opacity: 0.6 },
  ],
];

const TRACK_COUNT = ORB_ZONES[0].length;

/** .aurora-bg 的 inset: -10% 使容器原点位于视口 (-10%, -10%)，坐标需补偿。 */
const CONTAINER_INSET_RATIO = 0.1;

/**
 * Catmull-Rom 样条插值：光斑路径穿过全部轨道光区停点且一阶导连续。
 * 单轨切换与跨多轨跳转（灵动快捷舱直达）都不会出现路径折角或速度突变。
 */
function catmullRom(p0: number, p1: number, p2: number, p3: number, f: number): number {
  const f2 = f * f;
  const f3 = f2 * f;
  return 0.5 * (
    2 * p1
    + (p2 - p0) * f
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2
    + (3 * p1 - p0 - 3 * p2 + p3) * f3
  );
}

export function useAuroraScroll(
  scrollContainer: Ref<HTMLElement | null>,
  scrollTop: Ref<number>,
  windowHeight: Ref<number>,
  orbRefs: ReadonlyArray<Ref<HTMLElement | null>>,
  trackLayerEls?: ReadonlyArray<HTMLElement | null>,
) {
  const lifecycle = useMotionLifecycle();
  lifecycle.start();

  let trackTops: number[] = [];
  let maxScrollTop = 0;
  let lastProgress = -1;
  // 每个色层上一次写入的透明度，避免逐帧重复写样式。
  const layerOpacityCache: number[] = [];

  /**
   * 刷新轨道几何缓存。用 offsetTop 而非 getBoundingClientRect：
   * 轨道布局只在挂载/resize 时变化，缓存后滚动期间零布局读取。
   * 轨道内容异步挂载后（mountedTracks 变化）由调用方重新触发。
   */
  function refreshGeometry() {
    const container = scrollContainer.value;
    if (!container) return;
    const sections = Array.from(container.children).filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement
        && el.classList.contains('snap-section')
        && !el.classList.contains('dummy-loop-section'),
    );
    trackTops = sections.map((section) => section.offsetTop);
    maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight);
    // 几何变化后强制重写一帧并直接落位（不做追赶）
    lastProgress = -1;
    setTarget(scrollTop.value, true);
  }

  /**
   * scrollTop → 轨道单位进度（0~4）。
   * 线性映射、不加二次缓动：Lenis 的 scrollTo 自带 easeOutQuart 阻尼，
   * 这里若再叠一层 smoothstep，光斑会与页面错位（起步滞后、中段猛追），
   * 观感就是"不平滑"。光区严格与内容同帧同速。
   */
  function progressAt(scrollY: number): number {
    const count = trackTops.length;
    if (!count) return 0;
    const lastIndex = count - 1;
    let index = lastIndex;
    for (let i = 0; i < lastIndex; i += 1) {
      if (scrollY < trackTops[i + 1]) {
        index = i;
        break;
      }
    }
    const start = trackTops[index];
    const end = index < lastIndex ? trackTops[index + 1] : Math.max(start + 1, maxScrollTop);
    const local = Math.min(Math.max((scrollY - start) / (end - start), 0), 1);
    return Math.min(index + local, lastIndex);
  }

  function render(progress: number) {
    if (!trackTops.length) return;
    if (Math.abs(progress - lastProgress) < 0.0004) return; // 静止时零写入
    lastProgress = progress;

    const viewportWidth = window.innerWidth;
    const viewportHeight = windowHeight.value || window.innerHeight;
    const offsetWidth = viewportWidth * CONTAINER_INSET_RATIO;
    const offsetHeight = viewportHeight * CONTAINER_INSET_RATIO;
    const fromIndex = Math.min(Math.floor(progress), TRACK_COUNT - 2);
    const f = progress - fromIndex;
    // 样条取样索引：端点外做钳制，保证首尾轨道也能取到四个控制点。
    const stopAt = (zones: AuroraStop[], k: number) => zones[Math.min(Math.max(k, 0), TRACK_COUNT - 1)];

    orbRefs.forEach((orbRef, orbIndex) => {
      const el = orbRef.value;
      const zones = ORB_ZONES[orbIndex];
      if (!el || !zones) return;
      const p0 = stopAt(zones, fromIndex - 1);
      const p1 = zones[fromIndex];
      const p2 = stopAt(zones, fromIndex + 1);
      const p3 = stopAt(zones, fromIndex + 2);
      const x = catmullRom(p0.x, p1.x, p2.x, p3.x, f) * viewportWidth + offsetWidth;
      const y = catmullRom(p0.y, p1.y, p2.y, p3.y, f) * viewportHeight + offsetHeight;
      const scale = Math.max(0.2, catmullRom(p0.scale, p1.scale, p2.scale, p3.scale, f));
      const opacity = Math.min(1, Math.max(0, catmullRom(p0.opacity, p1.opacity, p2.opacity, p3.opacity, f)));
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
      el.style.opacity = opacity.toFixed(3);
    });

    // 轨道色层：主题色随光区滚动连续混合。第 i 层在自己轨道处不透明度为 1，
    // 向相邻轨道线性衰减到 0——滚动到两轨中间时恰好两色各半，形成平滑过渡。
    if (trackLayerEls && trackLayerEls.length) {
      for (let i = 0; i < trackLayerEls.length; i += 1) {
        const layer = trackLayerEls[i];
        if (!layer) continue;
        const o = Math.min(1, Math.max(0, 1 - Math.abs(progress - i)));
        const cached = layerOpacityCache[i] ?? -1;
        if (Math.abs(o - cached) < 0.002) continue;
        layerOpacityCache[i] = o;
        layer.style.opacity = o.toFixed(3);
        // 完全透明时退出合成，只保留正在混合的层
        layer.style.visibility = o > 0.002 ? 'visible' : 'hidden';
      }
    }
  }

  // === 追赶模型：滚动只更新"目标进度"，光区以自己的节奏平滑收敛 ===
  // 帧率无关的指数平滑（rAF 时间戳驱动），收敛速率约 3.2/s。
  // 同时做帧成本监测：连续慢帧自动切入轻量模式并记住选择。
  let targetProgress = 0;
  let displayedProgress = 0;
  let chaseRafId: number | null = null;
  let lastChaseTs = 0;
  let slowFrames = 0;
  let liteMode = false;
  const liteBgEl = (): HTMLElement | null => document.querySelector('.aurora-bg');

  function setLiteMode(on: boolean) {
    if (liteMode === on) return;
    liteMode = on;
    liteBgEl()?.classList.toggle('aurora-lite', on);
    try { sessionStorage.setItem('aurora-lite', on ? '1' : '0'); } catch { /* 隐私模式忽略 */ }
  }

  function cancelChase() {
    if (chaseRafId !== null) {
      cancelAnimationFrame(chaseRafId);
      chaseRafId = null;
    }
    lastChaseTs = 0;
  }

  function chaseStep(ts: number) {
    chaseRafId = null;
    const dt = lastChaseTs > 0 ? Math.min((ts - lastChaseTs) / 1000, 0.064) : 0.0166;
    lastChaseTs = ts;

    // 帧成本监测：连续掉帧（dt>26ms）累计到阈值 → 轻量模式
    if (dt > 0.026) slowFrames += 1;
    else slowFrames = Math.max(0, slowFrames - 2);
    if (!liteMode && slowFrames > 40) setLiteMode(true);

    const diff = targetProgress - displayedProgress;
    if (Math.abs(diff) < 0.0015) {
      displayedProgress = targetProgress;
      render(displayedProgress);
      lastChaseTs = 0;
      return; // 已收敛：停止循环，回到零开销状态
    }
    const rate = liteMode ? 6 : 3.2; // 轻量模式更快收敛，缩短高负载窗口
    displayedProgress += diff * (1 - Math.exp(-dt * rate));
    render(displayedProgress);
    chaseRafId = requestAnimationFrame(chaseStep);
  }

  function setTarget(scrollY: number, immediate = false) {
    targetProgress = progressAt(scrollY);
    if (immediate || lifecycle.reducedMotion.value) {
      cancelChase();
      displayedProgress = targetProgress;
      render(displayedProgress);
      return;
    }
    if (chaseRafId === null) chaseRafId = requestAnimationFrame(chaseStep);
  }

  // 滚动只推进目标进度；sync watcher 保证目标当帧更新，
  // 光区的实际落位交给追赶循环（收敛后自动停，静止零开销）。
  watch(scrollTop, (val) => {
    if (!lifecycle.documentVisible.value) return;
    setTarget(val);
  }, { flush: 'sync' });

  // 页面恢复可见 / reduced-motion 切换后，把光斑摆回当前进度。
  watch([lifecycle.documentVisible, lifecycle.reducedMotion], () => {
    setTarget(scrollTop.value, true);
  });

  // 视口高度变化（resize / 移动端地址栏收放）需要重建几何与坐标。
  watch(windowHeight, () => {
    refreshGeometry();
  });

  lifecycle.registerCleanup(cancelChase);

  onMounted(() => {
    // 会话内已判定轻量模式的设备，挂载即应用
    try { liteMode = sessionStorage.getItem('aurora-lite') === '1'; } catch { /* 忽略 */ }
    if (liteMode) liteBgEl()?.classList.add('aurora-lite');
    refreshGeometry();
  });

  return { refreshGeometry };
}
