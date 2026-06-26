import { onMounted, onUnmounted, type Ref } from 'vue';

export function useAnimationObserver(containerRef: Ref<HTMLElement | null>) {
  let observer: IntersectionObserver | null = null;

  function initObserver() {
    if (!containerRef.value) return;

    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const animateElements = entry.target.querySelectorAll('[data-animate]');
          animateElements.forEach((el) => {
            if (entry.isIntersecting) {
              el.classList.remove('animation-paused');
            } else {
              el.classList.add('animation-paused');
            }
          });
        });
      },
      { threshold: 0.1 }
    );

    const sections = containerRef.value.querySelectorAll('.snap-section');
    sections.forEach((section) => observer?.observe(section));
  }

  onMounted(() => {
    initObserver();
  });

  onUnmounted(() => {
    observer?.disconnect();
  });

  return { initObserver };
}
