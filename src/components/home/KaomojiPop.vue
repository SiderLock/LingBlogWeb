<script setup lang="ts">
import { ref, watch } from 'vue';

interface Props {
  kaomoji: string;
  trigger: number;
}

const props = defineProps<Props>();
const isVisible = ref(false);
const animating = ref(false);

watch(() => props.trigger, () => {
  if (animating.value) return;
  animating.value = true;
  isVisible.value = true;

  setTimeout(() => {
    isVisible.value = false;
    setTimeout(() => { animating.value = false; }, 300);
  }, 400);
});
</script>

<template>
  <Transition name="kaomoji-pop">
    <span v-if="isVisible" class="kaomoji-pop">{{ kaomoji }}</span>
  </Transition>
</template>

<style scoped>
.kaomoji-pop {
  position: fixed;
  bottom: 80px;
  right: 24px;
  font-size: 24px;
  z-index: 101;
  pointer-events: none;
}

.kaomoji-pop-enter-active {
  animation: kaomoji-in 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.kaomoji-pop-leave-active {
  animation: kaomoji-out 0.3s ease-in forwards;
}

@keyframes kaomoji-in {
  0% {
    opacity: 0;
    transform: translateY(30px) scale(0);
  }
  60% {
    transform: translateY(-5px) scale(1.2);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes kaomoji-out {
  0% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  100% {
    opacity: 0;
    transform: translateY(-30px) scale(0);
  }
}

@media (max-width: 768px) {
  .kaomoji-pop {
    bottom: 60px;
    right: 16px;
    font-size: 20px;
  }
}
</style>
