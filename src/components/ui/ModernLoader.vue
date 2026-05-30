<template>
  <div class="modern-loader" :class="`modern-loader--${variant}`">
    <div class="modern-loader__spinner"></div>
    <p v-if="text" class="modern-loader__text">{{ text }}</p>
  </div>
</template>

<script setup lang="ts">
interface Props {
  variant?: 'spin' | 'dots' | 'pulse' | 'bars';
  text?: string;
}

withDefaults(defineProps<Props>(), {
  variant: 'spin',
});
</script>

<style scoped>
.modern-loader {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  padding: 2rem;
}

.modern-loader__text {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
  animation: pulse-text 2s ease-in-out infinite;
}

@keyframes pulse-text {
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
}

/* Spinner Variant */
.modern-loader--spin .modern-loader__spinner {
  width: 48px;
  height: 48px;
  border: 4px solid var(--border-color);
  border-top-color: var(--primary-500);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* Dots Variant */
.modern-loader--dots .modern-loader__spinner {
  display: flex;
  gap: 0.5rem;
}

.modern-loader--dots .modern-loader__spinner::before,
.modern-loader--dots .modern-loader__spinner::after,
.modern-loader--dots .modern-loader__spinner {
  content: '';
  width: 12px;
  height: 12px;
  background: var(--primary-500);
  border-radius: 50%;
  animation: bounce 1.4s ease-in-out infinite;
}

.modern-loader--dots .modern-loader__spinner::before {
  animation-delay: -0.32s;
}

.modern-loader--dots .modern-loader__spinner::after {
  animation-delay: -0.16s;
}

@keyframes bounce {
  0%, 80%, 100% {
    transform: scale(0);
    opacity: 0.5;
  }
  40% {
    transform: scale(1);
    opacity: 1;
  }
}

/* Pulse Variant */
.modern-loader--pulse .modern-loader__spinner {
  width: 48px;
  height: 48px;
  background: var(--primary-500);
  border-radius: 50%;
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% {
    transform: scale(1);
    opacity: 1;
  }
  50% {
    transform: scale(1.5);
    opacity: 0.5;
  }
}

/* Bars Variant */
.modern-loader--bars .modern-loader__spinner {
  display: flex;
  gap: 0.375rem;
  height: 48px;
  align-items: flex-end;
}

.modern-loader--bars .modern-loader__spinner::before,
.modern-loader--bars .modern-loader__spinner::after,
.modern-loader--bars .modern-loader__spinner {
  content: '';
  width: 6px;
  background: var(--primary-500);
  border-radius: 3px;
  animation: bars 1.2s ease-in-out infinite;
}

.modern-loader--bars .modern-loader__spinner::before {
  animation-delay: -0.4s;
}

.modern-loader--bars .modern-loader__spinner {
  animation-delay: -0.2s;
}

@keyframes bars {
  0%, 100% {
    height: 16px;
  }
  50% {
    height: 48px;
  }
}
</style>
