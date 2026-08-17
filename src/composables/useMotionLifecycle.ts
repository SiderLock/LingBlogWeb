import { getCurrentInstance, onUnmounted, readonly, ref } from 'vue';

export type MotionCleanup = () => void;

function canUseBrowserApis(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

/**
 * Coordinates motion resources owned by a component or scene.
 *
 * Register timer, requestAnimationFrame, observer, and Web Animations cleanup
 * callbacks here so a route change, hidden document, or component unmount does
 * not leave work running in the background.
 */
export function useMotionLifecycle() {
  const reducedMotion = ref(false);
  const documentVisible = ref(true);
  const cleanups = new Set<MotionCleanup>();
  let started = false;
  let mediaQuery: MediaQueryList | null = null;

  const handleVisibilityChange = () => {
    documentVisible.value = !document.hidden;
  };
  const handleReducedMotionChange = (event: MediaQueryListEvent) => {
    reducedMotion.value = event.matches;
  };

  function registerCleanup(cleanup: MotionCleanup): () => void {
    cleanups.add(cleanup);
    return () => {
      cleanups.delete(cleanup);
    };
  }

  function start() {
    if (started) {
      return;
    }
    started = true;

    if (!canUseBrowserApis()) {
      return;
    }

    documentVisible.value = !document.hidden;
    mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion.value = mediaQuery.matches;
    document.addEventListener('visibilitychange', handleVisibilityChange);
    mediaQuery.addEventListener('change', handleReducedMotionChange);
  }

  function stop() {
    if (canUseBrowserApis()) {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      mediaQuery?.removeEventListener('change', handleReducedMotionChange);
    }
    mediaQuery = null;
    started = false;

    const registeredCleanups = [...cleanups];
    cleanups.clear();
    registeredCleanups.forEach((cleanup) => {
      try {
        cleanup();
      } catch {
        // A failed cleanup must not prevent other animation resources from stopping.
      }
    });
  }

  if (getCurrentInstance()) {
    onUnmounted(stop);
  }

  return {
    reducedMotion: readonly(reducedMotion),
    documentVisible: readonly(documentVisible),
    start,
    stop,
    registerCleanup,
  };
}
