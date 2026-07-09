/**
 * WebGL 全局背景引擎 - 主线程组合式函数
 *
 * 职责：
 * 1. 创建 canvas + Web Worker，transferControlToOffscreen 剥离主线程
 * 2. rAF 批量 postMessage：合并 mousemove + scroll 为每帧一次 uniform 更新
 * 3. ResizeObserver / visibilitychange / 主题切换 全生命周期管理
 * 4. 移动端 / reduced-motion 自动降级（跳过 WebGL，CSS 背景兜底）
 */
import { onMounted, onUnmounted, watch, type Ref } from 'vue';
import { useThemeStore } from '../stores/theme';

export function useWebGLBackground(canvasRef: Ref<HTMLCanvasElement | null>): void {
  let worker: Worker | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let rafId: number | null = null;

  // ── 普通变量：绕过 Vue 响应式 ──
  let mouseX = 0;
  let mouseY = 0;
  let scrollVelocity = 0;
  let lastScrollTop = 0;
  let dpr = 1;

  const themeStore = useThemeStore();

  // ── 特性检测 ──
  function shouldUseWebGL(): boolean {
    // 移动端跳过
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return false;
    // 尊重 reduced-motion
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    // OffscreenCanvas 支持
    if (typeof OffscreenCanvas === 'undefined') return false;
    if (!('transferControlToOffscreen' in HTMLCanvasElement.prototype)) return false;
    return true;
  }

  // ── rAF 批量更新 ──
  function scheduleUpdate(): void {
    if (rafId === null) {
      rafId = requestAnimationFrame(flush);
    }
  }

  function flush(): void {
    rafId = null;
    if (!worker) return;
    worker.postMessage({
      type: 'uniforms',
      mouse: [mouseX, mouseY],
      velocity: scrollVelocity,
    });
  }

  // ── 事件处理 ──
  function onMouseMove(e: MouseEvent): void {
    mouseX = e.clientX * dpr;
    // WebGL 坐标系原点在左下角，翻转 Y
    mouseY = (window.innerHeight - e.clientY) * dpr;
    scheduleUpdate();
  }

  function onScroll(e: Event): void {
    let scrollTop = 0;
    const target = e.target;
    if (target === document) {
      scrollTop = window.scrollY;
    } else if (target instanceof HTMLElement) {
      scrollTop = target.scrollTop;
    }
    const delta = scrollTop - lastScrollTop;
    scrollVelocity = delta * 0.5;
    lastScrollTop = scrollTop;
    scheduleUpdate();
  }

  function onVisibilityChange(): void {
    if (!worker) return;
    worker.postMessage({
      type: 'visibility',
      hidden: document.hidden,
    });
  }

  function sendResize(): void {
    const canvas = canvasRef.value;
    if (!canvas || !worker) return;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.floor(canvas.clientWidth * dpr);
    const height = Math.floor(canvas.clientHeight * dpr);
    worker.postMessage({ type: 'resize', width, height });
  }

  // ── 生命周期 ──
  onMounted(() => {
    const canvas = canvasRef.value;
    if (!canvas) return;
    if (!shouldUseWebGL()) return;

    dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    // 创建 Worker
    worker = new Worker(new URL('../workers/webgl-worker.ts', import.meta.url), { type: 'module' });

    worker.onmessage = (e: MessageEvent) => {
      const msg = e.data;
      if (msg.type === 'ready') {
        document.body.classList.add('webgl-active');
      } else if (msg.type === 'error') {
        console.warn('[WebGL]', msg.message);
        cleanup();
      }
    };

    worker.onerror = () => {
      console.warn('[WebGL] Worker 加载失败');
      cleanup();
    };

    // 转移 canvas 控制权到 Worker
    const offscreen = canvas.transferControlToOffscreen();
    const width = Math.floor(canvas.clientWidth * dpr);
    const height = Math.floor(canvas.clientHeight * dpr);
    worker.postMessage(
      { type: 'init', canvas: offscreen, width, height },
      [offscreen],
    );

    // 发送初始主题
    worker.postMessage({ type: 'theme', isDark: themeStore.isDark });

    // 全局事件监听（passive，不阻塞主线程）
    document.addEventListener('mousemove', onMouseMove, { passive: true });
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    // ResizeObserver
    resizeObserver = new ResizeObserver(() => sendResize());
    resizeObserver.observe(canvas);
  });

  // 主题切换 -> 通知 Worker
  const stopThemeWatch = watch(
    () => themeStore.isDark,
    (isDark) => {
      worker?.postMessage({ type: 'theme', isDark });
    },
  );

  // ── 清理 ──
  function cleanup(): void {
    document.body.classList.remove('webgl-active');
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('scroll', onScroll, { capture: true } as EventListenerOptions);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    resizeObserver?.disconnect();
    resizeObserver = null;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    worker?.terminate();
    worker = null;
  }

  onUnmounted(() => {
    cleanup();
    stopThemeWatch();
  });
}
