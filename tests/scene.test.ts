import assert from 'node:assert/strict';
import test from 'node:test';
import { createPinia, setActivePinia } from 'pinia';
import { createRenderer, defineComponent } from 'vue';
import { useMotionLifecycle } from '../src/composables/useMotionLifecycle.ts';
import { useSceneStore } from '../src/stores/scene.ts';

function createSceneStore() {
  setActivePinia(createPinia());
  return useSceneStore();
}

test('scene starts in the home scene with an idle transition', () => {
  const scene = createSceneStore();

  assert.equal(scene.mode, 'home');
  assert.equal(scene.transitionPhase, 'idle');
  assert.equal(scene.fromMode, null);
  assert.equal(scene.toMode, null);
  assert.equal(scene.targetRoute, null);
  assert.equal(scene.generation, 0);
});

test('scene transitions advance monotonically and reject stale updates', () => {
  const scene = createSceneStore();
  const firstGeneration = scene.beginTransition('public', '/blog');
  const secondGeneration = scene.beginTransition('admin', '/admin-guanli');

  assert.equal(firstGeneration, 1);
  assert.equal(secondGeneration, 2);
  assert.equal(scene.fromMode, 'home');
  assert.equal(scene.toMode, 'admin');
  assert.equal(scene.targetRoute, '/admin-guanli');
  assert.equal(scene.transitionPhase, 'exiting');
  assert.equal(scene.setTransitionPhase('swapping', firstGeneration), false);
  assert.equal(scene.transitionPhase, 'exiting');
  assert.equal(scene.setTransitionPhase('swapping', secondGeneration), true);
  assert.equal(scene.setTransitionPhase('entering', secondGeneration), true);
  assert.equal(scene.completeTransition(secondGeneration), true);
  assert.equal(scene.mode, 'admin');
  assert.equal(scene.transitionPhase, 'idle');
  assert.equal(scene.fromMode, null);
  assert.equal(scene.toMode, null);
  assert.equal(scene.targetRoute, null);
});

test('scene records document environment signals independently of transitions', () => {
  const scene = createSceneStore();

  scene.setDocumentVisible(false);
  scene.setReducedMotion(true);

  assert.equal(scene.documentVisible, false);
  assert.equal(scene.reducedMotion, true);
});

test('scene cancellation restores the source mode and invalidates active callbacks', () => {
  const scene = createSceneStore();
  const generation = scene.beginTransition('public', '/timeline');

  assert.equal(scene.setTransitionPhase('swapping', generation), true);
  assert.equal(scene.cancelTransition(generation), true);
  assert.equal(scene.mode, 'home');
  assert.equal(scene.fromMode, null);
  assert.equal(scene.toMode, null);
  assert.equal(scene.targetRoute, null);
  assert.equal(scene.transitionPhase, 'idle');
  assert.equal(scene.generation, generation + 1);
  assert.equal(scene.completeTransition(generation), false);
});

test('motion lifecycle runs registered cleanup callbacks once when stopped', () => {
  const lifecycle = useMotionLifecycle();
  let cleanupCount = 0;

  lifecycle.registerCleanup(() => {
    cleanupCount += 1;
  });
  lifecycle.stop();
  lifecycle.stop();

  assert.equal(cleanupCount, 1);
});

interface BrowserMock {
  document: {
    hidden: boolean;
    addCount: number;
    removeCount: number;
    listenerCount: number;
    addEventListener(type: string, listener: () => void): void;
    removeEventListener(type: string, listener: () => void): void;
    dispatchVisibilityChange(): void;
  };
  mediaQuery: {
    matches: boolean;
    addCount: number;
    removeCount: number;
    listenerCount: number;
    addEventListener(type: string, listener: (event: { matches: boolean }) => void): void;
    removeEventListener(type: string, listener: (event: { matches: boolean }) => void): void;
    dispatchChange(matches: boolean): void;
  };
  window: {
    matchMedia(query: string): BrowserMock['mediaQuery'];
  };
}

function createBrowserMock(): BrowserMock {
  const visibilityListeners = new Set<() => void>();
  const mediaListeners = new Set<(event: { matches: boolean }) => void>();
  const documentMock: BrowserMock['document'] = {
    hidden: false,
    addCount: 0,
    removeCount: 0,
    listenerCount: 0,
    addEventListener(type, listener) {
      if (type === 'visibilitychange') {
        this.addCount += 1;
        visibilityListeners.add(listener);
        this.listenerCount = visibilityListeners.size;
      }
    },
    removeEventListener(type, listener) {
      if (type === 'visibilitychange') {
        this.removeCount += 1;
        visibilityListeners.delete(listener);
        this.listenerCount = visibilityListeners.size;
      }
    },
    dispatchVisibilityChange() {
      visibilityListeners.forEach((listener) => listener());
    },
  };
  const mediaQuery: BrowserMock['mediaQuery'] = {
    matches: false,
    addCount: 0,
    removeCount: 0,
    listenerCount: 0,
    addEventListener(type, listener) {
      if (type === 'change') {
        this.addCount += 1;
        mediaListeners.add(listener);
        this.listenerCount = mediaListeners.size;
      }
    },
    removeEventListener(type, listener) {
      if (type === 'change') {
        this.removeCount += 1;
        mediaListeners.delete(listener);
        this.listenerCount = mediaListeners.size;
      }
    },
    dispatchChange(matches) {
      this.matches = matches;
      mediaListeners.forEach((listener) => listener({ matches }));
    },
  };

  return {
    document: documentMock,
    mediaQuery,
    window: {
      matchMedia: () => mediaQuery,
    },
  };
}

function withBrowserMock(callback: (browser: BrowserMock) => void) {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const browser = createBrowserMock();
  Object.defineProperty(globalThis, 'window', { configurable: true, value: browser.window });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: browser.document });

  try {
    callback(browser);
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', originalWindow);
    } else {
      delete (globalThis as { window?: unknown }).window;
    }
    if (originalDocument) {
      Object.defineProperty(globalThis, 'document', originalDocument);
    } else {
      delete (globalThis as { document?: unknown }).document;
    }
  }
}

test('motion lifecycle handles browser events once and removes listeners on stop', () => {
  withBrowserMock((browser) => {
    const lifecycle = useMotionLifecycle();

    lifecycle.start();
    lifecycle.start();
    assert.equal(browser.document.addCount, 1);
    assert.equal(browser.mediaQuery.addCount, 1);
    browser.document.hidden = true;
    browser.document.dispatchVisibilityChange();
    browser.mediaQuery.dispatchChange(true);
    assert.equal(lifecycle.documentVisible.value, false);
    assert.equal(lifecycle.reducedMotion.value, true);

    lifecycle.stop();
    lifecycle.stop();
    assert.equal(browser.document.removeCount, 1);
    assert.equal(browser.mediaQuery.removeCount, 1);
    assert.equal(browser.document.listenerCount, 0);
    assert.equal(browser.mediaQuery.listenerCount, 0);
  });
});

test('motion lifecycle skips add-only browser listeners so stop cannot leak them', () => {
  withBrowserMock((browser) => {
    let mediaAddCount = 0;
    browser.document.removeEventListener = undefined as never;
    browser.window.matchMedia = () => ({
      matches: false,
      addEventListener() {
        mediaAddCount += 1;
      },
    }) as unknown as BrowserMock['mediaQuery'];
    const lifecycle = useMotionLifecycle();

    lifecycle.start();
    lifecycle.stop();

    assert.equal(browser.document.addCount, 0);
    assert.equal(browser.document.listenerCount, 0);
    assert.equal(mediaAddCount, 0);
  });
});

test('motion lifecycle skips add-only legacy media listeners', () => {
  withBrowserMock((browser) => {
    let legacyAddCount = 0;
    browser.window.matchMedia = () => ({
      matches: false,
      addListener() {
        legacyAddCount += 1;
      },
    }) as unknown as BrowserMock['mediaQuery'];
    const lifecycle = useMotionLifecycle();

    lifecycle.start();
    lifecycle.stop();

    assert.equal(legacyAddCount, 0);
  });
});

test('motion lifecycle retries after setup failure and tolerates missing media listeners', () => {
  withBrowserMock((browser) => {
    let attempts = 0;
    browser.window.matchMedia = () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error('matchMedia unavailable');
      }
      return {
        matches: false,
        addCount: 0,
        removeCount: 0,
        addEventListener: undefined as never,
        removeEventListener: undefined as never,
        dispatchChange() {},
      };
    };
    const lifecycle = useMotionLifecycle();

    assert.throws(() => lifecycle.start(), /matchMedia unavailable/);
    lifecycle.start();
    lifecycle.stop();
    assert.equal(attempts, 2);
  });
});

test('motion lifecycle falls back to legacy media query listeners', () => {
  withBrowserMock((browser) => {
    let addCount = 0;
    let removeCount = 0;
    const legacyMediaQuery = {
      matches: false,
      addListener() {
        addCount += 1;
      },
      removeListener() {
        removeCount += 1;
      },
    };
    browser.window.matchMedia = () => legacyMediaQuery as unknown as BrowserMock['mediaQuery'];
    const lifecycle = useMotionLifecycle();

    lifecycle.start();
    lifecycle.stop();

    assert.equal(addCount, 1);
    assert.equal(removeCount, 1);
  });
});

interface RendererNode {
  parent: RendererNode | null;
  children: RendererNode[];
  text: string;
}

function createRendererNode(text = ''): RendererNode {
  return { parent: null, children: [], text };
}

test('motion lifecycle stops registered work when its component unmounts', () => {
  const { createApp } = createRenderer<RendererNode, RendererNode>({
    patchProp() {},
    insert(child, parent) {
      child.parent = parent;
      parent.children.push(child);
    },
    remove(child) {
      if (!child.parent) return;
      child.parent.children = child.parent.children.filter((candidate) => candidate !== child);
      child.parent = null;
    },
    createElement: () => createRendererNode(),
    createText: (text) => createRendererNode(text),
    createComment: (text) => createRendererNode(text),
    setText(node, text) {
      node.text = text;
    },
    setElementText(node, text) {
      node.children = [];
      node.text = text;
    },
    parentNode: (node) => node.parent,
    nextSibling: () => null,
    setScopeId() {},
    cloneNode: (node) => createRendererNode(node.text),
    insertStaticContent(content, parent) {
      const node = createRendererNode(content);
      node.parent = parent;
      parent.children.push(node);
      return [node, node];
    },
  });
  let cleanupCount = 0;
  const Component = defineComponent({
    setup() {
      const lifecycle = useMotionLifecycle();
      lifecycle.registerCleanup(() => {
        cleanupCount += 1;
      });
      return () => null;
    },
  });
  const app = createApp(Component);

  app.mount(createRendererNode());
  app.unmount();

  assert.equal(cleanupCount, 1);
});
