import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import Lenis from 'lenis';
import { TRACKS } from '../data/tracks.ts';

export function resolveTrackIndex(hash: string): number {
  const normalized = hash.replace(/^#/, '');
  const index = TRACKS.findIndex((track) => track.slug === normalized);
  return index >= 0 ? index : 0;
}

export function clampTrackIndex(index: number): number {
  return Math.min(Math.max(Math.round(index), 0), TRACKS.length - 1);
}

export interface TrackBounds {
  top: number;
  bottom: number;
  height: number;
}

export function useKineticScroll(lenisRef?: Ref<Lenis | null>) {
  const scrollContainer = ref<HTMLElement | null>(null);
  const currentTrackIndex = ref(resolveTrackIndex(window.location.hash));
  const scrollTop = ref(0);
  const isRestoring = ref(false);
  let hashTimer: number | undefined;
  let resizeRafId: number | undefined;
  let restoreRafId: number | undefined;
  let nativeScrollRafId: number | undefined;
  // 轨道几何缓存：滚动期间布局是稳定的，逐帧管线读缓存，
  // 避免 getBoundingClientRect 与同帧样式写入相撞触发强制同步布局
  // （首滚卡顿的主要来源）。resize / 轨道内容挂载后由外部失效重建。
  let boundsCache: TrackBounds[] | null = null;
  let sectionResizeObserver: ResizeObserver | undefined;

  // 首页只需要视口高度，使用原生 resize 可避免为一个 ref 拉入整包 VueUse。
  const windowHeight = ref(window.innerHeight);

  function handleResize() {
    if (resizeRafId !== undefined) return;
    resizeRafId = requestAnimationFrame(() => {
      resizeRafId = undefined;
      windowHeight.value = window.innerHeight;
      boundsCache = null;
    });
  }

  /**
   * 监听每条轨道自身的高度变化。懒挂载组件、图片解码、GitHub 热力图等
   * 异步内容落定都会让轨道几何漂移；只靠 resize/touchstart 失效缓存时，
   * 这些静默变化会残留过期几何——轨道判定、快捷舱高亮与切轨落点随之
   * 与真实位置错开。观察元素尺寸一变即失效，下一次读取自动现测。
   */
  function observeSectionSizes() {
    if (typeof ResizeObserver === 'undefined') return;
    sectionResizeObserver?.disconnect();
    sectionResizeObserver = undefined;
    const container = scrollContainer.value;
    if (!container) return;
    sectionResizeObserver = new ResizeObserver(() => {
      boundsCache = null;
    });
    for (const section of container.children) {
      if (section instanceof HTMLElement && section.classList.contains('snap-section')) {
        sectionResizeObserver.observe(section);
      }
    }
  }

  onMounted(() => {
    window.addEventListener('resize', handleResize, { passive: true });
    scrollContainer.value?.addEventListener('scroll', handleNativeScroll, { passive: true });
    // 空载时预热几何缓存：否则首滚第一帧的 rect 读取会撞上脏样式，
    // 触发强制同步布局（首滚卡顿来源之一）。
    getTrackBoundsCached();
    // 轨道尺寸后续漂移（异步内容/图片/字体）由 RO 兜底失效缓存。
    observeSectionSizes();
    // 字体加载完成后轨道高度可能变化，失效缓存令下次读取重建。
    try {
      void document.fonts.ready.then(() => {
        boundsCache = null;
      });
    } catch {
      // 老浏览器无 FontFaceSet，忽略
    }
  });

  function getTrackSections(): HTMLElement[] {
    if (!scrollContainer.value) return [];
    return Array.from(scrollContainer.value.children).filter((el): el is HTMLElement =>
      el instanceof HTMLElement && el.classList.contains('snap-section') && !el.classList.contains('dummy-loop-section'),
    );
  }

  function getTrackBounds(): TrackBounds[] {
    const container = scrollContainer.value;
    if (!container) return [];
    const containerRect = container.getBoundingClientRect();
    const scrollY = container.scrollTop;
    return getTrackSections().map((section) => {
      const rect = section.getBoundingClientRect();
      const top = rect.top - containerRect.top + scrollY;
      const bottom = top + rect.height;
      return { top, bottom, height: rect.height };
    });
  }

  /** 逐帧管线专用：读缓存几何，零布局读取。 */
  function getTrackBoundsCached(): TrackBounds[] {
    boundsCache ??= getTrackBounds();
    return boundsCache;
  }

  /** 轨道内容挂载/卸载改变 section 高度后，由调用方失效缓存。 */
  function invalidateTrackBounds() {
    boundsCache = null;
  }

  function getTrackTop(index: number): number {
    const bounds = getTrackBounds();
    if (!bounds.length) return index * windowHeight.value;
    return bounds[clampTrackIndex(index)]?.top ?? 0;
  }

  function resolveTrackIndexFromScrollY(scrollY: number): number {
    const bounds = getTrackBoundsCached();
    if (!bounds.length) return clampTrackIndex(scrollY / windowHeight.value);
    const viewport = windowHeight.value || window.innerHeight;
    const tolerance = 2;
    for (let i = 0; i < bounds.length; i += 1) {
      const start = bounds[i].top;
      const isTall = bounds[i].height > viewport + 1;
      const end = i < bounds.length - 1
        ? (isTall ? bounds[i + 1].top : (start + bounds[i + 1].top) / 2)
        : bounds[i].bottom;
      if (scrollY >= start - tolerance && scrollY < end) return i;
    }
    return bounds.length - 1;
  }

  function handleNativeScroll() {
    if (nativeScrollRafId !== undefined) return;
    nativeScrollRafId = requestAnimationFrame(() => {
      nativeScrollRafId = undefined;
      if (scrollContainer.value) onScrollUpdate(scrollContainer.value.scrollTop);
    });
  }

  // 由 Lenis rAF 循环每帧调用，统一收拢滚动数据源。
  // scrollTop 仍保持响应式（KineticString 振动强度 + 顶栏依赖）。
  // currentTrackIndex 仅在跨越轨道时触发响应式更新，避免逐帧 Vue 抖动。
  function onScrollUpdate(scrollY: number) {
    scrollTop.value = scrollY;
    const targetTrack = resolveTrackIndexFromScrollY(scrollY);
    if (currentTrackIndex.value !== targetTrack) {
      currentTrackIndex.value = targetTrack;
    }
  }

  // 轨道变化时同步 URL hash（debounce 避免频繁写入）。
  watch(currentTrackIndex, (idx) => {
    if (isRestoring.value) return;
    const slug = TRACKS[clampTrackIndex(idx)]?.slug;
    if (!slug) return;
    if (hashTimer !== undefined) clearTimeout(hashTimer);
    hashTimer = window.setTimeout(() => {
      if (window.location.hash !== `#${slug}`) {
        window.location.replace(`#${slug}`);
      }
    }, 150);
  });

  // 初始化：从 URL hash 恢复轨道。
  function restoreFromHash() {
    const idx = resolveTrackIndex(window.location.hash);
    if (idx === 0 || !scrollContainer.value) return;

    // Lenis 初始化时可能先上报一次 scrollY=0；撤销它排队的 #welcome，
    // 避免覆盖用户直接访问的深链接。
    if (hashTimer !== undefined) {
      clearTimeout(hashTimer);
      hashTimer = undefined;
    }
    isRestoring.value = true;
    const doScroll = () => {
      if (!scrollContainer.value || !windowHeight.value) {
        restoreRafId = requestAnimationFrame(doScroll);
        return;
      }
      const target = getTrackTop(idx);
      if (lenisRef?.value) {
        lenisRef.value.scrollTo(target, { immediate: true, force: true });
      } else {
        scrollContainer.value.scrollTo({ top: target, behavior: 'instant' as ScrollBehavior });
      }
      scrollTop.value = target;
      currentTrackIndex.value = idx;
      restoreRafId = requestAnimationFrame(() => {
        restoreRafId = undefined;
        isRestoring.value = false;
      });
    };
    doScroll();
  }

  onBeforeUnmount(() => {
    window.removeEventListener('resize', handleResize);
    scrollContainer.value?.removeEventListener('scroll', handleNativeScroll);
    sectionResizeObserver?.disconnect();
    sectionResizeObserver = undefined;
    if (nativeScrollRafId !== undefined) cancelAnimationFrame(nativeScrollRafId);
    if (hashTimer !== undefined) clearTimeout(hashTimer);
    if (resizeRafId !== undefined) cancelAnimationFrame(resizeRafId);
    if (restoreRafId !== undefined) cancelAnimationFrame(restoreRafId);
  });

  return {
    scrollContainer,
    currentTrackIndex,
    scrollTop,
    windowHeight,
    onScrollUpdate,
    restoreFromHash,
    isRestoring,
    getTrackBounds,
    getTrackTop,
    invalidateTrackBounds,
  };
}
