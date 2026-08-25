import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cancelTransitionGeneration,
  classifyTransitionRequest,
  createSceneTransitionController,
  isActiveTransitionGeneration,
  resolveSceneTransitionPlan,
  type ActiveTransitionGeneration,
  type SceneAttributePort,
  type SceneTransitionControllerRoute,
  type SceneTransitionScheduler,
  type SceneTransitionStorePort,
} from '../src/utils/sceneTransition.ts';

test('home and public scenes use the full pluck, retract, merge, and settle timeline', () => {
  const plan = resolveSceneTransitionPlan({
    fromMode: 'home',
    toMode: 'public',
  });

  assert.deepEqual(plan, {
    kind: 'home-public',
    immediate: false,
    decorativeString: true,
    pluckEndMs: 100,
    retractStartMs: 100,
    glassStartMs: 180,
    swapAtMs: 360,
    glassEndMs: 520,
    settleAtMs: 520,
    totalMs: 620,
  });
  assert.equal(resolveSceneTransitionPlan({
    fromMode: 'public',
    toMode: 'home',
  }).kind, 'home-public');
});

test('public routes cross-fade with a 110ms exit and finish at 340ms', () => {
  const plan = resolveSceneTransitionPlan({
    fromMode: 'public',
    toMode: 'public',
  });

  assert.equal(plan.kind, 'public-public');
  assert.equal(plan.decorativeString, false);
  assert.equal(plan.swapAtMs, 110);
  assert.equal(plan.totalMs, 340);
});

test('admin routes use a restrained 120ms internal fade', () => {
  const plan = resolveSceneTransitionPlan({
    fromMode: 'admin',
    toMode: 'admin',
  });

  assert.equal(plan.kind, 'admin-internal');
  assert.equal(plan.decorativeString, false);
  assert.equal(plan.swapAtMs, 60);
  assert.equal(plan.totalMs, 120);
});

test('auth, reduced-motion, hidden-document, and initial navigations commit immediately', () => {
  const cases = [
    resolveSceneTransitionPlan({ fromMode: 'auth', toMode: 'admin' }),
    resolveSceneTransitionPlan({ fromMode: 'public', toMode: 'auth' }),
    resolveSceneTransitionPlan({ fromMode: 'home', toMode: 'public', reducedMotion: true }),
    resolveSceneTransitionPlan({ fromMode: 'home', toMode: 'public', documentVisible: false }),
    resolveSceneTransitionPlan({ fromMode: 'home', toMode: 'public', initial: true }),
  ];

  for (const plan of cases) {
    assert.equal(plan.kind, 'immediate');
    assert.equal(plan.immediate, true);
    assert.equal(plan.decorativeString, false);
    assert.equal(plan.swapAtMs, 0);
    assert.equal(plan.totalMs, 0);
  }
});

test('the latest pre-swap target replaces pending work without restarting the exit', () => {
  const active: ActiveTransitionGeneration = {
    generation: 4,
    targetRoute: '/blog',
    swapped: false,
  };

  assert.equal(classifyTransitionRequest(null, '/blog'), 'start');
  assert.equal(classifyTransitionRequest(active, '/blog'), 'duplicate');
  assert.equal(classifyTransitionRequest(active, '/timeline'), 'replace');
  assert.equal(classifyTransitionRequest({ ...active, swapped: true }, '/timeline'), 'restart');
});

test('stale callbacks and stale cancellation cannot affect the latest generation', () => {
  const active: ActiveTransitionGeneration = {
    generation: 7,
    targetRoute: '/timeline',
    swapped: false,
  };

  assert.equal(isActiveTransitionGeneration(active, 6), false);
  assert.equal(isActiveTransitionGeneration(active, 7), true);
  assert.equal(cancelTransitionGeneration(active, 6), active);
  assert.equal(cancelTransitionGeneration(active, 7), null);
});

class FakeScheduler implements SceneTransitionScheduler<number> {
  currentTime = 0;
  nextId = 1;
  tasks = new Map<number, { at: number; callback: () => void }>();

  now() {
    return this.currentTime;
  }

  setTimeout(callback: () => void, delayMs: number) {
    const id = this.nextId;
    this.nextId += 1;
    this.tasks.set(id, { at: this.currentTime + delayMs, callback });
    return id;
  }

  clearTimeout(id: number) {
    this.tasks.delete(id);
  }

  advanceBy(elapsedMs: number) {
    const targetTime = this.currentTime + elapsedMs;
    while (true) {
      const nextTask = [...this.tasks.entries()]
        .filter(([, task]) => task.at <= targetTime)
        .sort((left, right) => left[1].at - right[1].at || left[0] - right[0])[0];
      if (!nextTask) break;
      const [id, task] = nextTask;
      this.tasks.delete(id);
      this.currentTime = task.at;
      task.callback();
    }
    this.currentTime = targetTime;
  }
}

class FakeAttributes implements SceneAttributePort {
  values = new Map<string, string>();

  get(name: string) {
    return this.values.get(name) ?? null;
  }

  set(name: string, value: string) {
    this.values.set(name, value);
  }

  remove(name: string) {
    this.values.delete(name);
  }
}

class FakeSceneStore implements SceneTransitionStorePort {
  mode: 'home' | 'public' | 'admin' | 'auth';
  transitionPhase: 'idle' | 'exiting' | 'swapping' | 'entering' | 'settling' = 'idle';
  reducedMotion = false;
  documentVisible = true;
  generation = 0;
  fromMode: 'home' | 'public' | 'admin' | 'auth' | null = null;
  toMode: 'home' | 'public' | 'admin' | 'auth' | null = null;
  log: string[] = [];

  constructor(mode: 'home' | 'public' | 'admin' | 'auth' = 'home') {
    this.mode = mode;
  }

  beginTransition(toMode: 'home' | 'public' | 'admin' | 'auth', targetRoute: string) {
    this.generation += 1;
    this.fromMode = this.mode;
    this.toMode = toMode;
    this.transitionPhase = 'exiting';
    this.log.push(`begin:${targetRoute}:${this.generation}`);
    return this.generation;
  }

  setTransitionPhase(
    phase: 'exiting' | 'swapping' | 'entering' | 'settling',
    generation: number,
  ) {
    if (generation !== this.generation || this.transitionPhase === 'idle') return false;
    this.transitionPhase = phase;
    this.log.push(`phase:${phase}:${generation}`);
    return true;
  }

  completeTransition(generation: number) {
    if (generation !== this.generation || this.transitionPhase === 'idle') return false;
    this.mode = this.toMode ?? this.mode;
    this.fromMode = null;
    this.toMode = null;
    this.transitionPhase = 'idle';
    this.log.push(`complete:${generation}`);
    return true;
  }

  cancelTransition(generation: number) {
    if (generation !== this.generation || this.transitionPhase === 'idle') return false;
    this.mode = this.fromMode ?? this.mode;
    this.fromMode = null;
    this.toMode = null;
    this.transitionPhase = 'idle';
    this.generation += 1;
    this.log.push(`cancel:${generation}`);
    return true;
  }

  setReducedMotion(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
  }

  setDocumentVisible(documentVisible: boolean) {
    this.documentVisible = documentVisible;
  }
}

function route(
  fullPath: string,
  sceneMode: 'home' | 'public' | 'admin' | 'auth',
  initial = false,
): SceneTransitionControllerRoute {
  return {
    key: {},
    path: fullPath.split('?')[0] ?? fullPath,
    fullPath,
    sceneMode,
    initial,
  };
}

function createBehaviorHarness(mode: 'home' | 'public' | 'admin' | 'auth' = 'home') {
  const store = new FakeSceneStore(mode);
  const attributes = new FakeAttributes();
  const scheduler = new FakeScheduler();
  const controller = createSceneTransitionController({ store, attributes, scheduler });
  return { store, attributes, scheduler, controller };
}

test('coordinator drives every observable home-public milestone and clears it at 620ms', async () => {
  const { store, attributes, scheduler, controller } = createBehaviorHarness();
  const from = route('/', 'home');
  const to = route('/blog', 'public');
  const guardResult = controller.guard(to, from);

  assert.ok(guardResult instanceof Promise);
  assert.equal(store.transitionPhase, 'exiting');
  assert.equal(attributes.get('data-scene-string'), 'pluck');
  assert.equal(attributes.get('data-scene-glass'), null);

  scheduler.advanceBy(100);
  assert.equal(attributes.get('data-scene-string'), 'retracting');

  scheduler.advanceBy(80);
  assert.equal(attributes.get('data-scene-glass'), 'merging');

  scheduler.advanceBy(180);
  assert.equal(await guardResult, true);
  assert.equal(store.transitionPhase, 'swapping');
  assert.equal(attributes.get('data-scene-string'), 'retracted');
  assert.equal(attributes.get('data-route-updating'), '');

  controller.afterEach(to);
  assert.equal(store.transitionPhase, 'entering');

  scheduler.advanceBy(160);
  assert.equal(store.transitionPhase, 'settling');
  assert.equal(attributes.get('data-scene-glass'), 'settled');
  assert.equal(attributes.get('data-scene-settle'), 'active');

  scheduler.advanceBy(100);
  assert.equal(store.transitionPhase, 'idle');
  assert.equal(store.mode, 'public');
  assert.equal(attributes.get('data-scene-string'), null);
  assert.equal(attributes.get('data-scene-glass'), null);
  assert.equal(attributes.get('data-scene-settle'), null);
  assert.equal(attributes.get('data-scene-transition'), null);
  assert.equal(attributes.get('data-route-direction'), null);
  assert.equal(attributes.get('data-route-updating'), null);
});

test('coordinator commits initial navigation immediately through guard then afterEach', () => {
  const { store, attributes, controller } = createBehaviorHarness();
  const from = route('/', 'home', true);
  const to = route('/timeline', 'public');

  assert.equal(controller.guard(to, from), true);
  assert.equal(store.transitionPhase, 'swapping');
  controller.afterEach(to);
  assert.equal(store.mode, 'public');
  assert.equal(store.transitionPhase, 'idle');
  assert.equal(attributes.get('data-scene-transition'), null);
});

test('coordinator normalizes an already-resolved initial route without timers', () => {
  const { store, attributes, scheduler, controller } = createBehaviorHarness();
  const initialRoute = route('/timeline', 'public');

  controller.normalize(initialRoute);
  assert.equal(store.mode, 'public');
  assert.equal(store.transitionPhase, 'idle');
  assert.equal(attributes.get('data-scene-mode'), 'public');
  assert.equal(attributes.get('data-scene-phase'), 'idle');
  assert.equal(scheduler.tasks.size, 0);
});

test('coordinator afterEach failure cancels before any entering phase is scheduled', async () => {
  const { store, attributes, scheduler, controller } = createBehaviorHarness('public');
  const from = route('/blog', 'public');
  const to = route('/timeline', 'public');
  const guardResult = controller.guard(to, from);

  assert.ok(guardResult instanceof Promise);
  scheduler.advanceBy(110);
  assert.equal(await guardResult, true);
  assert.equal(store.transitionPhase, 'swapping');
  controller.afterEach(to, new Error('rejected'));
  assert.match(store.log.at(-1) ?? '', /^cancel:/);
  assert.equal(store.transitionPhase, 'idle');
  assert.equal(attributes.get('data-scene-transition'), null);
  assert.equal(scheduler.tasks.size, 0);
});

test('coordinator onError cancels the matching guard, resolves it false, and removes timers and attrs', async () => {
  const { store, attributes, scheduler, controller } = createBehaviorHarness('public');
  const from = route('/blog', 'public');
  const to = route('/timeline', 'public');
  const guardResult = controller.guard(to, from);

  assert.ok(guardResult instanceof Promise);
  controller.onError(to);
  assert.equal(await guardResult, false);
  assert.match(store.log.at(-1) ?? '', /^cancel:/);
  assert.equal(store.transitionPhase, 'idle');
  assert.equal(attributes.get('data-scene-transition'), null);
  assert.equal(scheduler.tasks.size, 0);
});

test('post-swap restart cancels old settle work and starts from the committed mode', async () => {
  const { store, attributes, scheduler, controller } = createBehaviorHarness();
  const home = route('/', 'home');
  const blog = route('/blog', 'public');
  const timeline = route('/timeline', 'public');
  const firstGuard = controller.guard(blog, home);

  assert.ok(firstGuard instanceof Promise);
  scheduler.advanceBy(360);
  assert.equal(await firstGuard, true);
  controller.afterEach(blog);

  const secondGuard = controller.guard(timeline, blog);
  assert.ok(secondGuard instanceof Promise);
  assert.equal(store.mode, 'public');
  assert.equal(attributes.get('data-scene-transition'), 'public-public');
  assert.equal(attributes.get('data-scene-string'), null);
  assert.equal(attributes.get('data-scene-glass'), null);

  scheduler.advanceBy(110);
  assert.equal(await secondGuard, true);
  controller.afterEach(timeline);
  scheduler.advanceBy(230);
  assert.equal(store.transitionPhase, 'idle');
  assert.equal(store.mode, 'public');
  scheduler.advanceBy(500);
  assert.equal(store.transitionPhase, 'idle');
  assert.equal(attributes.get('data-scene-settle'), null);
});

test('cover target commits immediately without coordinator route-attribute ownership', () => {
  const store = new FakeSceneStore('public');
  const attributes = new FakeAttributes();
  const scheduler = new FakeScheduler();
  let coverTarget: string | null = '/blog/post';
  let coverCancelCount = 0;
  attributes.set('data-route-transition', 'cover');
  attributes.set('data-route-direction', 'forward');
  attributes.set('data-route-updating', '');
  const controller = createSceneTransitionController({
    store,
    attributes,
    scheduler,
    getCoverTransitionTarget: () => coverTarget,
    cancelCoverTransition: () => {
      coverCancelCount += 1;
      coverTarget = null;
      attributes.remove('data-route-transition');
      attributes.remove('data-route-direction');
      attributes.remove('data-route-updating');
    },
  });
  const from = route('/blog', 'public');
  const cover = route('/blog/post', 'public');

  assert.equal(controller.guard(cover, from), true);
  assert.equal(attributes.get('data-route-transition'), 'cover');
  assert.equal(attributes.get('data-route-direction'), 'forward');
  assert.equal(attributes.get('data-route-updating'), '');
  controller.afterEach(cover);
  assert.equal(store.transitionPhase, 'idle');
  assert.equal(attributes.get('data-route-transition'), 'cover');

  attributes.set('data-route-transition', 'cover');
  const other = route('/timeline', 'public');
  assert.ok(controller.guard(other, cover) instanceof Promise);
  assert.equal(coverCancelCount, 1);
  assert.equal(attributes.get('data-route-transition'), null);
  assert.equal(attributes.get('data-scene-transition'), 'public-public');
  controller.onError(other);
});
