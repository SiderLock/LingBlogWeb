<script setup lang="ts">
import { ref, watch, nextTick } from 'vue';
import { gsap } from 'gsap';
import AppIcon from '../common/AppIcon.vue';
import FeatherLogo from '../common/FeatherLogo.vue';

interface Props {
  visible: boolean;
  title: string;
}

const props = defineProps<Props>();
const emit = defineEmits<{ (event: 'reveal'): void; (event: 'complete'): void }>();

const internalVisible = ref(props.visible);
const canSkip = ref(false);
const timeline = ref<gsap.core.Timeline | null>(null);

function playIntroTimeline() {
  console.log('[SplashScreen] Starting intro timeline...');
  const tl = gsap.timeline({ 
    defaults: { ease: 'power3.out' },
    onStart: () => console.log('[SplashScreen] Timeline started'),
    onComplete: () => console.log('[SplashScreen] Timeline onComplete callback fired!')
  });
  timeline.value = tl;

  // 现代化的动画效果 - 优化入场
  tl.from('.splash-logo-wrapper', { 
    opacity: 0, 
    scale: 0.3, 
    rotation: -180,
    duration: 1, 
    delay: 0.1,
    ease: 'back.out(2)',
  })
  .from('.splash-title', {
    opacity: 0,
    y: 50,
    scale: 0.9,
    duration: 0.8,
    ease: 'power4.out', 
  }, '-=0.5')
  .from('.splash-subtitle', {
    opacity: 0,
    y: 30,
    duration: 0.7,
    ease: 'power3.out',
  }, '-=0.4')
  .from('.splash-particles .particle', {
    opacity: 0,
    scale: 0,
    rotation: 360,
    stagger: 0.08,
    duration: 0.6,
    ease: 'back.out(1.7)',
  }, '-=0.6')
  .call(() => {
    // 立即允许跳过
    console.log('[SplashScreen] Animation started, can skip immediately');
    canSkip.value = true;
  }, [], 0) // 在最开始就允许跳过
  // 等待约7秒后自动退出
  .to({}, { duration: 7 })
  // 优化退出动画 - 添加更多层次
  .to('.splash-particles .particle', {
    scale: 0,
    opacity: 0,
    rotation: -180,
    stagger: 0.03,
    duration: 0.4,
    ease: 'back.in(1.5)',
  }, '-=0.2')
  .to('.splash-logo-wrapper', {
    scale: 0.8,
    opacity: 0,
    rotation: 180,
    duration: 0.6,
    ease: 'back.in(1.5)',
  }, '-=0.3')
  .to(['.splash-title', '.splash-subtitle'], {
    y: -30,
    opacity: 0,
    stagger: 0.1,
    duration: 0.5,
    ease: 'power3.in',
  }, '-=0.5')
  .call(() => emit('reveal'), [], '-=0.4')
  .call(() => {
    console.log('[SplashScreen] Reveal event emitted');
  })
  // 背景光晕扩散消失
  .to('.splash-glow', {
    scale: 2,
    opacity: 0,
    stagger: 0.1,
    duration: 0.8,
    ease: 'power2.in',
  }, '-=0.6')
  .to('.splash-overlay', {
    opacity: 0,
    scale: 1.05,
    filter: 'blur(20px)',
    duration: 0.7,
    ease: 'power2.inOut',
    onComplete: () => {
      console.log('[SplashScreen] Animation complete! Emitting complete event');
      internalVisible.value = false;
      emit('complete');
      console.log('[SplashScreen] Complete event emitted');
    },
  }, '-=0.5');
  
  console.log('[SplashScreen] Timeline created with duration:', tl.duration());
}

function handleSkip() {
  console.log('[SplashScreen] handleSkip called, timeline:', !!timeline.value);
  
  if (!timeline.value) {
    console.log('[SplashScreen] Skip blocked - timeline not ready');
    return;
  }
  
  console.log('[SplashScreen] Skipping to end immediately...');
  
  // 直接跳到最后并立即完成
  const tl = timeline.value;
  tl.progress(1); // 直接跳到100%完成
}

watch(
  () => props.visible,
  async (value) => {
    internalVisible.value = value;
    if (value) {
      canSkip.value = false;
      // 清理旧的时间线
      if (timeline.value) {
        console.log('[SplashScreen] Killing old timeline');
        timeline.value.kill();
        timeline.value = null;
      }
      // 等待 DOM 更新后再创建时间线
      await nextTick();
      console.log('[SplashScreen] DOM ready, creating timeline');
      playIntroTimeline();
    }
  },
  { immediate: true },
);
</script>

<template>
  <transition name="smooth-fade">
    <div v-if="internalVisible" class="splash-overlay" @click="handleSkip">
      <div class="splash-background">
        <div class="splash-glow splash-glow--1"></div>
        <div class="splash-glow splash-glow--2"></div>
        <div class="splash-glow splash-glow--3"></div>
      </div>
      
      <div class="splash-content">
        <div 
          class="splash-logo-wrapper" 
          :class="{ 'can-skip': canSkip }"
          @click.stop="handleSkip"
        >
          <div class="splash-logo">
            <FeatherLogo :size="120" :animated="true" />
          </div>
        </div>
        
        <h1 class="splash-title">{{ props.title }}</h1>
        <p class="splash-subtitle">Welcome to My Creative Space</p>
        
        <!-- 立即进入按钮 - 居中显示 -->
        <button class="splash-skip-btn" @click="handleSkip">
          <AppIcon name="arrow-right" :size="20" />
          <span>立即进入</span>
        </button>
        
        <div class="splash-particles">
          <span class="particle" v-for="i in 8" :key="i"></span>
        </div>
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
  will-change: transform, opacity, filter;
  animation: splash-bg-shift 20s ease-in-out infinite;
}

@keyframes splash-bg-shift {
  0%, 100% {
    background-position: 0% 50%, 0% 0%, 0% 0%, 0% 0%;
  }
  50% {
    background-position: 100% 50%, 100% 100%, 100% 100%, 0% 0%;
  }
}

.splash-background {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

.splash-glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0.35;
  animation: glow-pulse 4s ease-in-out infinite;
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

@keyframes glow-pulse {
  0%, 100% {
    transform: scale(1) translate(0, 0);
    opacity: 0.35;
  }
  50% {
    transform: scale(1.15) translate(5px, 5px);
    opacity: 0.45;
  }
}

.splash-content {
  position: relative;
  text-align: center;
  padding: 2rem;
  z-index: 1;
  will-change: transform, opacity;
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
  transform: scale(1.05);
}

.splash-logo-wrapper.can-skip:hover .splash-logo {
  box-shadow: 
    0 12px 40px rgba(245, 158, 66, 0.45),
    0 0 0 10px rgba(245, 158, 66, 0.15),
    0 0 0 18px rgba(245, 158, 66, 0.08);
}

.splash-logo {
  position: relative;
  width: 160px;
  height: 160px;
  display: grid;
  place-items: center;
  background: radial-gradient(ellipse at center, rgba(255, 255, 255, 0.15), transparent);
  border-radius: 50%;
  box-shadow: 
    0 10px 40px rgba(245, 158, 66, 0.35),
    0 0 0 10px rgba(245, 158, 66, 0.08),
    0 0 0 20px rgba(245, 158, 66, 0.04);
  animation: logo-float 4s ease-in-out infinite;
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
  animation: logo-glow-pulse 3s ease-in-out infinite;
}

@keyframes logo-float {
  0%, 100% {
    transform: translateY(0) scale(1);
    box-shadow: 
      0 10px 40px rgba(245, 158, 66, 0.35),
      0 0 0 10px rgba(245, 158, 66, 0.08);
  }
  50% {
    transform: translateY(-10px) scale(1.03);
    box-shadow: 
      0 20px 50px rgba(245, 158, 66, 0.45),
      0 0 0 15px rgba(245, 158, 66, 0.12);
  }
}

@keyframes logo-glow-pulse {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.6;
  }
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
  animation: logo-icon-pulse 2.5s ease-in-out infinite;
  position: relative;
  z-index: 1;
}

@keyframes logo-icon-pulse {
  0%, 100% {
    transform: scale(1) rotate(0deg);
    opacity: 1;
  }
  50% {
    transform: scale(1.12) rotate(5deg);
    opacity: 0.9;
  }
}

.splash-title {
  margin: 2rem 0 1rem 0;
  font-size: clamp(2.5rem, 6vw, 4.5rem);
  font-weight: 800;
  letter-spacing: -0.02em;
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
  animation: title-gradient 8s ease-in-out infinite;
  will-change: transform, opacity, background-position;
  text-shadow: 0 0 40px rgba(245, 158, 66, 0.35);
  position: relative;
}

.splash-title::before {
  content: attr(data-text);
  position: absolute;
  inset: 0;
  background: linear-gradient(
    135deg, 
    rgba(245, 158, 66, 0.25) 0%, 
    rgba(255, 138, 128, 0.25) 50%,
    rgba(206, 147, 216, 0.25) 100%
  );
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  filter: blur(20px);
  opacity: 0.6;
  z-index: -1;
  animation: glow-shift 6s ease-in-out infinite alternate;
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
  will-change: transform, opacity;
  position: relative;
  padding: 0.5rem 0;
  opacity: 0.8;
  animation: subtitle-shimmer 6s ease-in-out infinite; /* 从3s改为6s */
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
  animation: line-expand 4s ease-in-out infinite; /* 从2s改为4s */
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

@keyframes subtitle-shimmer {
  0%, 100% {
    opacity: 0.75;
    transform: translateY(0);
  }
  50% {
    opacity: 0.95;
    transform: translateY(-2px);
  }
}

@keyframes line-expand {
  0%, 100% {
    width: 50px;
    opacity: 0.3;
  }
  50% {
    width: 120px;
    opacity: 0.8;
  }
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

.splash-particles {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.particle {
  position: absolute;
  width: 6px;
  height: 6px;
  background: linear-gradient(135deg, rgba(52, 152, 219, 0.6), rgba(155, 89, 182, 0.6));
  border-radius: 50%;
  opacity: 0.5;
  animation: particle-float 3s ease-in-out infinite;
  will-change: transform, opacity;
  box-shadow: 0 0 10px rgba(52, 152, 219, 0.3);
}

.particle:nth-child(1) {
  top: 20%;
  left: 15%;
  animation-delay: 0s;
}

.particle:nth-child(2) {
  top: 30%;
  right: 20%;
  animation-delay: 0.5s;
  width: 7px;
  height: 7px;
}

.particle:nth-child(3) {
  bottom: 25%;
  left: 25%;
  animation-delay: 1s;
}

.particle:nth-child(4) {
  bottom: 35%;
  right: 15%;
  animation-delay: 1.5s;
  width: 7px;
  height: 7px;
}

.particle:nth-child(5) {
  top: 50%;
  left: 10%;
  width: 5px;
  height: 5px;
  animation-delay: 0.3s;
}

.particle:nth-child(6) {
  top: 60%;
  right: 10%;
  width: 5px;
  height: 5px;
  animation-delay: 0.8s;
}

.particle:nth-child(7) {
  bottom: 15%;
  left: 40%;
  width: 4px;
  height: 4px;
  animation-delay: 1.2s;
}

.particle:nth-child(8) {
  top: 40%;
  right: 40%;
  width: 4px;
  height: 4px;
  animation-delay: 1.8s;
}

@keyframes particle-float {
  0%, 100% {
    transform: translateY(0) scale(1);
    opacity: 0.4;
  }
  50% {
    transform: translateY(-15px) scale(1.1);
    opacity: 0.7;
  }
}

.smooth-fade-enter-active,
.smooth-fade-leave-active {
  transition: opacity 0.8s cubic-bezier(0.4, 0, 0.2, 1), 
              transform 0.8s cubic-bezier(0.4, 0, 0.2, 1);
}

.smooth-fade-enter-from {
  opacity: 0;
  transform: scale(1.05);
}

.smooth-fade-leave-to {
  opacity: 0;
  transform: scale(0.95);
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
    0 6px 25px rgba(52, 152, 219, 0.35),
    0 0 0 0 rgba(52, 152, 219, 0.5),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
  
  transition: all 0.35s cubic-bezier(0.4, 0, 0.2, 1);
  animation: skip-btn-pulse 2.5s ease-in-out infinite;
  will-change: transform;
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
  transform: translateY(-4px) scale(1.05);
  background-position: 100% 50%;
  border-color: rgba(255, 255, 255, 0.5);
  box-shadow: 
    0 10px 40px rgba(52, 152, 219, 0.5),
    0 0 0 10px rgba(52, 152, 219, 0.1),
    inset 0 1px 0 rgba(255, 255, 255, 0.3);
  letter-spacing: 0.08em;
}

.splash-skip-btn:active {
  transform: translateY(-2px) scale(1.02);
  box-shadow: 
    0 4px 20px rgba(52, 152, 219, 0.4),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
}

.splash-skip-btn i {
  font-size: 1.1rem;
  animation: skip-icon-slide 1.5s ease-in-out infinite;
  transition: transform 0.3s;
}

.splash-skip-btn:hover i {
  transform: translateX(3px) scale(1.1);
}

@keyframes skip-btn-pulse {
  0%, 100% {
    box-shadow: 
      0 6px 25px rgba(52, 152, 219, 0.35),
      0 0 0 0 rgba(52, 152, 219, 0.5),
      inset 0 1px 0 rgba(255, 255, 255, 0.2);
  }
  50% {
    box-shadow: 
      0 8px 30px rgba(52, 152, 219, 0.45),
      0 0 0 12px rgba(52, 152, 219, 0),
      inset 0 1px 0 rgba(255, 255, 255, 0.2);
  }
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
</style>
