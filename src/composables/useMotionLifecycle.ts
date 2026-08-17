import { getCurrentInstance, onUnmounted, readonly, ref } from 'vue';

export type MotionCleanup = () => void;

type LegacyMediaQueryList = MediaQueryList & {
  addListener?: (listener: (event: MediaQueryListEvent) => void) => void;
  removeListener?: (listener: (event: MediaQueryListEvent) => void) => void;
  addEventListener?: (type: 'change', listener: (event: MediaQueryListEvent) => void) => void;
  removeEventListener?: (type: 'change', listener: (event: MediaQueryListEvent) => void) => void;
};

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
  let visibilityListenerAttached = false;
  let removeMediaListener: MotionCleanup | null = null;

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

  function removeBrowserListeners() {
    if (canUseBrowserApis() && visibilityListenerAttached) {
      try {
        document.removeEventListener?.('visibilitychange', handleVisibilityChange);
      } catch {
        // Listener teardown must remain best-effort when a browser API is partially available.
      }
    }
    visibilityListenerAttached = false;

    if (removeMediaListener) {
      try {
        removeMediaListener();
      } catch {
        // Listener teardown must not prevent registered animation resources from stopping.
      }
    }
    removeMediaListener = null;
  }

  function start() {
    if (started) {
      return;
    }

    if (!canUseBrowserApis()) {
      return;
    }

    started = true;
    try {
      documentVisible.value = !document.hidden;
      if (typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', handleVisibilityChange);
        visibilityListenerAttached = true;
      }

      if (typeof window.matchMedia !== 'function') {
        return;
      }
      mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      reducedMotion.value = mediaQuery.matches;
      const legacyMediaQuery = mediaQuery as LegacyMediaQueryList;
      if (typeof legacyMediaQuery.addEventListener === 'function') {
        legacyMediaQuery.addEventListener('change', handleReducedMotionChange);
        removeMediaListener = () => {
          legacyMediaQuery.removeEventListener?.('change', handleReducedMotionChange);
        };
      } else if (typeof legacyMediaQuery.addListener === 'function') {
        legacyMediaQuery.addListener(handleReducedMotionChange);
        removeMediaListener = () => {
          legacyMediaQuery.removeListener?.(handleReducedMotionChange);
        };
      }
    } catch (error) {
      removeBrowserListeners();
      mediaQuery = null;
      started = false;
      throw error;
    }
  }

  function stop() {
    removeBrowserListeners();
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
