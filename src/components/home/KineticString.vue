<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { TRACKS } from '../../data/tracks';

interface Props {
  scrollTop: number;
  scrollHeight: number;
  currentTrack: number;
}
const props = defineProps<Props>();

// 流光位置
const glowY = computed(() => {
  if (!props.scrollHeight || props.scrollHeight <= 0) return 0;
  const progress = props.scrollTop / props.scrollHeight;
  const maxTop = 100 - (120 / window.innerHeight * 100);
  return Math.max(0, Math.min(progress * 100, maxTop));
});

const glowStyle = computed(() => ({ top: `${glowY.value}%` }));

// 流光是否经过中枢（50% 位置 ± 5% 容差）
const isGlowNearCenter = computed(() => {
  return Math.abs(glowY.value - 50) < 5;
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

  const duration = 400; // 总时长 ms
  const steps = 8; // 乱码步数
  const stepDuration = duration / steps;
  let step = 0;

  function tick() {
    step++;
    if (step < steps) {
      // 乱码阶段：随机 ASCII 字符
      let glitched = '';
      for (let i = 0; i < targetText.length; i++) {
        glitched += glitchChars[Math.floor(Math.random() * glitchChars.length)];
      }
      displayText.value = glitched;
      glitchTimer = window.setTimeout(tick, stepDuration);
    } else {
      // 锁定：显示目标文字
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

// 清理定时器
onUnmounted(() => {
  if (glitchTimer) {
    clearTimeout(glitchTimer);
    glitchTimer = null;
  }
});
</script>

<template>
  <div class="kinetic-string">
    <!-- 基准线 -->
    <div class="kinetic-string__baseline"></div>

    <!-- 流光 -->
    <div class="kinetic-string__glow" :style="glowStyle">
      <div class="kinetic-string__glow-core"></div>
      <div class="kinetic-string__glow-aura"></div>
    </div>

    <!-- 琴弦振动光效（固定在中心，向两端递减） -->
    <div class="kinetic-string__vibration">
      <div class="kinetic-string__vibration-core"></div>
      <div class="kinetic-string__vibration-aura"></div>
    </div>

    <!-- 中枢磁吸锚点（固定在屏幕正中央） -->
    <div
      class="kinetic-string__hub"
      :class="{ 'kinetic-string__hub--lit': isGlowNearCenter }"
    >
      <!-- 指示点 -->
      <div class="hub__dot"></div>

      <!-- 蜕变文字 -->
      <span
        class="hub__text"
        :class="{
          'hub__text--lit': isGlowNearCenter,
          'hub__text--glitch': isGlitching,
        }"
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

/* 流光 */
.kinetic-string__glow {
  position: absolute;
  left: -0.5px;
  width: 2px;
  height: 120px;
  transform: translateY(-60px);
  will-change: top;
}

.kinetic-string__glow-core {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent, #fff 50%, transparent);
  border-radius: 2px;
}

.kinetic-string__glow-aura {
  position: absolute;
  inset: -4px -8px;
  background: radial-gradient(ellipse 16px 60px at center, rgba(255, 200, 80, 0.4), transparent 70%);
  filter: blur(4px);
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
  height: 60%;
  background: linear-gradient(
    180deg,
    transparent 0%,
    rgba(255, 200, 80, 0.1) 15%,
    rgba(255, 255, 255, 0.6) 45%,
    rgba(255, 255, 255, 0.9) 50%,
    rgba(255, 255, 255, 0.6) 55%,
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
  transform: translate(-50%, -50%);
  width: 40px;
  height: 70%;
  background: radial-gradient(
    ellipse 20px 50% at center,
    rgba(255, 180, 50, 0.15) 0%,
    rgba(255, 180, 50, 0.05) 40%,
    transparent 70%
  );
  filter: blur(8px);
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
  opacity: 0.3;
}

/* 流光经过时点亮 */
.kinetic-string__hub--lit {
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
