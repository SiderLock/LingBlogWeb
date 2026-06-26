import { ref } from 'vue';

export function useSpotlight() {
  const mouseX = ref<string>('50%');
  const mouseY = ref<string>('50%');
  const isHovering = ref<boolean>(false);

  function onMouseMove(e: MouseEvent, el: HTMLElement) {
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    mouseX.value = `${x.toFixed(2)}%`;
    mouseY.value = `${y.toFixed(2)}%`;
  }

  function onMouseEnter() {
    isHovering.value = true;
  }

  function onMouseLeave() {
    mouseX.value = '50%';
    mouseY.value = '50%';
    isHovering.value = false;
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
