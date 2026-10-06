<template>
  <button 
    class="modern-btn" 
    :class="[
      `modern-btn--${variant}`,
      `modern-btn--${size}`,
      {
        'modern-btn--loading': loading,
        'modern-btn--disabled': disabled,
        'modern-btn--icon-only': iconOnly
      }
    ]"
    :disabled="disabled || loading"
    @click="handleClick"
  >
    <span v-if="loading" class="modern-btn__loader"></span>
    <span v-if="icon && !loading" class="modern-btn__icon">
      <AppIcon :name="icon" :size="iconSize" />
    </span>
    <span v-if="!iconOnly" class="modern-btn__text">
      <slot />
    </span>
    <span v-if="iconRight && !loading" class="modern-btn__icon-right">
      <AppIcon :name="iconRight" :size="iconSize" />
    </span>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '../common/AppIcon.vue';

interface Props {
  variant?: 'primary' | 'secondary' | 'success' | 'danger' | 'ghost' | 'glass';
  size?: 'sm' | 'md' | 'lg';
  icon?: string;
  iconRight?: string;
  iconOnly?: boolean;
  loading?: boolean;
  disabled?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'primary',
  size: 'md',
  iconOnly: false,
  loading: false,
  disabled: false,
});

const emit = defineEmits<{
  click: [event: MouseEvent];
}>();

const iconSize = computed(() => {
  return props.size === 'sm' ? 16 : props.size === 'lg' ? 24 : 20;
});

const handleClick = (event: MouseEvent) => {
  if (!props.disabled && !props.loading) {
    emit('click', event);
  }
};
</script>

<style scoped>
.modern-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  font-family: inherit;
  font-weight: 600;
  border: none;
  border-radius: 12px;
  cursor: pointer;
  transition:
    transform 0.3s cubic-bezier(0.4, 0, 0.2, 1),
    scale var(--press-out) var(--ease-spring),
    box-shadow 0.3s cubic-bezier(0.4, 0, 0.2, 1),
    background-color 0.3s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.3s;
  overflow: hidden;
  white-space: nowrap;
}

.modern-btn::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  opacity: 0;
  transition: opacity 0.3s;
  pointer-events: none;
}

.modern-btn:hover::before {
  opacity: 0.1;
  background: radial-gradient(circle at center, white 0%, transparent 70%);
}

.modern-btn:active {
  scale: var(--press-sink-deep);
  transition-duration: var(--press-in);
  transition-timing-function: var(--ease-standard);
}

/* Sizes */
.modern-btn--sm {
  padding: 0.5rem 1rem;
  font-size: 0.875rem;
  border-radius: 8px;
}

.modern-btn--md {
  padding: 0.75rem 1.5rem;
  font-size: 1rem;
}

.modern-btn--lg {
  padding: 1rem 2rem;
  font-size: 1.125rem;
  border-radius: 14px;
}

.modern-btn--icon-only {
  padding: 0.75rem;
}

.modern-btn--icon-only.modern-btn--sm {
  padding: 0.5rem;
}

.modern-btn--icon-only.modern-btn--lg {
  padding: 1rem;
}

/* Variants */
.modern-btn--primary {
  background: linear-gradient(135deg, var(--primary-500), var(--primary-600));
  color: white;
  box-shadow: 0 4px 14px rgba(245, 158, 66, 0.3);
}

.modern-btn--primary:hover {
  box-shadow: 0 6px 20px rgba(245, 158, 66, 0.4);
  transform: translateY(-2px);
}

.modern-btn--secondary {
  background: linear-gradient(135deg, var(--gray-600), var(--gray-700));
  color: white;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.1);
}

.modern-btn--secondary:hover {
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.15);
  transform: translateY(-2px);
}

.modern-btn--success {
  background: linear-gradient(135deg, #22c55e, #16a34a);
  color: white;
  box-shadow: 0 4px 14px rgba(34, 197, 94, 0.3);
}

.modern-btn--success:hover {
  box-shadow: 0 6px 20px rgba(34, 197, 94, 0.4);
  transform: translateY(-2px);
}

.modern-btn--danger {
  background: linear-gradient(135deg, #ef4444, #dc2626);
  color: white;
  box-shadow: 0 4px 14px rgba(239, 68, 68, 0.3);
}

.modern-btn--danger:hover {
  box-shadow: 0 6px 20px rgba(239, 68, 68, 0.4);
  transform: translateY(-2px);
}

.modern-btn--ghost {
  background: transparent;
  color: var(--text-primary);
  border: 2px solid var(--border-color);
}

.modern-btn--ghost:hover {
  background: var(--surface-hover);
  border-color: var(--primary-500);
  color: var(--primary-500);
}

.modern-btn--glass {
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.2);
  color: var(--text-primary);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.1);
}

.modern-btn--glass:hover {
  background: rgba(255, 255, 255, 0.15);
  border-color: rgba(255, 255, 255, 0.3);
  transform: translateY(-2px);
}

/* Loading state */
.modern-btn--loading {
  pointer-events: none;
  opacity: 0.7;
}

.modern-btn__loader {
  width: 1rem;
  height: 1rem;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: spin 0.6s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* Disabled state */
.modern-btn--disabled {
  opacity: 0.5;
  cursor: not-allowed;
  pointer-events: none;
}

/* Dark mode */
:global([data-theme="dark"]) .modern-btn--ghost {
  border-color: var(--border-color);
}

:global([data-theme="dark"]) .modern-btn--glass {
  background: rgba(0, 0, 0, 0.3);
  border-color: rgba(255, 255, 255, 0.1);
}
</style>
