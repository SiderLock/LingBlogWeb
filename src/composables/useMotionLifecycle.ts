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
  let removeVisibilityListener: MotionCleanup | null = null;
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
    if (removeVisibilityListener) {
      try {
        removeVisibilityListener();
      } catch {
        // Listener teardown must remain best-effort when a browser API is partially available.
      }
    }
    removeVisibilityListener = null;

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
      const documentTarget = document;
      const addVisibilityListener = documentTarget.addEventListener;
      const removeVisibilityListenerFromDocument = documentTarget.removeEventListener;
      if (
        typeof addVisibilityListener === 'function'
        && typeof removeVisibilityListenerFromDocument === 'function'
      ) {
        addVisibilityListener.call(documentTarget, 'visibilitychange', handleVisibilityChange);
        removeVisibilityListener = () => {
          removeVisibilityListenerFromDocument.call(documentTarget, 'visibilitychange', handleVisibilityChange);
        };
      }

      if (typeof window.matchMedia !== 'function') {
        return;
      }
      mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      reducedMotion.value = mediaQuery.matches;
      const legacyMediaQuery = mediaQuery as LegacyMediaQueryList;
      const addMediaEventListener = legacyMediaQuery.addEventListener;
      const removeMediaEventListener = legacyMediaQuery.removeEventListener;
      const addLegacyMediaListener = legacyMediaQuery.addListener;
      const removeLegacyMediaListener = legacyMediaQuery.removeListener;
      if (
        typeof addMediaEventListener === 'function'
        && typeof removeMediaEventListener === 'function'
      ) {
        addMediaEventListener.call(legacyMediaQuery, 'change', handleReducedMotionChange);
        removeMediaListener = () => {
          removeMediaEventListener.call(legacyMediaQuery, 'change', handleReducedMotionChange);
        };
      } else if (
        typeof addLegacyMediaListener === 'function'
        && typeof removeLegacyMediaListener === 'function'
      ) {
        addLegacyMediaListener.call(legacyMediaQuery, handleReducedMotionChange);
        removeMediaListener = () => {
          removeLegacyMediaListener.call(legacyMediaQuery, handleReducedMotionChange);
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
