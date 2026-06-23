import { ref, type Ref } from 'vue';
import { useScroll } from '@vueuse/core';
import { TOTAL_TRACKS, DEGREES_PER_TRACK } from '../data/tracks';

const currentTrack = ref(0);
const vinylRotation = ref(0);
const scrollProgress = ref(0);

/**
 * 滚动驱动的唱片交互
 * 监听右栏滚动容器，映射滚动进度到唱片旋转角度
 */
export function useVinylScroll(containerRef: Ref<HTMLElement | null>) {
  const { arrivedState, y } = useScroll(containerRef, {
    throttle: 16, // ~60fps
  });

  // 计算滚动进度 0~1
  function updateProgress() {
    const el = containerRef.value;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) return;
    scrollProgress.value = el.scrollTop / maxScroll;
  }

  // 计算当前轨道（基于 IntersectionObserver 或 scrollTop 区间判断）
  function updateCurrentTrack() {
    const el = containerRef.value;
    if (!el) return;
    const sectionHeight = el.clientHeight;
    const trackIndex = Math.round(el.scrollTop / sectionHeight);
    currentTrack.value = Math.max(0, Math.min(trackIndex, TOTAL_TRACKS - 1));
  }

  // 监听滚动事件
function onScroll() {
    updateProgress();
    updateCurrentTrack();
    // 进度映射到旋转角度：0~1 → 0~288°（4个间隔 × 72°）
    vinylRotation.value = scrollProgress.value * (TOTAL_TRACKS - 1) * DEGREES_PER_TRACK;
  }

  // 无限循环：滚动到克隆轨道后瞬间跳回开头
  function checkLoop() {
    const el = containerRef.value;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    // 接近底部（克隆轨道区域）时跳回
    if (el.scrollTop >= maxScroll - 10) {
      el.scrollTop = 0;
    }
  }

  // 滚动到指定轨道
  function scrollToTrack(index: number) {
    const el = containerRef.value;
    if (!el) return;
    const sectionHeight = el.clientHeight;
    el.scrollTo({
      top: index * sectionHeight,
      behavior: 'smooth',
    });
  }

  return {
    currentTrack,
    vinylRotation,
    scrollProgress,
    arrivedState,
    scrollTop: y,
    onScroll,
    checkLoop,
    scrollToTrack,
  };
}
