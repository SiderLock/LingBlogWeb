<script setup lang="ts">
import { computed, ref } from 'vue';
import { useThemeStore } from '../../stores/theme';

const themeStore = useThemeStore();
const switchRef = ref<HTMLElement | null>(null);

const isDark = computed(() => themeStore.isDark);
const isTransitioning = computed(() => themeStore.isThemeTransitioning);
/** auto（默认，从未手动切过）时页面跟随手机/桌面的深浅色设置 */
const followingSystem = computed(() => themeStore.currentTheme === 'auto');
const controlLabel = computed(() => {
  const action = isDark.value ? '切换为浅色模式' : '切换为深色模式';
  return followingSystem.value ? `${action}（当前跟随系统外观）` : action;
});

const handleToggle = () => {
  const rect = switchRef.value?.getBoundingClientRect();
  themeStore.toggleTheme(rect ? {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  } : undefined);
  const el = switchRef.value;
  if (el) {
    el.classList.remove('micro-success');
    void el.offsetWidth;
    el.classList.add('micro-success');
    window.setTimeout(() => el.classList.remove('micro-success'), 480);
  }
};
</script>

<template>
  <label ref="switchRef" class="theme-switch" :class="{ 'theme-switch--busy': isTransitioning }">
    <input 
      type="checkbox" 
      :checked="isDark"
      :disabled="isTransitioning"
      role="switch"
      :aria-label="controlLabel"
      :aria-checked="isDark"
      :aria-busy="isTransitioning"
      @change="handleToggle"
    />
    <span class="slider">
      <!-- 星星 (夜晚) -->
      <span class="star star_1"></span>
      <span class="star star_2"></span>
      <span class="star star_3"></span>
      <span class="star star_4"></span>
      
      <!-- 云朵 (白天) -->
      <svg class="cloud" viewBox="0 0 60 30" xmlns="http://www.w3.org/2000/svg">
        <path d="M 10 15 Q 10 8 17 8 Q 20 3 27 3 Q 35 3 38 10 Q 45 10 45 17 Q 45 23 38 23 L 17 23 Q 10 23 10 15 Z" 
              fill="white" opacity="0.9"/>
      </svg>
    </span>
  </label>
</template>

<style scoped>
.theme-switch {
  --switch-width: 62px;
  --switch-height: 40px;
  --switch-inset: 5px;
  --switch-thumb: 30px;
  position: relative;
  display: inline-block;
  width: var(--switch-width);
  height: var(--switch-height);
  min-height: 44px;
  border-radius: 999px;
  cursor: pointer;
  isolation: isolate;
  scale: 1;
  transition:
    transform 0.24s var(--ease-spring),
    scale var(--press-out) var(--ease-spring),
    filter 0.32s ease;
}

.theme-switch:hover {
  transform: translateY(-1px) scale(1.025);
}

.theme-switch:active {
  scale: var(--press-sink);
  transition-duration: var(--press-in);
  transition-timing-function: var(--ease-standard);
}

.theme-switch--busy {
  pointer-events: none;
  transform: none;
}

.theme-switch--busy .slider {
  filter: saturate(1.08) brightness(1.03);
}

.theme-switch input {
  opacity: 0;
  width: 100%;
  height: 100%;
  position: absolute;
  inset: 0;
  z-index: 3;
  margin: 0;
  cursor: pointer;
}

.slider {
  position: absolute;
  inset: 0;
  border: 1px solid rgba(65, 139, 176, 0.24);
  border-radius: inherit;
  overflow: hidden;
  background:
    radial-gradient(circle at 78% 24%, rgba(255, 255, 255, 0.88), transparent 24%),
    linear-gradient(135deg, #9edcf1 0%, #6ebce2 52%, #f7d19a 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.72),
    inset 0 -8px 16px rgba(44, 128, 174, 0.12),
    0 5px 14px rgba(58, 130, 164, 0.2);
  transition:
    background 0.48s var(--ease-standard),
    border-color 0.42s ease,
    box-shadow 0.42s ease,
    filter 0.3s ease;
  pointer-events: none;
}

.slider:before {
  position: absolute;
  content: '';
  left: var(--switch-inset);
  top: var(--switch-inset);
  width: var(--switch-thumb);
  height: var(--switch-thumb);
  border-radius: 50%;
  z-index: 2;
  background: linear-gradient(145deg, #fff8c7, #ffd45f 68%, #f6a93a);
  box-shadow:
    inset -3px -4px 7px rgba(224, 132, 28, 0.2),
    0 0 0 1px rgba(255, 255, 255, 0.72),
    0 3px 10px rgba(221, 139, 38, 0.42);
  transition:
    transform 0.48s var(--ease-spring),
    background 0.42s ease,
    box-shadow 0.42s ease;
}

.theme-switch input:checked + .slider {
  border-color: rgba(137, 148, 223, 0.24);
  background:
    radial-gradient(circle at 20% 78%, rgba(109, 86, 177, 0.26), transparent 33%),
    linear-gradient(145deg, #272846 0%, #17192f 58%, #0d1022 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    inset 0 -10px 18px rgba(3, 5, 16, 0.34),
    0 5px 16px rgba(8, 10, 28, 0.34);
}

.theme-switch input:checked + .slider:before {
  transform: translateX(calc(var(--switch-width) - var(--switch-thumb) - var(--switch-inset) * 2));
  background: radial-gradient(circle at 36% 34%, #fffdf3 0 20%, #e8e7df 58%, #c9cad4 100%);
  box-shadow:
    inset -5px -3px 7px rgba(90, 91, 116, 0.2),
    0 0 0 1px rgba(255, 255, 255, 0.64),
    0 0 14px rgba(232, 229, 255, 0.42);
}

.star {
  position: absolute;
  width: 2px;
  height: 2px;
  border-radius: 50%;
  background: #fff9d9;
  opacity: 0;
  transform: scale(0.4);
  box-shadow: 0 0 5px rgba(245, 240, 255, 0.9);
  transition: opacity 0.32s ease, transform 0.42s var(--ease-spring);
}

.star_1 { left: 11px; top: 8px; width: 3px; height: 3px; transition-delay: 0.08s; }
.star_2 { left: 20px; top: 19px; transition-delay: 0.13s; }
.star_3 { left: 27px; top: 7px; transition-delay: 0.18s; }
.star_4 { left: 8px; top: 22px; transition-delay: 0.23s; }

.theme-switch input:checked + .slider .star {
  opacity: 1;
  transform: scale(1);
}

.cloud {
  position: absolute;
  right: 1px;
  bottom: 2px;
  width: 31px;
  height: auto;
  opacity: 0.74;
  transform: translate3d(0, 0, 0) scale(0.86);
  filter: drop-shadow(0 1px 2px rgba(48, 105, 134, 0.12));
  transition: opacity 0.3s ease, transform 0.46s var(--ease-out-expo);
}

.theme-switch input:checked + .slider .cloud {
  opacity: 0;
  transform: translate3d(7px, 7px, 0) scale(0.68);
}

.theme-switch:focus-within {
  outline: 2px solid color-mix(in srgb, var(--accent) 68%, white);
  outline-offset: 3px;
}

:global([data-theme="dark"] .theme-switch) {
  filter: drop-shadow(0 4px 10px rgba(4, 5, 16, 0.2));
}

@media (prefers-reduced-motion: reduce) {
  .theme-switch,
  .slider,
  .slider::before,
  .star,
  .cloud {
    transition-duration: 0.01ms !important;
  }
}
</style>
