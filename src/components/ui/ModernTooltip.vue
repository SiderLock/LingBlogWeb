<template>
  <transition name="modern-tooltip">
    <div
      v-if="visible"
      ref="_tooltipRef"
      class="modern-tooltip"
      :class="`modern-tooltip--${position}`"
      :style="tooltipStyle"
    >
      <div class="modern-tooltip__arrow"></div>
      <div class="modern-tooltip__content">
        <slot />
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';

interface Props {
  visible?: boolean;
  position?: 'top' | 'bottom' | 'left' | 'right';
  x?: number;
  y?: number;
}

const props = withDefaults(defineProps<Props>(), {
  visible: false,
  position: 'top',
  x: 0,
  y: 0,
});

const _tooltipRef = ref<HTMLElement>();
// template ref for tooltip positioning
void _tooltipRef;

const tooltipStyle = computed(() => ({
  left: `${props.x}px`,
  top: `${props.y}px`,
}));
</script>

<style scoped>
.modern-tooltip {
  position: fixed;
  z-index: 9999;
  padding: 0.5rem 0.75rem;
  background: rgba(0, 0, 0, 0.9);
  color: white;
  font-size: 0.875rem;
  border-radius: 8px;
  backdrop-filter: blur(10px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  pointer-events: none;
  max-width: 200px;
  word-wrap: break-word;
}

.modern-tooltip__arrow {
  position: absolute;
  width: 8px;
  height: 8px;
  background: inherit;
  transform: rotate(45deg);
}

.modern-tooltip--top {
  transform: translate(-50%, calc(-100% - 8px));
}

.modern-tooltip--top .modern-tooltip__arrow {
  bottom: -4px;
  left: 50%;
  transform: translateX(-50%) rotate(45deg);
}

.modern-tooltip--bottom {
  transform: translate(-50%, 8px);
}

.modern-tooltip--bottom .modern-tooltip__arrow {
  top: -4px;
  left: 50%;
  transform: translateX(-50%) rotate(45deg);
}

.modern-tooltip--left {
  transform: translate(calc(-100% - 8px), -50%);
}

.modern-tooltip--left .modern-tooltip__arrow {
  right: -4px;
  top: 50%;
  transform: translateY(-50%) rotate(45deg);
}

.modern-tooltip--right {
  transform: translate(8px, -50%);
}

.modern-tooltip--right .modern-tooltip__arrow {
  left: -4px;
  top: 50%;
  transform: translateY(-50%) rotate(45deg);
}

/* Transitions */
.modern-tooltip-enter-active,
.modern-tooltip-leave-active {
  transition: all 0.2s ease;
}

.modern-tooltip-enter-from,
.modern-tooltip-leave-to {
  opacity: 0;
  transform: translate(-50%, calc(-100% - 4px)) scale(0.9);
}

:global([data-theme="dark"]) .modern-tooltip {
  background: rgba(255, 255, 255, 0.95);
  color: var(--gray-900);
}
</style>
