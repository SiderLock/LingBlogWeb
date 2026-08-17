import { onMounted, onUnmounted, watch, type Ref } from 'vue';
import { useMotionLifecycle } from './useMotionLifecycle';

export function useAnimationObserver(containerRef: Ref<HTMLElement | null>) {
  const lifecycle = useMotionLifecycle();
  lifecycle.start();
  let observer: IntersectionObserver | null = null;
  let sections: HTMLElement[] = [];

  function setSectionPaused(section: HTMLElement, paused: boolean) {
    section.querySelectorAll<HTMLElement>('[data-animate]').forEach((element) => {
      element.classList.toggle('animation-paused', paused);
    });
  }

  function syncPausedState() {
    const pausedByLifecycle = !lifecycle.documentVisible.value || lifecycle.reducedMotion.value;
    sections.forEach((section) => {
      if (pausedByLifecycle) {
        setSectionPaused(section, true);
        return;
      }
      const rect = section.getBoundingClientRect();
      const isVisible = rect.bottom >= 0 && rect.top <= window.innerHeight;
      setSectionPaused(section, !isVisible);
    });
  }

  function disconnectObserver() {
    observer?.disconnect();
    observer = null;
    sections = [];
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
          setSectionPaused(entry.target as HTMLElement, !entry.isIntersecting || !lifecycle.documentVisible.value || lifecycle.reducedMotion.value);
        });
      },
      { threshold: 0.1 }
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
