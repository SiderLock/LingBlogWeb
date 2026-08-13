<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue';
import { Smartphone } from '@lucide/vue';

const STORAGE_KEY = 'mobile_warning_dismissed_until';
const COOLDOWN_MS = 24 * 60 * 60 * 1000; // 每天最多提醒一次

const visible = ref(false);
const confirmButton = ref<HTMLButtonElement | null>(null);

function isMobile(): boolean {
  // 与全站移动端检测约定一致：无 hover + 非精细指针，且视口 ≤ 768px
  const narrow = window.matchMedia('(max-width: 768px)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  return narrow && !finePointer;
}

function shouldShow(): boolean {
  try {
    const until = Number.parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10);
    return !Number.isFinite(until) || Date.now() > until;
  } catch {
    return true;
  }
}

function dismiss() {
  try {
    localStorage.setItem(STORAGE_KEY, (Date.now() + COOLDOWN_MS).toString());
  } catch {
    // 忽略存储失败，仅本次关闭
  }
  window.removeEventListener('keydown', handleKeydown);
  visible.value = false;
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') dismiss();
}

onMounted(() => {
  if (!isMobile() || !shouldShow()) return;
  visible.value = true;
  window.addEventListener('keydown', handleKeydown);
  void nextTick(() => confirmButton.value?.focus());
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <Transition name="mobile-warn">
      <div
        v-if="visible"
        class="mobile-warn-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="移动端适配提示"
        @click.self="dismiss"
      >
        <div class="mobile-warn-card">
          <div class="mobile-warn__icon" aria-hidden="true">
            <Smartphone :size="24" />
          </div>
          <p class="mobile-warn__title">移动端适配提示</p>
          <p class="mobile-warn__text">
            移动端适配仍在持续完善中，个别页面布局可能还不够理想，敬请谅解。
          </p>
          <button
            ref="confirmButton"
            type="button"
            class="mobile-warn__btn"
            @click="dismiss"
          >
            知道了
          </button>
          <p class="mobile-warn__hint">今日不再提醒</p>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.mobile-warn-overlay {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: var(--spacing-md);
  padding-bottom: calc(var(--spacing-lg) + env(safe-area-inset-bottom));
  background: rgba(20, 14, 10, 0.42);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.mobile-warn-card {
  /* 接入设计主题「渲染系统」：液态玻璃渐变折射边框 + 景深阴影 + 暖色玻璃表面 */
  --mobile-warn-surface: linear-gradient(138deg, rgba(255, 252, 248, 0.9), rgba(255, 246, 236, 0.78) 48%, rgba(245, 158, 66, 0.12));
  --mobile-warn-highlight: radial-gradient(circle at 12% 0%, rgba(255, 255, 255, 0.36), transparent 36%);

  position: relative;
  width: min(100%, 420px);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-sm);
  padding: var(--spacing-xl) var(--spacing-lg) var(--spacing-lg);
  isolation: isolate;
  border: 1px solid transparent;
  border-radius: var(--radius-xl);
  background-image: var(--mobile-warn-surface), var(--liquid-border);
  background-origin: border-box;
  background-clip: padding-box, border-box;
  -webkit-backdrop-filter: blur(20px) saturate(150%);
  backdrop-filter: blur(20px) saturate(150%);
  box-shadow: var(--liquid-shadow);
  text-align: center;
}

.mobile-warn-card::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  background: var(--mobile-warn-highlight);
  pointer-events: none;
}

.mobile-warn__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border-radius: var(--radius-full);
  background: rgba(var(--color-primary-rgb), 0.12);
  color: var(--color-primary-dark);
}

.mobile-warn__title {
  margin: 0;
  font-size: var(--font-size-lg);
  font-weight: 600;
  color: var(--text-main);
  font-family: var(--font-family-base);
}

.mobile-warn__text {
  margin: 0;
  font-size: var(--font-size-sm);
  line-height: 1.7;
  color: var(--text-muted);
  font-family: var(--font-family-base);
}

.mobile-warn__btn {
  width: 100%;
  margin-top: var(--spacing-sm);
  padding: 12px var(--spacing-lg);
  border: none;
  border-radius: var(--radius-full);
  background: var(--gradient-primary);
  color: #fff;
  font-size: var(--font-size-base);
  font-weight: 600;
  font-family: var(--font-family-base);
  cursor: pointer;
  transition: transform 0.2s var(--ease-standard), box-shadow 0.2s var(--ease-standard), filter 0.2s var(--ease-standard);
}

.mobile-warn__btn:active {
  transform: scale(0.97);
}

.mobile-warn__btn:focus-visible {
  outline: 2px solid var(--color-primary-dark);
  outline-offset: 2px;
}

.mobile-warn__hint {
  margin: var(--spacing-xs) 0 0;
  font-size: var(--font-size-xs);
  color: var(--text-dim);
}

/* 深色模式 */
:global([data-theme="dark"]) .mobile-warn-card {
  --mobile-warn-surface: linear-gradient(138deg, rgba(44, 37, 31, 0.9), rgba(25, 21, 18, 0.84) 52%, rgba(245, 158, 66, 0.1));
  --mobile-warn-highlight: radial-gradient(circle at 12% 0%, rgba(255, 255, 255, 0.1), transparent 36%);
}

:global([data-theme="dark"]) .mobile-warn__icon {
  background: rgba(255, 179, 105, 0.15);
  color: #ffb369;
}

/* 过渡 */
.mobile-warn-enter-active {
  transition: opacity 0.32s var(--ease-out-expo);
}

.mobile-warn-leave-active {
  transition: opacity 0.22s var(--ease-standard);
}

.mobile-warn-enter-from,
.mobile-warn-leave-to {
  opacity: 0;
}

.mobile-warn-enter-active .mobile-warn-card {
  animation: mobile-warn-sheet-in 0.5s var(--ease-spring) both;
}

.mobile-warn-leave-active .mobile-warn-card {
  animation: mobile-warn-sheet-out 0.22s var(--ease-standard) both;
}

@keyframes mobile-warn-sheet-in {
  from {
    opacity: 0;
    transform: translateY(28px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes mobile-warn-sheet-out {
  from {
    opacity: 1;
    transform: translateY(0);
  }
  to {
    opacity: 0;
    transform: translateY(16px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .mobile-warn-enter-active .mobile-warn-card,
  .mobile-warn-leave-active .mobile-warn-card {
    animation-duration: 0.01ms;
  }
}
</style>
