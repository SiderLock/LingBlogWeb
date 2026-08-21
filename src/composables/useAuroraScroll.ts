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

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function useAuroraScroll(
  scrollContainer: Ref<HTMLElement | null>,
  scrollTop: Ref<number>,
  windowHeight: Ref<number>,
  orbRefs: ReadonlyArray<Ref<HTMLElement | null>>,
) {
  const lifecycle = useMotionLifecycle();
  lifecycle.start();

  let trackTops: number[] = [];
  let maxScrollTop = 0;
  let rafId: number | null = null;
  let lastProgress = -1;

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
    // 几何变化后强制重写一帧
    lastProgress = -1;
    apply(scrollTop.value);
  }

  /** scrollTop → 轨道单位进度（0~4），相邻轨道间用 smoothstep 过渡。 */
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
    return Math.min(index + smoothstep(local), lastIndex);
  }

  function apply(scrollY: number) {
    if (!trackTops.length) return;
    const progress = progressAt(scrollY);
    if (Math.abs(progress - lastProgress) < 0.0004) return; // 静止时零写入
    lastProgress = progress;

    const viewportWidth = window.innerWidth;
    const viewportHeight = windowHeight.value || window.innerHeight;
    const offsetWidth = viewportWidth * CONTAINER_INSET_RATIO;
    const offsetHeight = viewportHeight * CONTAINER_INSET_RATIO;
    const fromIndex = Math.min(Math.floor(progress), TRACK_COUNT - 2);
    const f = progress - fromIndex;

    orbRefs.forEach((orbRef, orbIndex) => {
      const el = orbRef.value;
      const zones = ORB_ZONES[orbIndex];
      if (!el || !zones) return;
      const from = zones[fromIndex];
      const to = zones[fromIndex + 1];
      const x = lerp(from.x, to.x, f) * viewportWidth + offsetWidth;
      const y = lerp(from.y, to.y, f) * viewportHeight + offsetHeight;
      const scale = lerp(from.scale, to.scale, f);
      const opacity = lerp(from.opacity, to.opacity, f);
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
      el.style.opacity = opacity.toFixed(3);
    });
  }

  function cancelFrame() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function scheduleApply() {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      apply(scrollTop.value);
    });
  }

  // 滚动是唯一驱动力：没有 scroll 事件就没有任何写入。
  watch(scrollTop, () => {
    if (!lifecycle.documentVisible.value) return;
    scheduleApply();
  });

  // 页面恢复可见 / reduced-motion 切换后，把光斑摆回当前进度。
  watch([lifecycle.documentVisible, lifecycle.reducedMotion], () => {
    lastProgress = -1;
    apply(scrollTop.value);
  });

  // 视口高度变化（resize / 移动端地址栏收放）需要重建几何与坐标。
  watch(windowHeight, () => {
    refreshGeometry();
  });

  lifecycle.registerCleanup(cancelFrame);

  onMounted(() => {
    refreshGeometry();
  });

  return { refreshGeometry };
}
