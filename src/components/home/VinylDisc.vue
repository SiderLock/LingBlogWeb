<script setup lang="ts">
import { computed } from 'vue';
import { TRACKS } from '../../data/tracks';

interface Props {
  rotation: number;
  currentTrack: number;
}

const props = defineProps<Props>();

const currentKaomoji = computed(() => TRACKS[props.currentTrack]?.kaomoji ?? '(｡･ω･｡)');
</script>

<template>
  <div class="vinyl-anchor-zone">
    <!-- 黑胶唱片本体：左偏 50% 定位，使其刚好露出一半 -->
    <div
      class="vinyl-disc"
      :style="{ transform: `translate(-50%, -50%) rotate(${rotation}deg)` }"
    >
      <!-- 唱片黑胶纹理层 -->
      <div class="vinyl-grooves"></div>

      <!-- 唱片红色轴心标签 -->
      <div class="vinyl-label">
        <div class="vinyl-hole"></div>

        <!-- 保持绝对正向的颜文字 -->
        <div
          class="vinyl-kaomoji"
          :style="{ transform: `rotate(-${rotation}deg)` }"
        >
          {{ currentKaomoji }}
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 左侧固定锚点区 */
.vinyl-anchor-zone {
  position: fixed;
  top: 0;
  left: 0;
  width: 40vw;
  height: 100vh;
  overflow: hidden;
  pointer-events: none;
  z-index: 1;
}

/* 黑胶大盘：通天彻地 */
.vinyl-disc {
  position: absolute;
  top: 50%;
  left: 0;
  width: 150vh;
  height: 150vh;
  background: #111;
  border-radius: 50%;
  box-shadow:
    0 0 60px rgba(0, 0, 0, 0.8),
    inset 0 0 30px rgba(255, 255, 255, 0.05);
  display: flex;
  align-items: center;
  justify-content: center;
  will-change: transform;
}

.vinyl-grooves {
  position: absolute;
  width: 98%;
  height: 98%;
  border-radius: 50%;
  background: repeating-radial-gradient(
    #111 0%,
    #111 1.5%,
    #181818 2%,
    #111 2.5%
  );
  box-shadow: inset 0 0 40px rgba(0, 0, 0, 0.9);
}

.vinyl-label {
  position: relative;
  width: 32%;
  height: 32%;
  background: linear-gradient(135deg, var(--color-primary, #f59e42), var(--color-secondary, #ff8a80));
  border-radius: 50%;
  box-shadow: inset 0 0 20px rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
}

.vinyl-hole {
  position: absolute;
  width: 4%;
  height: 4%;
  background: var(--color-bg-primary, #0a0a0a);
  border-radius: 50%;
  box-shadow: inset 0 0 8px rgba(0, 0, 0, 1);
}

.vinyl-kaomoji {
  font-size: 2.5rem;
  font-weight: 800;
  color: #fff;
  white-space: nowrap;
  margin-left: 18%;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.5);
  will-change: transform;
}

/* 深色模式：唱片更亮 */
:global([data-theme="dark"]) .vinyl-disc {
  background: #0a0a0a;
  box-shadow:
    0 0 80px rgba(0, 0, 0, 0.9),
    inset 0 0 40px rgba(255, 255, 255, 0.03);
}

:global([data-theme="dark"]) .vinyl-grooves {
  background: repeating-radial-gradient(
    #0a0a0a 0%,
    #0a0a0a 1.5%,
    #141414 2%,
    #0a0a0a 2.5%
  );
}

/* 移动端：唱片移到底部 */
@media (max-width: 768px) {
  .vinyl-anchor-zone {
    width: 100vw;
    height: 40vh;
    top: auto;
    bottom: 0;
  }

  .vinyl-disc {
    width: 120vw;
    height: 120vw;
    top: auto;
    bottom: -40%;
    left: 50%;
  }

  .vinyl-kaomoji {
    font-size: 1.5rem;
  }
}
</style>
