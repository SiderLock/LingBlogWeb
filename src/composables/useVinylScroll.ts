import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import Lenis from 'lenis';
import { TRACKS } from '../data/tracks';

export function useVinylScroll(lenisRef?: Ref<Lenis | null>) {
  const scrollContainer = ref<HTMLElement | null>(null);
  const hash = window.location.hash.replace('#', '');
  const hashTrackIndex = TRACKS.findIndex((track) => track.slug === hash);
  const currentTrackIndex = ref(hashTrackIndex >= 0 ? hashTrackIndex : 0);
  const scrollTop = ref(0);
  const isRestoring = ref(false);
  let hashTimer: number | undefined;
  let resizeRafId: number | undefined;
  let restoreRafId: number | undefined;

  // 首页只需要视口高度，使用原生 resize 可避免为一个 ref 拉入整包 VueUse。
  const windowHeight = ref(window.innerHeight);

  function handleResize() {
    if (resizeRafId !== undefined) return;
    resizeRafId = requestAnimationFrame(() => {
      resizeRafId = undefined;
      windowHeight.value = window.innerHeight;
    });
  }

  onMounted(() => window.addEventListener('resize', handleResize, { passive: true }));

  // 由 Lenis rAF 循环每帧调用，统一收拢滚动数据源
  // scrollTop 仍保持响应式（KineticString 振动强度 + showTopBar 依赖）
  // currentTrackIndex 仅在跨越轨道时触发响应式更新，避免逐帧 Vue 抖动
  function onScrollUpdate(scrollY: number) {
    scrollTop.value = scrollY;
    if (!windowHeight.value) return;
    const targetTrack = Math.round(scrollY / windowHeight.value);
    if (currentTrackIndex.value !== targetTrack) {
      currentTrackIndex.value = targetTrack;
    }
  }

  // 轨道变化时同步 URL hash（debounce 避免频繁写入）
  watch(currentTrackIndex, (idx) => {
    if (isRestoring.value) return;
    const clamped = Math.min(Math.max(idx, 0), TRACKS.length - 1);
    const slug = TRACKS[clamped]?.slug;
    if (!slug) return;
    if (hashTimer) clearTimeout(hashTimer);
    hashTimer = window.setTimeout(() => {
      if (window.location.hash !== `#${slug}`) {
        window.location.replace(`#${slug}`);
      }
    }, 150);
  });

  // 初始化：从 URL hash 恢复轨道
  function restoreFromHash() {
    const hash = window.location.hash.replace('#', '');
    const idx = TRACKS.findIndex(t => t.slug === hash);
    if (idx >= 0 && scrollContainer.value) {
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
        const target = idx * windowHeight.value;
        // 优先使用 Lenis scrollTo 以同步引擎内部状态
        if (lenisRef?.value) {
          lenisRef.value.scrollTo(target, { immediate: true });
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
  }

  onBeforeUnmount(() => {
    window.removeEventListener('resize', handleResize);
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
  };
}
