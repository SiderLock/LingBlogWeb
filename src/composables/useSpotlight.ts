import { ref } from 'vue';

export function useSpotlight() {
  const mouseX = ref<string>('50%');
  const mouseY = ref<string>('50%');
  const isHovering = ref<boolean>(false);
  let leaveTimer: number | null = null;

  function onMouseMove(e: MouseEvent, el: HTMLElement) {
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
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
    isHovering.value = true;
    if (leaveTimer) {
      clearTimeout(leaveTimer);
      leaveTimer = null;
    }
  }

  function onMouseLeave() {
    // 延迟 150ms 检查，滚动时 mouseleave 会很快被 mouseenter 取消
    leaveTimer = window.setTimeout(() => {
      mouseX.value = '50%';
      mouseY.value = '50%';
      isHovering.value = false;
    }, 150);
  }

  return {
    mouseX,
    mouseY,
    isHovering,
    onMouseMove,
    onMouseEnter,
    onMouseLeave,
  };
}
