import { ref, watch } from 'vue';
import { useMotionLifecycle } from './useMotionLifecycle';

export function useSpotlight() {
  const lifecycle = useMotionLifecycle();
  lifecycle.start();
  const mouseX = ref<string>('50%');
  const mouseY = ref<string>('50%');
  const isHovering = ref<boolean>(false);
  let leaveTimer: number | null = null;
  let activeElement: HTMLElement | null = null;

  function resetSpotlight() {
    if (leaveTimer !== null) {
      window.clearTimeout(leaveTimer);
      leaveTimer = null;
    }
    mouseX.value = '50%';
    mouseY.value = '50%';
    isHovering.value = false;
    activeElement?.style.setProperty('--spotlight-opacity', '0');
    activeElement = null;
  }

  function onMouseMove(e: MouseEvent, el: HTMLElement) {
    if (!lifecycle.documentVisible.value || lifecycle.reducedMotion.value) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    if (activeElement && activeElement !== el) {
      activeElement.style.setProperty('--spotlight-opacity', '0');
    }
    activeElement = el;
    mouseX.value = `${x.toFixed(2)}%`;
    mouseY.value = `${y.toFixed(2)}%`;
    if (!isHovering.value) isHovering.value = true;
    
    // 取消待定的 leave 事件
    if (leaveTimer) {
      clearTimeout(leaveTimer);
      leaveTimer = null;
    }
  }

  function onMouseEnter() {
    if (!lifecycle.documentVisible.value || lifecycle.reducedMotion.value) return;
    isHovering.value = true;
    if (leaveTimer) {
      clearTimeout(leaveTimer);
      leaveTimer = null;
    }
  }

  function onMouseLeave() {
    if (!lifecycle.documentVisible.value || lifecycle.reducedMotion.value) {
      resetSpotlight();
      return;
    }
    if (leaveTimer !== null) window.clearTimeout(leaveTimer);
    // 延迟 150ms 检查，滚动时 mouseleave 会很快被 mouseenter 取消
    leaveTimer = window.setTimeout(() => {
      leaveTimer = null;
      resetSpotlight();
    }, 150);
  }

  watch([lifecycle.documentVisible, lifecycle.reducedMotion], ([visible, reduced]) => {
    if (!visible || reduced) resetSpotlight();
  });

  lifecycle.registerCleanup(resetSpotlight);

  return {
    mouseX,
    mouseY,
    isHovering,
    onMouseMove,
    onMouseEnter,
    onMouseLeave,
  };
}
