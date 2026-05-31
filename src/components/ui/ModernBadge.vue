<template>
  <span 
    class="modern-badge" 
    :class="[
      `modern-badge--${variant}`,
      `modern-badge--${size}`,
      {
        'modern-badge--dot': dot,
        'modern-badge--pulse': pulse,
      }
    ]"
  >
    <AppIcon v-if="icon && !dot" :name="icon" :size="iconSize" />
    <span v-if="!dot" class="modern-badge__text">
      <slot />
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '../common/AppIcon.vue';

interface Props {
  variant?: 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'gray';
  size?: 'sm' | 'md' | 'lg';
  icon?: string;
  dot?: boolean;
  pulse?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'primary',
  size: 'md',
  dot: false,
  pulse: false,
});

const iconSize = computed(() => {
  return props.size === 'sm' ? 12 : props.size === 'lg' ? 16 : 14;
});
</script>

<style scoped>
.modern-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-weight: 600;
  border-radius: 999px;
  white-space: nowrap;
  transition: all 0.2s;
}

/* Sizes */
.modern-badge--sm {
  padding: 0.25rem 0.625rem;
  font-size: 0.75rem;
}

.modern-badge--md {
  padding: 0.375rem 0.875rem;
  font-size: 0.875rem;
}

.modern-badge--lg {
  padding: 0.5rem 1rem;
  font-size: 1rem;
}

/* Dot variant */
.modern-badge--dot {
  width: 0.5rem;
  height: 0.5rem;
  padding: 0;
  border-radius: 50%;
}

.modern-badge--dot.modern-badge--md {
  width: 0.625rem;
  height: 0.625rem;
}

.modern-badge--dot.modern-badge--lg {
  width: 0.75rem;
  height: 0.75rem;
}

/* Pulse animation */
.modern-badge--pulse {
  position: relative;
}

.modern-badge--pulse::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: inherit;
  animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}

@keyframes pulse {
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0;
    transform: scale(1.5);
  }
}

/* Variants */
.modern-badge--primary {
  background: linear-gradient(135deg, var(--primary-500), var(--primary-600));
  color: white;
  box-shadow: 0 2px 8px rgba(245, 158, 66, 0.3);
}

.modern-badge--success {
  background: linear-gradient(135deg, #22c55e, #16a34a);
  color: white;
  box-shadow: 0 2px 8px rgba(34, 197, 94, 0.3);
}

.modern-badge--warning {
  background: linear-gradient(135deg, #f59e0b, #d97706);
  color: white;
  box-shadow: 0 2px 8px rgba(245, 158, 11, 0.3);
}

.modern-badge--danger {
  background: linear-gradient(135deg, #ef4444, #dc2626);
  color: white;
  box-shadow: 0 2px 8px rgba(239, 68, 68, 0.3);
}

.modern-badge--info {
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  color: white;
  box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3);
}

.modern-badge--gray {
  background: var(--gray-200);
  color: var(--gray-700);
}

:global([data-theme="dark"]) .modern-badge--gray {
  background: var(--gray-700);
  color: var(--gray-200);
}
</style>
