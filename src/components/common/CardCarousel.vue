<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import AppIcon from './AppIcon.vue';

interface Props {
  total: number;
  autoPlay?: boolean;
  interval?: number;
}

const props = withDefaults(defineProps<Props>(), {
  autoPlay: false,
  interval: 5000,
});

const currentIndex = ref(0);
const isHovering = ref(false);
const slideDirection = ref<'next' | 'prev'>('next');
let timer: ReturnType<typeof setInterval> | null = null;

const isFirst = computed(() => currentIndex.value === 0);
const isLast = computed(() => currentIndex.value === props.total - 1);

function prev() {
  if (isFirst.value) return;
  slideDirection.value = 'prev';
  currentIndex.value--;
}

function next() {
  if (isLast.value) return;
  slideDirection.value = 'next';
  currentIndex.value++;
}

function goTo(index: number) {
  if (index < 0 || index >= props.total || index === currentIndex.value) return;
  slideDirection.value = index > currentIndex.value ? 'next' : 'prev';
  currentIndex.value = index;
}

function startAutoPlay() {
  stopAutoPlay();
  if (!props.autoPlay) return;
  timer = setInterval(() => {
    if (!isHovering.value) {
      if (currentIndex.value < props.total - 1) {
        slideDirection.value = 'next';
        currentIndex.value++;
      } else {
        slideDirection.value = 'next';
        currentIndex.value = 0;
      }
    }
  }, props.interval);
}

function stopAutoPlay() {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

function onMouseEnter() {
  isHovering.value = true;
}

function onMouseLeave() {
  isHovering.value = false;
}

watch(() => props.autoPlay, (val) => {
  if (val) startAutoPlay();
  else stopAutoPlay();
});

watch(() => props.interval, () => {
  if (props.autoPlay) startAutoPlay();
});

onMounted(() => {
  if (props.autoPlay) startAutoPlay();
});

onUnmounted(() => {
  stopAutoPlay();
});

defineExpose({ prev, next, goTo, currentIndex });
</script>

<template>
  <div
    class="card-carousel"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <div class="carousel-header">
      <slot name="header" />
      <div class="carousel-counter">{{ currentIndex + 1 }} / {{ total }}</div>
    </div>

    <div class="carousel-body">
      <button
        class="carousel-arrow carousel-arrow--prev"
        :disabled="isFirst"
        aria-label="Previous"
        @click="prev"
      >
        <AppIcon name="chevron-left" :size="20" />
      </button>

      <div class="carousel-track">
        <Transition :name="slideDirection === 'next' ? 'slide-next' : 'slide-prev'">
          <div :key="currentIndex" class="carousel-slide">
            <slot :index="currentIndex" />
          </div>
        </Transition>
      </div>

      <button
        class="carousel-arrow carousel-arrow--next"
        :disabled="isLast"
        aria-label="Next"
        @click="next"
      >
        <AppIcon name="chevron-right" :size="20" />
      </button>
    </div>

    <div class="carousel-dots">
      <button
        v-for="i in total"
        :key="i"
        class="carousel-dot"
        :class="{ 'carousel-dot--active': i - 1 === currentIndex }"
        :aria-label="`Go to slide ${i}`"
        @click="goTo(i - 1)"
      />
    </div>
  </div>
</template>

<style scoped>
.card-carousel {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-lg);
}

.carousel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.carousel-counter {
  font-size: var(--font-size-sm);
  color: var(--text-tertiary);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.carousel-body {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
}

.carousel-arrow {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: var(--radius-full);
  border: 1px solid var(--color-border-light);
  background: var(--color-bg-primary);
  color: var(--text-secondary);
  cursor: pointer;
  flex-shrink: 0;
  transition: all var(--transition-base);
}

.carousel-arrow:hover:not(:disabled) {
  border-color: var(--color-primary);
  color: var(--color-primary);
  box-shadow: 0 2px 8px rgba(var(--color-primary-rgb), 0.15);
}

.carousel-arrow:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.carousel-track {
  flex: 1;
  overflow: hidden;
  position: relative;
  min-height: 1px;
}

.carousel-slide {
  width: 100%;
}

.carousel-dots {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.carousel-dot {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  border: none;
  background: var(--text-tertiary);
  opacity: 0.35;
  cursor: pointer;
  padding: 0;
  transition: all var(--transition-base);
}

.carousel-dot:hover {
  opacity: 0.6;
}

.carousel-dot--active {
  width: 24px;
  opacity: 1;
  background: var(--color-primary);
}

/* Slide transitions — translateX only, NO scale */
.slide-next-enter-active,
.slide-next-leave-active,
.slide-prev-enter-active,
.slide-prev-leave-active {
  transition: all var(--transition-normal);
}

.slide-next-enter-from {
  opacity: 0;
  transform: translateX(20px);
}
.slide-next-leave-to {
  opacity: 0;
  transform: translateX(-20px);
}

.slide-prev-enter-from {
  opacity: 0;
  transform: translateX(-20px);
}
.slide-prev-leave-to {
  opacity: 0;
  transform: translateX(20px);
}
</style>
