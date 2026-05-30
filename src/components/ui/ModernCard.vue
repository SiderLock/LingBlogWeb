<template>
  <div 
    class="modern-card" 
    :class="[
      `modern-card--${variant}`,
      {
        'modern-card--hoverable': hoverable,
        'modern-card--bordered': bordered,
      }
    ]"
  >
    <div v-if="$slots.header || title" class="modern-card__header">
      <slot name="header">
        <h3 class="modern-card__title">{{ title }}</h3>
      </slot>
      <div v-if="$slots.actions" class="modern-card__actions">
        <slot name="actions" />
      </div>
    </div>
    
    <div class="modern-card__body">
      <slot />
    </div>
    
    <div v-if="$slots.footer" class="modern-card__footer">
      <slot name="footer" />
    </div>
    
    <!-- Decorative elements -->
    <div v-if="variant === 'glow'" class="modern-card__glow"></div>
  </div>
</template>

<script setup lang="ts">
interface Props {
  variant?: 'default' | 'glass' | 'glow' | 'gradient';
  title?: string;
  hoverable?: boolean;
  bordered?: boolean;
}

withDefaults(defineProps<Props>(), {
  variant: 'default',
  hoverable: false,
  bordered: false,
});
</script>

<style scoped>
.modern-card {
  position: relative;
  background: var(--bg-surface-1);
  border-radius: 16px;
  padding: 1.5rem;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  backdrop-filter: blur(var(--glass-blur));
}

.modern-card--hoverable {
  cursor: pointer;
}

.modern-card--hoverable:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-lg);
  background: var(--bg-surface-2);
}

.modern-card--bordered {
  border: 1px solid var(--border-light);
}

/* Variant: Glass */
.modern-card--glass {
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(20px);
  border: 1px solid rgba(255, 255, 255, 0.2);
  box-shadow: var(--shadow-md);
}

:global([data-theme="dark"]) .modern-card--glass {
  background: rgba(15, 23, 42, 0.4);
  border-color: rgba(255, 255, 255, 0.08);
}

/* Variant: Glow */
.modern-card--glow {
  background: var(--bg-surface-1);
  border: 1px solid var(--color-primary);
  box-shadow: 
    var(--shadow-glow),
    var(--shadow-md);
}

.modern-card--glow:hover {
  box-shadow: 
    var(--shadow-glow),
    var(--shadow-lg);
}

.modern-card__glow {
  position: absolute;
  inset: -2px;
  border-radius: inherit;
  background: var(--gradient-primary);
  opacity: 0;
  z-index: -1;
  transition: opacity 0.3s;
  filter: blur(20px);
}

.modern-card--glow:hover .modern-card__glow {
  opacity: 0.3;
}

/* Variant: Gradient */
.modern-card--gradient {
  background: linear-gradient(135deg, 
    var(--bg-surface-1) 0%, 
    rgba(var(--color-primary-rgb), 0.05) 100%
  );
  border: 1px solid var(--color-primary);
}

/* Header */
.modern-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border-light);
}

.modern-card__title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
}

.modern-card__actions {
  display: flex;
  gap: 0.5rem;
}

/* Body */
.modern-card__body {
  color: var(--text-secondary);
  line-height: 1.6;
}

/* Footer */
.modern-card__footer {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border-light);
}

/* Responsive */
@media (max-width: 768px) {
  .modern-card {
    padding: 1rem;
    border-radius: 12px;
  }
  
  .modern-card__title {
    font-size: 1.125rem;
  }
}
</style>
