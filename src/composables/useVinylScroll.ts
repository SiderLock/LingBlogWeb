import { ref, onMounted, onUnmounted } from 'vue';
import { TOTAL_TRACKS, DEGREES_PER_TRACK } from '../data/tracks';

const currentTrack = ref(0);
const isTransitioning = ref(false);
const vinylRotation = ref(0);

let onTrackChange: ((newTrack: number, oldTrack: number) => void) | null = null;

export function setOnTrackChange(cb: (newTrack: number, oldTrack: number) => void) {
  onTrackChange = cb;
}

export function goToTrack(index: number) {
  if (index < 0 || index >= TOTAL_TRACKS) return;
  if (isTransitioning.value) return;
  if (index === currentTrack.value) return;

  const oldTrack = currentTrack.value;
  isTransitioning.value = true;
  currentTrack.value = index;
  vinylRotation.value = index * DEGREES_PER_TRACK;

  onTrackChange?.(index, oldTrack);

  setTimeout(() => {
    isTransitioning.value = false;
  }, 600);
}

function onWheel(e: WheelEvent) {
  e.preventDefault();
  if (isTransitioning.value) return;

  const direction = e.deltaY > 0 ? 1 : -1;
  goToTrack(currentTrack.value + direction);
}

let touchStartY = 0;

function onTouchStart(e: TouchEvent) {
  touchStartY = e.touches[0].clientY;
}

function onTouchEnd(e: TouchEvent) {
  const deltaY = touchStartY - e.changedTouches[0].clientY;
  if (Math.abs(deltaY) < 50) return;

  const direction = deltaY > 0 ? 1 : -1;
  goToTrack(currentTrack.value + direction);
}

export function useVinylScroll() {
  onMounted(() => {
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
  });

  onUnmounted(() => {
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('touchstart', onTouchStart);
    window.removeEventListener('touchend', onTouchEnd);
  });

  return {
    currentTrack,
    isTransitioning,
    vinylRotation,
    goToTrack,
    setOnTrackChange,
  };
}
