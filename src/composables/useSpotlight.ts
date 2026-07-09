/**
 * 全局聚光灯引擎 - 单一 mousemove 监听器 + rAF 批量更新
 *
 * 架构四原则：
 * 1. 绕过 Vue 响应式：坐标用普通变量存储，不触发 Proxy 拦截
 * 2. rAF 同步：一帧内多次 mousemove 只写一次 DOM
 * 3. 事件委托：document 级唯一监听器，通过 closest() 定位 .spotlight-card
 * 4. CSS 变量直写：setProperty 直接写 DOM，不过虚拟 DOM
 *
 * 透明度由 CSS :hover 规则管理，JS 不参与
 */

// ── 普通变量：绕过 Vue 响应式，避免高频 Proxy 拦截 ──
let latestX = 0;
let latestY = 0;
let latestTarget: HTMLElement | null = null;
let rafId: number | null = null;
let installed = false;

function handleMouseMove(e: MouseEvent): void {
  latestX = e.clientX;
  latestY = e.clientY;

  // 事件委托：从事件目标向上查找最近的 .spotlight-card
  const target = e.target as HTMLElement;
  latestTarget = target.closest('.spotlight-card') as HTMLElement | null;

  // rAF 合并：一帧内多次 mousemove 只执行一次 DOM 写入
  if (rafId === null) {
    rafId = requestAnimationFrame(flush);
  }
}

function flush(): void {
  rafId = null;
  if (!latestTarget) return;

  // 计算相对百分比坐标（getBoundingClientRect 只读不写，不触发 layout thrash）
  const rect = latestTarget.getBoundingClientRect();
  const x = ((latestX - rect.left) / rect.width) * 100;
  const y = ((latestY - rect.top) / rect.height) * 100;

  // 直接写 CSS 变量，绕过 Vue 虚拟 DOM 渲染周期
  latestTarget.style.setProperty('--mouse-x', `${x.toFixed(2)}%`);
  latestTarget.style.setProperty('--mouse-y', `${y.toFixed(2)}%`);
}

/**
 * 安装全局聚光灯监听器（仅需调用一次）
 *
 * 在 App.vue 的 onMounted 中调用。
 * 移动端（无 hover 能力）自动跳过。
 */
export function installGlobalSpotlight(): void {
  if (installed) return;

  // 移动端（无 hover 能力）跳过，避免不必要的事件绑定
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  document.addEventListener('mousemove', handleMouseMove, { passive: true });
  installed = true;
}

/**
 * 卸载全局聚光灯监听器
 *
 * 在 App.vue 的 onUnmounted 中调用。
 */
export function uninstallGlobalSpotlight(): void {
  if (!installed) return;

  document.removeEventListener('mousemove', handleMouseMove);
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  latestTarget = null;
  installed = false;
}
