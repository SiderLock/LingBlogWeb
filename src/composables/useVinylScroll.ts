import { ref, computed, watch } from 'vue';
import { useScroll, useWindowSize } from '@vueuse/core';

export function useVinylScroll() {
  const scrollContainer = ref<HTMLElement | null>(null);
  const currentTrackIndex = ref(0);

  // 追踪右侧容器的原生滚动位置
  const { y } = useScroll(scrollContainer);

  // 使用全局视口高度作为基准
  const { height: windowHeight } = useWindowSize();

  // 1:1 物理映射：每往下滚动一屏高度(100vh)，唱片旋转 72 度
  const vinylRotation = computed(() => {
    if (!windowHeight.value) return 0;
    return (y.value / windowHeight.value) * 72;
  });

  // 监听滚动高度，处理轨道高亮与触底大循环机制
  watch(y, (newY) => {
    if (!windowHeight.value) return;

    // 更新当前所处的轨道区间
    currentTrackIndex.value = Math.round(newY / windowHeight.value);

    // 检测触底循环：当滚动深度超过第四轨（> 4.1 倍屏高），立刻触发平滑回滚
    if (newY > windowHeight.value * 4.1) {
      if (scrollContainer.value) {
        scrollContainer.value.scrollTo({
          top: 0,
          behavior: 'smooth',
        });
      }
    }
  });

  return {
    scrollContainer,
    currentTrackIndex,
    scrollTop: y,
    windowHeight,
    vinylRotation,
  };
}
