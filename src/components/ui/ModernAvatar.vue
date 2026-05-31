<template>
  <div 
    class="modern-avatar" 
    :class="[
      `modern-avatar--${size}`,
      {
        'modern-avatar--rounded': shape === 'circle',
        'modern-avatar--square': shape === 'square',
      }
    ]"
    :style="avatarStyle"
  >
    <img 
      v-if="src" 
      :src="src" 
      :alt="alt"
      class="modern-avatar__image"
      @error="handleError"
    />
    <span v-else-if="initials" class="modern-avatar__initials">
      {{ initials }}
    </span>
    <AppIcon v-else name="user" :size="iconSize" />
    
    <div v-if="status" class="modern-avatar__status" :class="`modern-avatar__status--${status}`"></div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import AppIcon from '../common/AppIcon.vue';

interface Props {
  src?: string;
  alt?: string;
  initials?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  shape?: 'circle' | 'square';
  status?: 'online' | 'offline' | 'away' | 'busy';
  bgColor?: string;
}

const props = withDefaults(defineProps<Props>(), {
  size: 'md',
  shape: 'circle',
  alt: 'Avatar',
});

const emit = defineEmits<{
  error: [];
}>();

const imageError = ref(false);

const sizeMap = {
  xs: 24,
  sm: 32,
  md: 40,
  lg: 56,
  xl: 80,
};

const iconSize = computed(() => {
  const size = sizeMap[props.size];
  return Math.floor(size * 0.5);
});

const avatarStyle = computed(() => {
  if (!props.bgColor) return {};
  return {
    backgroundColor: props.bgColor,
  };
});

const handleError = () => {
  imageError.value = true;
  emit('error');
};
</script>

<style scoped>
.modern-avatar {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: var(--gray-200);
  color: var(--gray-600);
  font-weight: 600;
  flex-shrink: 0;
  user-select: none;
}

.modern-avatar--xs {
  width: 24px;
  height: 24px;
  font-size: 0.625rem;
}

.modern-avatar--sm {
  width: 32px;
  height: 32px;
  font-size: 0.75rem;
}

.modern-avatar--md {
  width: 40px;
  height: 40px;
  font-size: 0.875rem;
}

.modern-avatar--lg {
  width: 56px;
  height: 56px;
  font-size: 1rem;
}

.modern-avatar--xl {
  width: 80px;
  height: 80px;
  font-size: 1.5rem;
}

.modern-avatar--rounded {
  border-radius: 50%;
}

.modern-avatar--square {
  border-radius: 8px;
}

.modern-avatar__image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.modern-avatar__initials {
  text-transform: uppercase;
}

.modern-avatar__status {
  position: absolute;
  bottom: 0;
  right: 0;
  width: 25%;
  height: 25%;
  border-radius: 50%;
  border: 2px solid var(--surface-primary);
}

.modern-avatar__status--online {
  background: #22c55e;
}

.modern-avatar__status--offline {
  background: #94a3b8;
}

.modern-avatar__status--away {
  background: #f59e0b;
}

.modern-avatar__status--busy {
  background: #ef4444;
}

:global([data-theme="dark"]) .modern-avatar {
  background: var(--gray-700);
  color: var(--gray-300);
}
</style>
