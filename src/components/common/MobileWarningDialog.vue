<script setup lang="ts">
import { ref, onMounted } from 'vue';

const STORAGE_KEY = 'mobile_warning_dismissed_until';
const COOLDOWN_MS = 60 * 60 * 1000; // 1 hour

const visible = ref(false);

function isMobile(): boolean {
  const ua = navigator.userAgent;
  const isMobileUA = /Android|iPhone|iPad|iPod|Windows Phone|Mobile/i.test(ua);
  const isMobileWidth = window.matchMedia('(max-width: 768px)').matches;
  return isMobileUA || isMobileWidth;
}

function shouldShow(): boolean {
  try {
    const until = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10);
    return Date.now() > until;
  } catch {
    return true;
  }
}

function dismiss() {
  try {
    localStorage.setItem(STORAGE_KEY, (Date.now() + COOLDOWN_MS).toString());
  } catch {
    // ignore
  }
  visible.value = false;
}

onMounted(() => {
  if (isMobile() && shouldShow()) {
    visible.value = true;
  }
});
</script>

<template>
  <Transition name="mobile-warn">
    <div v-if="visible" class="mobile-warn-overlay">
      <div class="mobile-warn-card">
        <div class="mobile-warn__icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
            <line x1="12" y1="18" x2="12.01" y2="18" />
          </svg>
        </div>
        <p class="mobile-warn__text">
          本网站移动端适配尚未完成，可能存在布局问题，敬请谅解！
        </p>
        <button class="mobile-warn__btn" @click="dismiss">
          确认
        </button>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.mobile-warn-overlay {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  padding: 24px;
}

.mobile-warn-card {
  background: var(--bg-glass-strong, rgba(255, 255, 255, 0.92));
  backdrop-filter: blur(24px) saturate(160%);
  -webkit-backdrop-filter: blur(24px) saturate(160%);
  border: 1px solid var(--border-glass);
  border-radius: 20px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
  padding: 32px 28px 24px;
  max-width: 340px;
  width: 100%;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.mobile-warn__icon {
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(245, 158, 66, 0.12);
  color: var(--accent);
}

.mobile-warn__icon svg {
  width: 24px;
  height: 24px;
}

.mobile-warn__text {
  margin: 0;
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--text-main);
  font-family: var(--font-family-base);
}

.mobile-warn__btn {
  width: 100%;
  padding: 12px 24px;
  border: none;
  border-radius: 999px;
  background: var(--gradient-primary);
  color: #fff;
  font-size: 0.9375rem;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.mobile-warn__btn:active {
  transform: scale(0.96);
}

/* Dark theme */
:global(.dark-theme) .mobile-warn-card {
  background: rgba(36, 31, 26, 0.92);
  border-color: rgba(255, 179, 105, 0.15);
}

:global(.dark-theme) .mobile-warn__icon {
  background: rgba(255, 179, 105, 0.15);
  color: #ffb369;
}

/* Transition */
.mobile-warn-enter-active {
  transition: opacity 0.3s ease;
}

.mobile-warn-leave-active {
  transition: opacity 0.25s ease;
}

.mobile-warn-enter-from,
.mobile-warn-leave-to {
  opacity: 0;
}

.mobile-warn-enter-active .mobile-warn-card {
  animation: card-pop-in 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
}

@keyframes card-pop-in {
  0% {
    opacity: 0;
    transform: scale(0.85) translateY(20px);
  }
  100% {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}
</style>
