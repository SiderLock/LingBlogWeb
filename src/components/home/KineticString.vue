<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { TRACKS } from '../../data/tracks';

interface Props {
  scrollTop: number;
  scrollHeight: number;
  currentTrack: number;
}
const props = defineProps<Props>();

// 滚动强度检测
const scrollIntensity = ref(0);
let lastScrollTop = 0;
let intensityTimer: number | undefined;

watch(() => props.scrollTop, (val) => {
  const velocity = Math.abs(val - lastScrollTop);
  lastScrollTop = val;

  // 滚动越快，强度越高（最大 1.0）
  const raw = Math.min(velocity / 100, 1);
  scrollIntensity.value = Math.max(scrollIntensity.value, raw);

  // 渐弱回弹
  if (intensityTimer) clearTimeout(intensityTimer);
  intensityTimer = window.setTimeout(() => {
    scrollIntensity.value = 0;
  }, 150);
});

// 振动光效样式（强度驱动高度和亮度）
const vibrationStyle = computed(() => {
  const i = scrollIntensity.value;
  // 静息：60% 高度，低亮度；满强度：95% 高度，高亮度
  const height = 60 + i * 35;
  const coreOpacity = 0.6 + i * 0.4;
  const auraOpacity = 0.15 + i * 0.25;
  const auraScale = 1 + i * 0.5;
  const vibrateAmp = 0.5 + i * 3; // 振幅：静息 0.5px，满强度 3.5px

  return {
    '--vibe-height': `${height}%`,
    '--core-opacity': String(coreOpacity),
    '--aura-opacity': String(auraOpacity),
    '--aura-scale': String(auraScale),
    '--vibe-amp': `${vibrateAmp}px`,
  };
});

// 字符蜕变状态
const displayText = ref(TRACKS[0]?.title ?? 'Hero');
const isGlitching = ref(false);

// 字符蜕变动画
const glitchChars = '!@#$%^&*()_+-=[]{}|;:,.<>?/~`01';
let glitchTimer: number | null = null;

function glitchMorph(targetText: string) {
  if (isGlitching.value) return;
  isGlitching.value = true;

  const duration = 400;
  const steps = 8;
  const stepDuration = duration / steps;
  let step = 0;

  function tick() {
    step++;
    if (step < steps) {
      let glitched = '';
      for (let i = 0; i < targetText.length; i++) {
        glitched += glitchChars[Math.floor(Math.random() * glitchChars.length)];
      }
      displayText.value = glitched;
      glitchTimer = window.setTimeout(tick, stepDuration);
    } else {
      displayText.value = targetText;
      isGlitching.value = false;
    }
  }

  tick();
}

// 监听轨道变化触发蜕变
watch(() => props.currentTrack, (newTrack) => {
  const newTitle = TRACKS[newTrack]?.title ?? 'Hero';
  if (newTitle !== displayText.value) {
    glitchMorph(newTitle);
  }
});

onUnmounted(() => {
  if (glitchTimer) { clearTimeout(glitchTimer); glitchTimer = null; }
  if (intensityTimer) { clearTimeout(intensityTimer); intensityTimer = undefined; }
});
</script>

<template>
  <div class="kinetic-string">
    <!-- 基准线 -->
    <div class="kinetic-string__baseline"></div>

    <!-- 琴弦振动光效（滚动时增强并向两端扩散） -->
    <div class="kinetic-string__vibration" :style="vibrationStyle">
      <div class="kinetic-string__vibration-core"></div>
      <div class="kinetic-string__vibration-aura"></div>
    </div>

    <!-- 中枢磁吸锚点（固定在屏幕正中央） -->
    <div class="kinetic-string__hub">
      <!-- 指示点 -->
      <div class="hub__dot"></div>

      <!-- 蜕变文字 -->
      <span
        class="hub__text"
        :class="{ 'hub__text--glitch': isGlitching }"
      >
        {{ displayText }}
      </span>

      <!-- 轨道序号 -->
      <span class="hub__index">{{ String(currentTrack + 1).padStart(2, '0') }}/05</span>
    </div>
  </div>
</template>

<style scoped>
.kinetic-string {
  position: fixed;
  top: 0;
  left: 8%;
  width: 1px;
  height: 100vh;
  z-index: 50;
  pointer-events: none;
}

/* 基准线 */
.kinetic-string__baseline {
  position: absolute;
  inset: 0;
  width: 1px;
  background: rgba(180, 140, 60, 0.1);
}

/* 琴弦振动光效（固定在中心，向两端递减） */
.kinetic-string__vibration {
  position: absolute;
  left: -20px;
  top: 0;
  width: 40px;
  height: 100%;
  pointer-events: none;
  overflow: hidden;
}

.kinetic-string__vibration-core {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 2px;
  height: var(--vibe-height, 60%);
  background: linear-gradient(
    180deg,
    transparent 0%,
    rgba(255, 200, 80, 0.1) 15%,
    rgba(255, 255, 255, var(--core-opacity, 0.6)) 45%,
    rgba(255, 255, 255, calc(var(--core-opacity, 0.6) + 0.3)) 50%,
    rgba(255, 255, 255, var(--core-opacity, 0.6)) 55%,
    rgba(255, 200, 80, 0.1) 85%,
    transparent 100%
  );
  border-radius: 2px;
  animation: string-vibrate 0.15s ease-in-out infinite alternate;
}

.kinetic-string__vibration-aura {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) scale(var(--aura-scale, 1));
  width: 40px;
  height: var(--vibe-height, 70%);
  background: radial-gradient(
    ellipse 20px 50% at center,
    rgba(255, 180, 50, var(--aura-opacity, 0.15)) 0%,
    rgba(255, 180, 50, calc(var(--aura-opacity, 0.15) * 0.33)) 40%,
    transparent 70%
  );
  filter: blur(8px);
  transition: height 0.15s ease-out, opacity 0.15s ease-out;
  animation: string-vibrate-aura 0.2s ease-in-out infinite alternate;
}

@keyframes string-vibrate {
  0% { transform: translate(-50%, -50%) translateX(-0.5px); }
  100% { transform: translate(-50%, -50%) translateX(0.5px); }
}

@keyframes string-vibrate-aura {
  0% { transform: translate(-50%, -50%) translateX(-1px) scaleY(0.98); }
  100% { transform: translate(-50%, -50%) translateX(1px) scaleY(1.02); }
}

/* ===== 中枢磁吸锚点 ===== */
.kinetic-string__hub {
  position: absolute;
  top: 50%;
  left: 12px;
  transform: translateY(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  transition: all 0.4s var(--ease-jelly);
  opacity: 1;
}

.hub__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: rgba(180, 140, 60, 0.3);
  transition: all 0.3s var(--ease-jelly);
  flex-shrink: 0;
}

.kinetic-string__hub--lit .hub__dot {
  background: rgba(255, 180, 50, 0.9);
  box-shadow: 0 0 12px rgba(255, 180, 50, 0.6);
  transform: scale(1.3);
}

/* 蜕变文字 */
.hub__text {
  font-family: 'JetBrains Mono', monospace;
  font-size: 18px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.3);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  white-space: nowrap;
  transition: all 0.3s var(--ease-jelly);
}

.hub__text--lit {
  color: #fff;
  transform: scale(1.2);
  text-shadow: 0 0 20px rgba(255, 180, 50, 0.5);
}

.hub__text--glitch {
  color: rgba(255, 180, 50, 0.8);
  font-style: italic;
}

/* 轨道序号 */
.hub__index {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: rgba(180, 140, 60, 0.4);
  white-space: nowrap;
  transition: color 0.3s ease;
}

.kinetic-string__hub--lit .hub__index {
  color: rgba(255, 180, 50, 0.6);
}

/* 移动端隐藏 */
@media (max-width: 768px) {
  .kinetic-string {
    display: none;
  }
}
</style>
