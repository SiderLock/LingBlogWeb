<script setup lang="ts">
defineProps<{ message: string; retry?: boolean; loading?: boolean }>();
defineEmits<{ retry: [] }>();
</script>

<template>
  <div class="load-notice" :role="retry ? 'alert' : 'status'" :aria-busy="loading || undefined">
    <p>{{ message }}</p>
    <button v-if="retry" type="button" :disabled="loading" @click="$emit('retry')">
      {{ loading ? '正在重试…' : '重新加载' }}
    </button>
  </div>
</template>

<style scoped>
.load-notice { padding: 18px; border: 1px solid var(--surface-card-border, var(--border-glass)); border-radius: 16px; background: var(--surface-card-bg, var(--bg-glass)); color: var(--text-main); text-align: center; }
.load-notice p { margin: 0; }
.load-notice button { margin-top: 12px; min-height: 44px; padding: 8px 18px; border: 1px solid currentColor; border-radius: 999px; color: inherit; background: transparent; font: inherit; cursor: pointer; }
.load-notice button:disabled { opacity: .6; cursor: wait; }
</style>
