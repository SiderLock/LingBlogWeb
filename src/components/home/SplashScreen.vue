<script setup lang="ts">
import { onUnmounted, ref, watch, nextTick } from 'vue';
import ArrowRight from 'lucide-vue-next/dist/esm/icons/arrow-right.js';
import FeatherLogo from '../common/FeatherLogo.vue';

interface Props {
  visible: boolean;
  title: string;
}

const props = defineProps<Props>();
const emit = defineEmits<{ (event: 'reveal'): void; (event: 'complete'): void }>();

const internalVisible = ref(props.visible);
const isLeaving = ref(false);
const canSkip = ref(false);
let phaseTimer: number | undefined;
let exitTimer: number | undefined;

function playIntroTimeline() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  canSkip.value = true;

  if (reducedMotion) {
    phaseTimer = window.setTimeout(() => {
      emit('reveal');
      exitTimer = window.setTimeout(() => {
        internalVisible.value = false;
        emit('complete');
      }, 180);
    }, 150);
    return;
  }

  // 入场动画（CSS animation 控制，延迟后触发 reveal + 退出）
  phaseTimer = window.setTimeout(() => {
    emit('reveal');
    // 开始退出动画
    isLeaving.value = true;
    exitTimer = window.setTimeout(() => {
      internalVisible.value = false;
      isLeaving.value = false;
      emit('complete');
    }, 500);
  }, 800);
}

function handleSkip() {
  if (phaseTimer) { window.clearTimeout(phaseTimer); phaseTimer = undefined; }
  if (exitTimer) { window.clearTimeout(exitTimer); exitTimer = undefined; }
  isLeaving.value = true;
  setTimeout(() => {
    internalVisible.value = false;
    isLeaving.value = false;
    emit('complete');
  }, 200);
}

watch(
  () => props.visible,
  async (value) => {
    internalVisible.value = value;
    isLeaving.value = false;
    if (value) {
      canSkip.value = false;
      if (phaseTimer) { window.clearTimeout(phaseTimer); phaseTimer = undefined; }
      if (exitTimer) { window.clearTimeout(exitTimer); exitTimer = undefined; }
      await nextTick();
      playIntroTimeline();
    }
  },
  { immediate: true },
);

onUnmounted(() => {
  if (phaseTimer) { window.clearTimeout(phaseTimer); phaseTimer = undefined; }
  if (exitTimer) { window.clearTimeout(exitTimer); exitTimer = undefined; }
});
</script>

<template>
  <transition name="smooth-fade">
    <div v-if="internalVisible" class="splash-overlay" :class="{ 'splash-leave': isLeaving }" @click="handleSkip">
      <div class="splash-background">
        <div class="splash-glow splash-glow--1"></div>
        <div class="splash-glow splash-glow--2"></div>
        <div class="splash-glow splash-glow--3"></div>
      </div>
      
      <div class="splash-content">
        <div class="splash-logo-wrapper" :class="{ 'can-skip': canSkip }" @click.stop="handleSkip">
          <div class="splash-logo">
            <FeatherLogo :size="104" :animated="false" />
          </div>
        </div>
        
        <h1 class="splash-title">{{ props.title }}</h1>
        <p class="splash-subtitle">Welcome to My Creative Space</p>
        
        <!-- 立即进入按钮 - 居中显示 -->
        <button class="splash-skip-btn" aria-label="立即进入主页" @click="handleSkip">
          <ArrowRight :size="20" />
          <span>立即进入</span>
        </button>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.splash-overlay {
  position: fixed;
  inset: 0;
  z-index: 999;
  display: grid;
  place-items: center;
  /* 日照金山渐变背景 */
  background: 
    radial-gradient(ellipse 100% 60% at 50% -10%, rgba(245, 158, 66, 0.25), transparent),
    radial-gradient(ellipse 80% 50% at 100% 50%, rgba(255, 138, 128, 0.2), transparent),
    radial-gradient(ellipse 80% 50% at 0% 50%, rgba(206, 147, 216, 0.18), transparent),
    linear-gradient(180deg, #fffcf8 0%, #fff4e6 50%, #ffe4cc 100%);
  overflow: hidden;
  will-change: opacity;
}

.splash-background {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

.splash-glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(72px);
  opacity: 0.18;
  will-change: transform, opacity;
}

.splash-glow--1 {
  top: 10%;
  left: 20%;
  width: 400px;
  height: 400px;
  background: radial-gradient(circle, rgba(245, 158, 66, 0.45), transparent);
  animation-delay: 0s;
}

.splash-glow--2 {
  top: 40%;
  right: 15%;
  width: 350px;
  height: 350px;
  background: radial-gradient(circle, rgba(255, 138, 128, 0.4), transparent);
  animation-delay: 1.5s;
}

.splash-glow--3 {
  bottom: 15%;
  left: 40%;
  width: 380px;
  height: 380px;
  background: radial-gradient(circle, rgba(206, 147, 216, 0.35), transparent);
  animation-delay: 3s;
}

.splash-content {
  position: relative;
  text-align: center;
  padding: 2rem;
  z-index: 1;
  will-change: opacity;
}

.splash-logo-wrapper {
  display: inline-block;
  margin-bottom: 2rem;
  will-change: transform, opacity;
  transition: transform 0.3s ease;
}

.splash-logo-wrapper.can-skip {
  cursor: pointer;
}

.splash-logo-wrapper.can-skip:hover {
  transform: translateY(-1px);
}

.splash-logo-wrapper.can-skip:hover .splash-logo {
  box-shadow:
    0 12px 36px rgba(245, 158, 66, 0.28),
    0 0 0 10px rgba(245, 158, 66, 0.08);
}

.splash-logo {
  position: relative;
  width: 128px;
  height: 128px;
  display: grid;
  place-items: center;
  background: radial-gradient(ellipse at center, rgba(255, 255, 255, 0.15), transparent);
  border-radius: 50%;
  box-shadow: 
    0 10px 32px rgba(245, 158, 66, 0.24),
    0 0 0 10px rgba(245, 158, 66, 0.06);
  position: relative;
  overflow: visible;
}

.splash-logo::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(
    circle at 30% 30%,
    rgba(255, 255, 255, 0.2),
    transparent 60%
  );
  border-radius: 50%;
}

@keyframes logo-bg-shift {
  0%, 100% {
    background-position: 0% 50%;
  }
  50% {
    background-position: 100% 50%;
  }
}

@keyframes logo-shine-sweep {
  0% {
    transform: translateX(-100%) rotate(45deg);
  }
  50%, 100% {
    transform: translateX(200%) rotate(45deg);
  }
}

.splash-logo i {
  font-size: 3rem;
  color: white;
  filter: drop-shadow(0 2px 8px rgba(0, 0, 0, 0.3));
  position: relative;
  z-index: 1;
}

.splash-title {
  margin: 2rem 0 1rem 0;
  font-size: clamp(2rem, 5vw, 3.6rem);
  font-weight: 800;
  letter-spacing: 0;
  line-height: 1.15;
  background: linear-gradient(
    135deg, 
    #4a4036 0%, 
    #f59e42 25%, 
    #ff8a80 50%, 
    #ce93d8 75%,
    #f59e42 100%
  );
  background-size: 300% auto;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  animation: none;
  will-change: opacity;
  text-shadow: 0 0 28px rgba(245, 158, 66, 0.22);
  position: relative;
}

.splash-title::before {
  display: none;
}

@keyframes title-gradient {
  0%, 100% {
    background-position: 0% 50%;
  }
  50% {
    background-position: 100% 50%;
  }
}

@keyframes glow-shift {
  0% {
    opacity: 0.4;
    transform: scale(1.05);
  }
  100% {
    opacity: 0.7;
    transform: scale(1.1);
  }
}

.splash-subtitle {
  margin: 0 0 2.5rem 0;
  font-size: clamp(0.95rem, 2vw, 1.2rem);
  color: #5a6c7d;
  letter-spacing: 0.12em;
  font-weight: 500;
  text-transform: capitalize;
  will-change: opacity;
  position: relative;
  padding: 0.5rem 0;
  opacity: 0.8;
  line-height: 1.6;
}

.splash-subtitle::before,
.splash-subtitle::after {
  content: '';
  position: absolute;
  height: 1px;
  background: linear-gradient(
    90deg, 
    transparent, 
    rgba(52, 152, 219, 0.4) 50%, 
    transparent
  );
  left: 50%;
  transform: translateX(-50%);
}

.splash-subtitle::before {
  top: 0;
  width: 50px;
}

.splash-subtitle::after {
  bottom: 0;
  width: 70px;
  animation-delay: 0.3s;
}

.splash-hint {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  margin-top: 2rem;
  padding: 0.7rem 1.8rem;
  background: linear-gradient(135deg, rgba(245, 158, 66, 0.1), rgba(206, 147, 216, 0.08));
  border: 1px solid rgba(245, 158, 66, 0.25);
  border-radius: 50px;
  color: #f59e42;
  font-size: 0.95rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.3s ease;
  animation: hint-pulse 2s ease-in-out infinite;
  will-change: transform, opacity;
}

.splash-hint:hover {
  background: linear-gradient(135deg, rgba(245, 158, 66, 0.15), rgba(206, 147, 216, 0.12));
  border-color: rgba(52, 152, 219, 0.35);
  transform: translateY(-2px);
  box-shadow: 0 4px 15px rgba(52, 152, 219, 0.2);
}

.splash-hint i {
  font-size: 1.1rem;
  animation: pointer-bounce 1.5s ease-in-out infinite;
}

@keyframes hint-pulse {
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(52, 152, 219, 0.3);
  }
  50% {
    box-shadow: 0 0 0 8px rgba(52, 152, 219, 0);
  }
}

@keyframes pointer-bounce {
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-3px);
  }
}

.smooth-fade-enter-active,
.smooth-fade-leave-active {
  transition: opacity 0.24s ease;
}

.smooth-fade-enter-from {
  opacity: 0;
}

.smooth-fade-leave-to {
  opacity: 0;
}

/* 立即进入按钮 - 居中显示 */
.splash-skip-btn {
  position: relative;
  margin-top: 2rem;
  z-index: 10;
  
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.9rem 2.5rem;
  
  background: linear-gradient(135deg, #f59e42 0%, #e67e22 50%, #ff8a80 100%);
  background-size: 200% auto;
  border: 2px solid rgba(255, 255, 255, 0.35);
  border-radius: 50px;
  
  color: white;
  font-size: 1rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  
  cursor: pointer;
  outline: none;
  
  box-shadow:
    0 6px 20px rgba(245, 158, 66, 0.24),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
  
  transition: transform 180ms ease, box-shadow 180ms ease, background-position 180ms ease;
  will-change: auto;
  overflow: hidden;
}

.splash-skip-btn::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    120deg,
    transparent,
    rgba(255, 255, 255, 0.25),
    transparent
  );
  transform: translateX(-100%);
  transition: transform 0.5s;
}

.splash-skip-btn:hover::before {
  transform: translateX(100%);
}

.splash-skip-btn:hover {
  transform: translateY(-2px);
  background-position: 100% 50%;
  border-color: rgba(255, 255, 255, 0.5);
  box-shadow: 
    0 10px 28px rgba(245, 158, 66, 0.30),
    inset 0 1px 0 rgba(255, 255, 255, 0.3);
  letter-spacing: 0.08em;
}

.splash-skip-btn:active {
  transform: translateY(-2px) scale(1.02);
  box-shadow: 
    0 4px 20px rgba(245, 158, 66, 0.34),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
}

.splash-skip-btn i {
  font-size: 1.1rem;
  transition: transform 0.3s;
}

.splash-skip-btn:hover i {
  transform: translateX(3px) scale(1.1);
}

@keyframes skip-icon-slide {
  0%, 100% {
    transform: translateX(0);
  }
  50% {
    transform: translateX(4px);
  }
}

@media (max-width: 768px) {
  /* 移动端简化动画 */
  .splash-overlay {
    animation: none !important;
  }
  
  .splash-logo {
    width: 70px;
    height: 70px;
  }
  
  .splash-logo i {
    font-size: 1.8rem;
  }
  
  .splash-title {
    font-size: 1.5rem !important;
    margin-top: 1.5rem;
    /* 移动端禁用闪烁动画，使用静态渐变色 */
    animation: none !important;
    background: linear-gradient(
      135deg, 
      #f59e42 0%, 
      #ff8a80 50%,
      #ce93d8 100%
    ) !important;
    background-size: 100% auto !important;
    -webkit-background-clip: text !important;
    -webkit-text-fill-color: transparent !important;
    background-clip: text !important;
    text-shadow: none !important;
  }
  
  /* 移动端禁用标题发光效果 */
  .splash-title::before {
    display: none !important;
  }
  
  .splash-subtitle {
    font-size: 0.95rem;
    margin-top: 0.75rem;
    padding: 0 1rem;
    /* 移动端禁用副标题闪烁 */
    animation: none !important;
  }
  
  .splash-subtitle::before,
  .splash-subtitle::after {
    /* 移动端禁用副标题装饰线动画 */
    animation: none !important;
  }
  
  .splash-skip-btn {
    margin-top: 2rem;
    padding: 0.7rem 1.8rem;
    font-size: 0.9rem;
    gap: 0.5rem;
  }
  
  .splash-skip-btn i {
    font-size: 0.95rem;
  }
  
  /* 移动端减少粒子数量和复杂度 */
  .particle {
    opacity: 0.25;
    width: 4px;
    height: 4px;
    animation-duration: 4s !important;
  }
  
  .particle:nth-child(2),
  .particle:nth-child(4) {
    width: 4px;
    height: 4px;
  }
  
  .particle:nth-child(5),
  .particle:nth-child(6) {
    width: 3px;
    height: 3px;
  }
  
  /* 隐藏额外粒子，减少性能开销 */
  .particle:nth-child(7),
  .particle:nth-child(8) {
    display: none;
  }
  
  .splash-glow {
    opacity: 0.15;
    filter: blur(40px);
  }
  
  /* 移动端禁用hover效果 */
  .splash-skip-btn:hover {
    transform: none;
    letter-spacing: 0.05em;
  }
  
  .splash-skip-btn:hover::before {
    transform: none;
  }
}

/* ===== 入场/退出动画（替代 gsap timeline）===== */

.splash-logo-wrapper,
.splash-title,
.splash-subtitle,
.splash-skip-btn {
  animation: splash-in 0.4s cubic-bezier(0.25, 0.1, 0.25, 1) both;
}

.splash-logo-wrapper { animation-delay: 0s; }
.splash-title { animation-delay: 0.04s; }
.splash-subtitle { animation-delay: 0.08s; }
.splash-skip-btn { animation-delay: 0.12s; }

@keyframes splash-in {
  from {
    opacity: 0;
    transform: translateY(14px) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

/* 退出动画通过 .splash-leave 类触发 */
.splash-overlay.splash-leave .splash-logo-wrapper,
.splash-overlay.splash-leave .splash-title,
.splash-overlay.splash-leave .splash-subtitle,
.splash-overlay.splash-leave .splash-skip-btn {
  animation: splash-out 0.25s cubic-bezier(0.4, 0, 1, 1) both;
}

.splash-overlay.splash-leave .splash-logo-wrapper { animation-delay: 0s; }
.splash-overlay.splash-leave .splash-title { animation-delay: 0.02s; }
.splash-overlay.splash-leave .splash-subtitle { animation-delay: 0.04s; }
.splash-overlay.splash-leave .splash-skip-btn { animation-delay: 0.06s; }

@keyframes splash-out {
  from {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  to {
    opacity: 0;
    transform: translateY(-10px) scale(1.05);
  }
}

.splash-overlay.splash-leave .splash-glow {
  animation: splash-glow-out 0.3s ease-in both;
}

@keyframes splash-glow-out {
  to {
    opacity: 0;
    transform: scale(1.22);
  }
}

.splash-overlay.splash-leave {
  animation: splash-overlay-out 0.25s ease-in-out 0.15s both;
}

@keyframes splash-overlay-out {
  to { opacity: 0; }
}

/* reduced-motion */
@media (prefers-reduced-motion: reduce) {
  .splash-logo-wrapper,
  .splash-title,
  .splash-subtitle,
  .splash-skip-btn {
    animation: none;
    opacity: 1;
    transform: none;
  }
}
</style>
