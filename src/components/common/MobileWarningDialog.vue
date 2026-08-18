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
        class="mobile-warn-toast"
        role="status"
        aria-label="移动端适配提示"
      >
        <div class="mobile-warn-card">
          <div class="mobile-warn__icon" aria-hidden="true">
            <Smartphone :size="20" />
          </div>
          <div class="mobile-warn__body">
            <p class="mobile-warn__title">移动端适配提示</p>
            <p class="mobile-warn__text">
              个别页面布局可能还不够理想，敬请谅解。
            </p>
          </div>
          <div class="mobile-warn__actions">
            <button
              ref="confirmButton"
              type="button"
              class="mobile-warn__btn"
              @click="dismiss"
            >
              知道了
            </button>
            <button type="button" class="mobile-warn__hint" @click="dismiss">
              今日不再提醒
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.mobile-warn-toast {
  position: fixed;
  left: 12px;
  right: 12px;
  bottom: calc(12px + env(safe-area-inset-bottom));
  z-index: 10000;
  display: flex;
  justify-content: center;
  pointer-events: none;
}

.mobile-warn-card {
  /* 接入设计主题「渲染系统」：液态玻璃渐变折射边框 + 景深阴影 + 暖色玻璃表面 */
  --mobile-warn-surface: linear-gradient(138deg, rgba(255, 252, 248, 0.94), rgba(255, 246, 236, 0.88) 48%, rgba(245, 158, 66, 0.14));
  --mobile-warn-highlight: radial-gradient(circle at 12% 0%, rgba(255, 255, 255, 0.36), transparent 36%);

  position: relative;
  width: min(100%, 460px);
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  isolation: isolate;
  border: 1px solid transparent;
  border-radius: 18px;
  background-image: var(--mobile-warn-surface), var(--liquid-border);
  background-origin: border-box;
  background-clip: padding-box, border-box;
  -webkit-backdrop-filter: blur(20px) saturate(150%);
  backdrop-filter: blur(20px) saturate(150%);
  box-shadow: var(--liquid-shadow);
  text-align: left;
  pointer-events: auto;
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
  width: 40px;
  height: 40px;
  flex: 0 0 auto;
  border-radius: var(--radius-full);
  background: rgba(var(--color-primary-rgb), 0.12);
  color: var(--color-primary-dark);
}

.mobile-warn__body {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 2px;
}

.mobile-warn__title {
  margin: 0;
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--text-main);
  font-family: var(--font-family-base);
}

.mobile-warn__text {
  margin: 0;
  font-size: var(--font-size-sm);
  line-height: 1.5;
  color: var(--text-muted);
  font-family: var(--font-family-base);
}

.mobile-warn__actions {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  flex: 0 0 auto;
}

.mobile-warn__btn {
  padding: 6px 14px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--gradient-primary);
  color: #fff;
  font-size: var(--font-size-sm);
  font-weight: 600;
  font-family: var(--font-family-base);
  cursor: pointer;
  white-space: nowrap;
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
  padding: 2px 2px 0;
  border: 0;
  background: transparent;
  font-size: var(--font-size-xs);
  color: var(--text-dim);
  cursor: pointer;
}

.mobile-warn__hint:focus-visible {
  outline: 2px solid var(--color-primary-dark);
  outline-offset: 2px;
  border-radius: 6px;
}

/* 深色模式 */
:global([data-theme="dark"]) .mobile-warn-card {
  --mobile-warn-surface: linear-gradient(138deg, rgba(44, 37, 31, 0.94), rgba(25, 21, 18, 0.9) 52%, rgba(245, 158, 66, 0.12));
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

@media (max-width: 420px) {
  .mobile-warn-card {
    flex-wrap: wrap;
  }

  .mobile-warn__actions {
    width: 100%;
    flex-direction: row;
    justify-content: flex-end;
  }
}

@media (prefers-reduced-motion: reduce) {
  .mobile-warn-enter-active .mobile-warn-card,
  .mobile-warn-leave-active .mobile-warn-card {
    animation-duration: 0.01ms;
  }
}
</style>
