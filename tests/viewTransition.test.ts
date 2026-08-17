import assert from 'node:assert/strict';
import test from 'node:test';
import type { RouteLocationRaw, Router } from 'vue-router';
import {
  cancelCoverTransition,
  getActiveCoverTransitionTarget,
  isCoverTransitionActive,
  useViewTransition,
} from '../src/composables/useViewTransition.ts';

interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

class AttributeElement {
  attributes = new Map<string, string>();

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }

  hasAttribute(name: string) {
    return this.attributes.has(name);
  }

  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
}

function targetPath(to: RouteLocationRaw): string {
  if (typeof to === 'string') return to;
  if ('name' in to && to.name === 'BlogDetail') {
    return `/blog/${String(to.params?.slug ?? '')}`;
  }
  return 'path' in to ? String(to.path) : '/';
}

function createRouterMock() {
  const pushes: string[] = [];
  const router = {
    currentRoute: { value: { fullPath: '/blog' } },
    resolve(to: RouteLocationRaw) {
      const fullPath = targetPath(to);
      return { fullPath, path: fullPath };
    },
    async push(to: RouteLocationRaw) {
      pushes.push(targetPath(to));
    },
  } as unknown as Router;
  return { router, pushes };
}

function withBrowserMock<T>(
  startViewTransition: (callback: () => Promise<void>) => {
    finished: Promise<void>;
    skipTransition?: () => void;
  },
  callback: (html: AttributeElement) => Promise<T>,
): Promise<T> {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const html = new AttributeElement();
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { matchMedia: () => ({ matches: false }) },
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      hidden: false,
      documentElement: html,
      startViewTransition,
    },
  });

  return callback(html).finally(() => {
    cancelCoverTransition();
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else delete (globalThis as { window?: unknown }).window;
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else delete (globalThis as { document?: unknown }).document;
  });
}

test('cover transition performs one navigation and clears all owned state on finish', async () => {
  const finished = deferred<void>();
  let updateCallback: (() => Promise<void>) | null = null;
  await withBrowserMock((callback) => {
    updateCallback = callback;
    return { finished: finished.promise };
  }, async (html) => {
    const { router, pushes } = createRouterMock();
    const cover = { style: { viewTransitionName: 'original' } } as HTMLElement;
    const { startCoverTransition } = useViewTransition(router);

    startCoverTransition('post', cover);
    assert.equal(getActiveCoverTransitionTarget(), '/blog/post');
    assert.equal(isCoverTransitionActive.value, true);
    assert.equal(html.getAttribute('data-route-transition'), 'cover');
    assert.ok(updateCallback);
    await updateCallback();
    assert.deepEqual(pushes, ['/blog/post']);

    finished.resolve();
    await finished.promise;
    await Promise.resolve();
    assert.equal(getActiveCoverTransitionTarget(), null);
    assert.equal(isCoverTransitionActive.value, false);
    assert.equal(html.getAttribute('data-route-transition'), null);
    assert.equal(html.getAttribute('data-route-direction'), null);
    assert.equal(html.getAttribute('data-route-updating'), null);
    assert.equal(cover.style.viewTransitionName, 'original');
  });
});

test('new ordinary navigation cancels cover before its callback and prevents stale push', async () => {
  const finished = deferred<void>();
  let updateCallback: (() => Promise<void>) | null = null;
  let skipCount = 0;
  await withBrowserMock((callback) => {
    updateCallback = callback;
    return {
      finished: finished.promise,
      skipTransition: () => {
        skipCount += 1;
        finished.resolve();
      },
    };
  }, async (html) => {
    const { router, pushes } = createRouterMock();
    const cover = { style: { viewTransitionName: '' } } as HTMLElement;
    const { navigateWithTransition, startCoverTransition } = useViewTransition(router);

    startCoverTransition('post', cover);
    navigateWithTransition('/timeline');
    assert.equal(skipCount, 1);
    assert.equal(html.getAttribute('data-route-transition'), null);
    assert.equal(getActiveCoverTransitionTarget(), null);
    assert.ok(updateCallback);
    await updateCallback();
    assert.deepEqual(pushes, ['/timeline']);
  });
});

test('synchronous cover API failure cleans state and falls back to exactly one push', async () => {
  await withBrowserMock(() => {
    throw new Error('snapshot failed');
  }, async (html) => {
    const { router, pushes } = createRouterMock();
    const cover = { style: { viewTransitionName: 'before' } } as HTMLElement;
    const { startCoverTransition } = useViewTransition(router);

    startCoverTransition('post', cover);
    await Promise.resolve();
    assert.deepEqual(pushes, ['/blog/post']);
    assert.equal(getActiveCoverTransitionTarget(), null);
    assert.equal(html.getAttribute('data-route-transition'), null);
    assert.equal(cover.style.viewTransitionName, 'before');
  });
});
