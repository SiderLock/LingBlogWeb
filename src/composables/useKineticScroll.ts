import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import Lenis from 'lenis';
import { TRACKS } from '../data/tracks.ts';
import { resolveTrackIndexFromScroll } from '../utils/trackGeometry.ts';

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

export function useKineticScroll(
  lenisRef?: Ref<Lenis | null>,
  onViewportResize?: (trackOffset: number) => void,
) {
  const scrollContainer = ref<HTMLElement | null>(null);
  const currentTrackIndex = ref(resolveTrackIndex(window.location.hash));
  const scrollTop = ref(0);
  const isRestoring = ref(false);
  let hashTimer: number | undefined;
  let resizeRafId: number | undefined;
  let restoreRafId: number | undefined;
  let nativeScrollRafId: number | undefined;
  let trackOffset = 0;
  // 轨道几何缓存：滚动期间布局是稳定的，逐帧管线读缓存，
  // 避免 getBoundingClientRect 与同帧样式写入相撞触发强制同步布局
  // （首滚卡顿的主要来源）。resize / 轨道内容挂载后由外部失效重建。
  let boundsCache: TrackBounds[] | null = null;
  let sectionResizeObserver: ResizeObserver | undefined;

  // 首页只需要视口高度，使用原生 resize 可避免为一个 ref 拉入整包 VueUse。
  const windowHeight = ref(window.innerHeight);

  function handleResize() {
    if (resizeRafId !== undefined) return;
    // 保存重排前的阅读位置；resize 后浏览器可能先钳制 scrollTop。
    const previousOffset = trackOffset;
    resizeRafId = requestAnimationFrame(() => {
      resizeRafId = undefined;
      windowHeight.value = window.innerHeight;
      boundsCache = null;
      onViewportResize?.(previousOffset);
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

  /** 逐帧管线专用：读缓存几何，零布局读取。
   *  缓存有效性必须与容器真实 scrollHeight 对账：任何内容级高度漂移
   *  （图片解码落定、字体替换、异步挂载）即便 ResizeObserver 漏报，
   *  这里也能在下一次读取时发现并重建，避免用过期几何判定轨道——
   *  那会让"视图明明在博客轨、判定却停在上一轨"（hash 显示旧轨、
   *  轨道内容迟迟不挂载）。容器尚未完成首次布局（全零几何）时返回
   *  null，调用方跳过本帧的轨道判定，而不是落到"最后一轨"兜底。 */
  function getTrackBoundsCached(): TrackBounds[] | null {
    const container = scrollContainer.value;
    boundsCache ??= getTrackBounds();
    if (container && !isBoundsAlignedWithContainer(boundsCache, container)) {
      boundsCache = getTrackBounds();
      if (!isBoundsAlignedWithContainer(boundsCache, container)) {
        boundsCache = null;
        return null;
      }
    }
    return boundsCache;
  }

  function isBoundsAlignedWithContainer(bounds: TrackBounds[], container: HTMLElement): boolean {
    if (!bounds.length) return false;
    const last = bounds[bounds.length - 1];
    // 容器 scrollHeight 末尾挂着回弹占位轨（dummy-loop-section），它不在
    // 轨道几何里，对账时必须把它的高度让出来，否则永远对不齐。
    const lastChild = container.lastElementChild;
    const trailing =
      lastChild instanceof HTMLElement && lastChild.classList.contains('dummy-loop-section')
        ? lastChild.offsetHeight
        : 0;
    return last.bottom > 0 && Math.abs(last.bottom + trailing - container.scrollHeight) <= 2;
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

  /** 逐帧管线专用：判定当前轨道。
   *  归属分区的规则与坑点集中在 utils/trackGeometry.ts，这里只负责取几何。 */
  function resolveTrackIndexFromScrollY(scrollY: number): number | null {
    return resolveTrackIndexFromScroll(
      getTrackBoundsCached(),
      windowHeight.value || window.innerHeight,
      scrollY,
    );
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
    if (resizeRafId !== undefined) return;
    scrollTop.value = scrollY;
    const targetTrack = resolveTrackIndexFromScrollY(scrollY);
    if (targetTrack === null) return; // 几何未就绪：不判定，也不写 hash
    trackOffset = Math.max(0, scrollY - (boundsCache?.[targetTrack]?.top ?? scrollY));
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
        lenisRef.value.resize();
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
