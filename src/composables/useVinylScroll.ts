import { ref, watch, type Ref } from 'vue';
import { useWindowSize } from '@vueuse/core';
import Lenis from 'lenis';
import { TRACKS } from '../data/tracks';

export function useVinylScroll(lenisRef?: Ref<Lenis | null>) {
  const scrollContainer = ref<HTMLElement | null>(null);
  const currentTrackIndex = ref(0);
  const scrollTop = ref(0);
  const isRestoring = ref(false);
  let hashTimer: number | undefined;

  const { height: windowHeight } = useWindowSize();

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
      isRestoring.value = true;
      const doScroll = () => {
        if (!scrollContainer.value || !windowHeight.value) {
          requestAnimationFrame(doScroll);
          return;
        }
        const target = idx * windowHeight.value;
        // 优先使用 Lenis scrollTo 以同步引擎内部状态
        if (lenisRef?.value) {
          lenisRef.value.scrollTo(target, { immediate: true });
        } else {
          scrollContainer.value.scrollTo({ top: target, behavior: 'instant' as ScrollBehavior });
        }
        currentTrackIndex.value = idx;
        requestAnimationFrame(() => { isRestoring.value = false; });
      };
      doScroll();
    }
  }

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
