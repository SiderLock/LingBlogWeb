import { onMounted, onUnmounted, watch, type Ref } from 'vue';
import { useMotionLifecycle } from './useMotionLifecycle';

export function useAnimationObserver(containerRef: Ref<HTMLElement | null>) {
  const lifecycle = useMotionLifecycle();
  lifecycle.start();
  let observer: IntersectionObserver | null = null;
  let sections: HTMLElement[] = [];
  const visibleSections = new Set<HTMLElement>();

  function setSectionPaused(section: HTMLElement, paused: boolean) {
    // 标在轨道上：后挂载的内容和伪元素也继承暂停规则，无需遍历整棵 DOM。
    section.classList.toggle('animation-paused', paused);
  }

  function syncPausedState() {
    const pausedByLifecycle = !lifecycle.documentVisible.value || lifecycle.reducedMotion.value;
    sections.forEach((section) => {
      if (!observer) {
        const rect = section.getBoundingClientRect();
        const viewport = containerRef.value?.getBoundingClientRect();
        const isVisible = rect.bottom > (viewport?.top ?? 0) && rect.top < (viewport?.bottom ?? window.innerHeight);
        setSectionPaused(section, pausedByLifecycle || !isVisible);
      } else {
        setSectionPaused(section, pausedByLifecycle || !visibleSections.has(section));
      }
    });
  }

  function disconnectObserver() {
    observer?.disconnect();
    observer = null;
    sections.forEach((section) => section.classList.remove('animation-paused'));
    sections = [];
    visibleSections.clear();
  }

  function initObserver() {
    disconnectObserver();
    const container = containerRef.value;
    if (!container) return;

    sections = [...container.querySelectorAll<HTMLElement>('.snap-section')];
    if (typeof IntersectionObserver === 'undefined') {
      syncPausedState();
      return;
    }

    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const section = entry.target as HTMLElement;
          // 边界相接但相交面积为零时仍可能 isIntersecting，不能唤醒下一轨。
          const visible = entry.isIntersecting && entry.intersectionRatio >= 0.001;
          if (visible) visibleSections.add(section);
          else visibleSections.delete(section);
          setSectionPaused(section, !visible || !lifecycle.documentVisible.value || lifecycle.reducedMotion.value);
        });
      },
      { root: container, threshold: [0, 0.001] }
    );

    sections.forEach((section) => observer?.observe(section));
    syncPausedState();
  }

  onMounted(() => {
    initObserver();
  });

  watch([lifecycle.documentVisible, lifecycle.reducedMotion], syncPausedState);

  lifecycle.registerCleanup(disconnectObserver);

  onUnmounted(() => {
    disconnectObserver();
    lifecycle.stop();
  });

  return { initObserver };
}
