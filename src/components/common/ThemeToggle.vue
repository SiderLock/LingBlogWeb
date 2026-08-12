<script setup lang="ts">
import { computed, ref } from 'vue';
import { useThemeStore } from '../../stores/theme';

const themeStore = useThemeStore();
const switchRef = ref<HTMLElement | null>(null);

const isDark = computed(() => themeStore.isDark);
const isTransitioning = computed(() => themeStore.isThemeTransitioning);
const controlLabel = computed(() => isDark.value ? '切换为浅色模式' : '切换为深色模式');

const handleToggle = () => {
  const rect = switchRef.value?.getBoundingClientRect();
  themeStore.toggleTheme(rect ? {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  } : undefined);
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
/* Theme Switch Container */
.theme-switch {
  font-size: 17px;
  position: relative;
  display: inline-block;
  width: 4em;
  height: 2.2em;
  border-radius: 30px;
  box-shadow: 
    0 2px 8px rgba(0, 0, 0, 0.1),
    inset 0 1px 0 rgba(255, 255, 255, 0.5);
  cursor: pointer;
  transition: transform 0.2s;
}

.theme-switch:hover {
  transform: scale(1.05);
}

.theme-switch:active {
  transform: scale(0.98);
}

.theme-switch--busy {
  pointer-events: none;
}

.theme-switch--busy .slider {
  filter: saturate(1.12);
}

/* Hide default checkbox */
.theme-switch input {
  opacity: 0;
  width: 0;
  height: 0;
  position: absolute;
}

/* The slider background */
.slider {
  position: absolute;
  cursor: pointer;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: linear-gradient(180deg, #87ceeb 0%, #4a9fd8 100%);
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  border-radius: 30px;
  overflow: hidden;
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.1);
}

/* Sun/Moon toggle ball */
.slider:before {
  position: absolute;
  content: "";
  height: 1.2em;
  width: 1.2em;
  border-radius: 50%;
  left: 0.5em;
  bottom: 0.5em;
  background: #fff;
  transition: all 0.4s cubic-bezier(0.68, -0.55, 0.265, 1.55);
  box-shadow: 
    inset -8px -4px 0px 0px #ffcf48,
    0 2px 8px rgba(255, 207, 72, 0.4);
}

/* Night sky background */
.theme-switch input:checked + .slider {
  background: linear-gradient(180deg, #1a1a2e 0%, #0f0f1e 100%);
}

/* Moon with craters */
.theme-switch input:checked + .slider:before {
  transform: translateX(1.8em);
  background: #f5f5f5;
  box-shadow: 
    inset -6px -2px 0px 0px #e0e0e0,
    inset -10px 5px 0px 0px #d0d0d0,
    0 0 20px rgba(245, 245, 245, 0.5),
    0 2px 8px rgba(0, 0, 0, 0.3);
}

/* Stars */
.star {
  background-color: #fff;
  border-radius: 50%;
  position: absolute;
  width: 3px;
  height: 3px;
  transition: all 0.4s;
  opacity: 0;
  box-shadow: 0 0 4px rgba(255, 255, 255, 0.8);
}

.star_1 {
  left: 2.3em;
  top: 0.5em;
  width: 4px;
  height: 4px;
  transition-delay: 0.1s;
}

.star_2 {
  left: 2em;
  top: 1.3em;
  width: 3px;
  height: 3px;
  transition-delay: 0.15s;
}

.star_3 {
  left: 3em;
  top: 0.8em;
  width: 3px;
  height: 3px;
  transition-delay: 0.2s;
}

.star_4 {
  left: 2.6em;
  top: 1.5em;
  width: 2px;
  height: 2px;
  transition-delay: 0.25s;
}

.theme-switch input:checked + .slider .star {
  opacity: 1;
}

/* Cloud */
.cloud {
  width: 3.5em;
  height: auto;
  position: absolute;
  bottom: 0.3em;
  left: 0.3em;
  opacity: 1;
  transition: all 0.4s ease-out;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.1));
}

.theme-switch input:checked + .slider .cloud {
  opacity: 0;
  transform: translateY(10px) scale(0.8);
}

/* Responsive */
@media (max-width: 768px) {
  .theme-switch {
    font-size: 15px;
  }
}

/* Dark theme adaptation */
:global([data-theme="dark"]) .theme-switch {
  box-shadow: 
    0 2px 8px rgba(0, 0, 0, 0.3),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}
</style>
