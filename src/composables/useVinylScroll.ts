import { ref, computed, watch } from 'vue';
import { useScroll, useWindowSize } from '@vueuse/core';

export function useVinylScroll() {
  const scrollContainer = ref<HTMLElement | null>(null);
  const currentTrackIndex = ref(0);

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

  return {
    scrollContainer,
    currentTrackIndex,
    scrollTop: y,
    windowHeight,
    scrollProgress,
  };
}
