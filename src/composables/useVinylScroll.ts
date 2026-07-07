import { ref, computed, watch, type Ref } from 'vue';
import { useScroll, useWindowSize } from '@vueuse/core';
import Lenis from 'lenis';
import { TRACKS } from '../data/tracks';

export function useVinylScroll(lenisRef?: Ref<Lenis | null>) {
  const scrollContainer = ref<HTMLElement | null>(null);
  const currentTrackIndex = ref(0);
  const isRestoring = ref(false);
  let hashTimer: number | undefined;

  const { y } = useScroll(scrollContainer);
  const { height: windowHeight } = useWindowSize();

  // 滚动进度 0~1（整个右栏）
  const scrollProgress = computed(() => {
    if (!scrollContainer.value || !windowHeight.value) return 0;
    const maxScroll = scrollContainer.value.scrollHeight - scrollContainer.value.clientHeight;
    if (maxScroll <= 0) return 0;
    return scrollContainer.value.scrollTop / maxScroll;
  });

  // 当前轨道（0-4）
  watch(y, (newY) => {
    if (!windowHeight.value) return;
    currentTrackIndex.value = Math.round(newY / windowHeight.value);
  });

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
    scrollTop: y,
    windowHeight,
    scrollProgress,
    restoreFromHash,
    isRestoring,
  };
}
