<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import Button from 'primevue/button';
import { gsap } from 'gsap';
import { TextPlugin } from 'gsap/TextPlugin';
import AppIcon from '../common/AppIcon.vue';

// 注册 GSAP 插件
gsap.registerPlugin(TextPlugin);

interface Props {
  title: string;
  subtitle: string;
  buttonLabel: string;
  signature?: string;
  signatures?: string[]; // 多条签名
}

const props = defineProps<Props>();
const emit = defineEmits<{ (event: 'explore'): void }>();

const heroRef = ref<HTMLElement | null>(null);
const floatingElements = ref<HTMLElement | null>(null);
const currentSignatureIndex = ref(0);
const signatureRef = ref<HTMLElement | null>(null);

// 使用多条签名或回退到单条签名
const signatureList = computed(() => {
  if (props.signatures && props.signatures.length > 0) {
    return props.signatures;
  }
  return props.signature ? [props.signature] : [];
});

const currentSignature = computed(() => {
  return signatureList.value[currentSignatureIndex.value % signatureList.value.length];
});

let signatureTicker: number | undefined;
let signatureStartTimer: number | undefined;
let animatedTitle = '';
const cleanupListeners: Array<() => void> = [];

function setupTitleAnimation() {
  if (!heroRef.value) return;

  const welcomeText = heroRef.value.querySelector('.hero__welcome-text') as HTMLElement | null;
  if (!welcomeText) return;

  const text = props.title || welcomeText.textContent || '';
  if (!text.trim()) return;
  if (animatedTitle === text) return;

  animatedTitle = text;
  gsap.killTweensOf(welcomeText);
  gsap.killTweensOf(welcomeText.children);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  if (reducedMotion || isMobile) {
    welcomeText.textContent = text;
    return;
  }

  welcomeText.innerHTML = Array.from(text)
    .map((char, i) => `<span class="char" style="--char-index: ${i}">${char}</span>`)
    .join('');

  const chars = welcomeText.querySelectorAll('.char');
  if (!chars.length) return;

  gsap.from(chars, {
    opacity: 0,
    y: 50,
    rotateX: -90,
    scale: 0.5,
    duration: 0.8,
    stagger: 0.05,
    ease: 'back.out(1.7)',
    delay: 0.2,
    onComplete: () => {
      gsap.set(chars, { clearProps: 'opacity,transform' });
    },
  });

  chars.forEach((char, i) => {
    gsap.to(char, {
      y: '+=8',
      duration: 2 + i * 0.1,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
      delay: 1.5 + i * 0.05,
    });
  });
}

function startSignatureRotation() {
  if (signatureList.value.length <= 1) return;
  
  stopSignatureRotation();
  signatureTicker = window.setInterval(() => {
    if (!signatureRef.value) return;
    
    const textElement = signatureRef.value.querySelector('.hero__signature-text') as HTMLElement;
    if (!textElement) return;
    
    // 淡出当前签名
    gsap.to(textElement, {
      opacity: 0,
      y: -10,
      duration: 0.5,
      ease: 'power2.in',
      onComplete: () => {
        // 切换到下一条签名
        currentSignatureIndex.value = (currentSignatureIndex.value + 1) % signatureList.value.length;
        const newText = currentSignature.value || '';
        textElement.textContent = '';
        
        // 移除 typing-complete 类,显示光标
        textElement.classList.remove('typing-complete');
        
        // 淡入新签名
        gsap.to(textElement, {
          opacity: 1,
          y: 0,
          duration: 0.3,
          ease: 'power2.out',
          onComplete: () => {
            // 使用打字机效果显示新签名
            gsap.to(textElement, {
              duration: newText.length * 0.05,
              text: newText,
              ease: 'none',
              onComplete: () => {
                // 打字完成后隐藏光标
                textElement.classList.add('typing-complete');
              },
            });
          },
        });
      },
    });
  }, 8000); // 每8秒切换一次,给打字机效果更多时间
}

function stopSignatureRotation() {
  if (signatureTicker) {
    window.clearInterval(signatureTicker);
    signatureTicker = undefined;
  }
  if (signatureStartTimer) {
    window.clearTimeout(signatureStartTimer);
    signatureStartTimer = undefined;
  }
}

onMounted(() => {
  if (!heroRef.value) {
    return;
  }

  setupTitleAnimation();

  // 副标题淡入动画
  const subtitle = heroRef.value.querySelector('.hero__subtitle') as HTMLElement;
  if (subtitle) {
    gsap.from(subtitle, {
      opacity: 0,
      y: 20,
      duration: 0.8,
      ease: 'power3.out',
      delay: 1.2,
    });
  }

  // 签名区域淡入后打字机效果
  const signatureElement = heroRef.value.querySelector('.hero__signature') as HTMLElement;
  const signatureTextElement = heroRef.value.querySelector('.hero__signature-text') as HTMLElement;
  
  if (signatureElement && signatureTextElement) {
    const originalText = signatureTextElement.textContent || '';
    
    // 先让签名区域可见但透明
    gsap.set(signatureElement, { opacity: 0, y: 20 });
    
    // 清空文字准备打字机效果
    signatureTextElement.textContent = '';
    
    // 签名区域淡入
    gsap.to(signatureElement, {
      opacity: 1,
      y: 0,
      rotateX: 0,
      duration: 0.8,
      ease: 'power3.out',
      delay: 1.8,
      onComplete: () => {
        // 签名区域显示后开始打字机效果
        gsap.to(signatureTextElement, {
          duration: originalText.length * 0.05,
          text: originalText,
          ease: 'none',
          onComplete: () => {
            // 打字机动画完成后隐藏光标
            signatureTextElement.classList.add('typing-complete');
            
            // 延迟3秒再启动签名轮播
            signatureStartTimer = window.setTimeout(() => {
              startSignatureRotation();
            }, 3000);
          },
        });
      },
    });
  }

  // CTA 按钮动画
  const ctaButton = heroRef.value.querySelector('.hero__cta');
  if (ctaButton) {
    gsap.from(ctaButton, {
      opacity: 0,
      scale: 0.8,
      y: 30,
      duration: 0.7,
      ease: 'elastic.out(1, 0.5)',
      delay: 1.2,
    });
  }

  // 标题文字悬浮效果（桌面端启用完整效果）
  const isDesktop = window.innerWidth > 768;

  // 鼠标跟随效果（仅桌面端）
  if (isDesktop) {
    const welcomeElement = heroRef.value.querySelector('.hero__welcome') as HTMLElement;
  if (welcomeElement) {
    const handleWelcomeMove = (e: Event) => {
      const mouseEvent = e as MouseEvent;
      const rect = welcomeElement.getBoundingClientRect();
      const x = mouseEvent.clientX - rect.left - rect.width / 2;
      const y = mouseEvent.clientY - rect.top - rect.height / 2;
      
      gsap.to(welcomeElement, {
        rotateY: x / 50,
        rotateX: -y / 50,
        duration: 0.3,
        ease: 'power2.out',
      });
    };
    
    const handleWelcomeLeave = () => {
      gsap.to(welcomeElement, {
        rotateY: 0,
        rotateX: 0,
        duration: 0.5,
        ease: 'power2.out',
      });
    };

    welcomeElement.addEventListener('mousemove', handleWelcomeMove);
    welcomeElement.addEventListener('mouseleave', handleWelcomeLeave);
    cleanupListeners.push(() => {
      welcomeElement.removeEventListener('mousemove', handleWelcomeMove);
      welcomeElement.removeEventListener('mouseleave', handleWelcomeLeave);
    });
  }
  } // end isDesktop (mouse follow)

  // 浮动元素动画（仅桌面端）
  if (isDesktop && floatingElements.value) {
    const shapes = floatingElements.value.querySelectorAll('.floating-shape');
    shapes.forEach((shape, index) => {
      gsap.to(shape, {
        y: '+=30',
        rotation: '+=10',
        duration: 3 + index * 0.5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
        delay: index * 0.3,
      });
    });
  }

  // 背景光晕动画（仅桌面端）
  if (isDesktop) {
    const glows = heroRef.value.querySelectorAll('.hero__glow');
    glows.forEach((glow, index) => {
      gsap.to(glow, {
        scale: 1.2,
        opacity: 0.6,
        duration: 4 + index,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
        delay: index * 0.5,
      });
    });
  }

  // 签名图标交互动画
  const signatureIcon = heroRef.value.querySelector('.hero__signature i') as HTMLElement;
  if (signatureIcon) {
    // 点击涟漪效果
    const handleSignatureClick = (e: Event) => {
      const mouseEvent = e as MouseEvent;
      const ripple = document.createElement('span');
      ripple.className = 'icon-ripple';
      
      const rect = signatureIcon.getBoundingClientRect();
      const x = mouseEvent.clientX - rect.left;
      const y = mouseEvent.clientY - rect.top;
      
      ripple.style.left = `${x}px`;
      ripple.style.top = `${y}px`;
      
      signatureIcon.appendChild(ripple);
      
      // 点击缩放动画
      gsap.to(signatureIcon, {
        scale: 0.85,
        duration: 0.15,
        ease: 'power2.out',
        onComplete: () => {
          gsap.to(signatureIcon, {
            scale: 1,
            duration: 0.3,
            ease: 'elastic.out(1, 0.4)',
          });
        },
      });
      
      setTimeout(() => ripple.remove(), 600);
    };
    
    // 鼠标悬停时的倾斜效果
    const handleSignatureMove = (e: Event) => {
      const mouseEvent = e as MouseEvent;
      const rect = signatureIcon.getBoundingClientRect();
      const x = mouseEvent.clientX - rect.left - rect.width / 2;
      const y = mouseEvent.clientY - rect.top - rect.height / 2;
      
      gsap.to(signatureIcon, {
        rotateY: x / 5,
        rotateX: -y / 5,
        duration: 0.3,
        ease: 'power2.out',
      });
    };
    
    const handleSignatureLeave = () => {
      gsap.to(signatureIcon, {
        rotateY: 0,
        rotateX: 0,
        duration: 0.5,
        ease: 'power2.out',
      });
    };

    signatureIcon.addEventListener('click', handleSignatureClick);
    signatureIcon.addEventListener('mousemove', handleSignatureMove);
    signatureIcon.addEventListener('mouseleave', handleSignatureLeave);
    cleanupListeners.push(() => {
      signatureIcon.removeEventListener('click', handleSignatureClick);
      signatureIcon.removeEventListener('mousemove', handleSignatureMove);
      signatureIcon.removeEventListener('mouseleave', handleSignatureLeave);
    });
  }

  // 不再在这里启动签名轮播,改为在打字机动画完成后启动
  // startSignatureRotation();
});

onUnmounted(() => {
  stopSignatureRotation();
  cleanupListeners.splice(0).forEach((cleanup) => cleanup());
  if (heroRef.value) {
    gsap.killTweensOf(heroRef.value.querySelectorAll('*'));
  }
});

watch(
  () => props.title,
  async () => {
    await nextTick();
    setupTitleAnimation();
  },
);

function handleExplore() {
  emit('explore');
  
  // 点击动画
  if (heroRef.value) {
    const btn = heroRef.value.querySelector('.hero__cta');
    gsap.to(btn, {
      scale: 0.95,
      duration: 0.1,
      yoyo: true,
      repeat: 1,
    });
  }
}
</script>

<template>
  <section ref="heroRef" class="hero">
    <!-- 背景装饰元素 -->
    <div class="hero__background">
      <div class="hero__glow hero__glow--1"></div>
      <div class="hero__glow hero__glow--2"></div>
      <div class="hero__glow hero__glow--3"></div>
      <div class="hero__grid"></div>
    </div>

    <!-- 浮动装饰形状 -->
    <div ref="floatingElements" class="floating-elements">
      <div class="floating-shape floating-shape--1"></div>
      <div class="floating-shape floating-shape--2"></div>
      <div class="floating-shape floating-shape--3"></div>
      <div class="floating-shape floating-shape--4"></div>
    </div>

    <div class="hero__content">
      <a href="/admin" class="hero__badge" title="进入管理后台">
        <AppIcon name="sparkles" :size="16" />
        <span>欢迎来到</span>
      </a>

      <h1 class="hero__welcome">
        <span class="hero__welcome-text">{{ props.title }}</span>
        <span class="hero__welcome-cursor"></span>
      </h1>
      
      <p class="hero__subtitle">{{ props.subtitle }}</p>
      
      <div ref="signatureRef" v-if="signatureList.length > 0" class="hero__signature">
        <AppIcon name="feather" :size="24" :stroke-width="1.5" />
        <span class="hero__signature-text">{{ currentSignature }}</span>
      </div>
      
      <Button
        :label="buttonLabel"
        class="hero__cta"
        @click="handleExplore"
      >
        <template #icon>
          <AppIcon name="chevron-down" :size="20" class="hero__cta-icon" />
        </template>
      </Button>
    </div>
  </section>
</template>

<style scoped>
.hero {
  position: relative;
  margin: 8vh auto 6rem;
  max-width: 1100px;
  padding: clamp(4rem, 8vw, 8rem) clamp(1.5rem, 4vw, 3rem);
  text-align: center;
  overflow: hidden;
}

/* 背景装饰 */
.hero__background {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
}

.hero__glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(70px);
  opacity: 0.3;
  mix-blend-mode: normal;
}

.hero__glow--1 {
  top: -10%;
  left: 10%;
  width: 350px;
  height: 350px;
  background: radial-gradient(circle, rgba(245, 158, 66, 0.35), transparent);
}

.hero__glow--2 {
  top: 20%;
  right: 10%;
  width: 300px;
  height: 300px;
  background: radial-gradient(circle, rgba(255, 138, 128, 0.3), transparent);
}

.hero__glow--3 {
  bottom: -10%;
  left: 50%;
  transform: translateX(-50%);
  width: 350px;
  height: 350px;
  background: radial-gradient(circle, rgba(206, 147, 216, 0.25), transparent);
}

.hero__grid {
  position: absolute;
  inset: 0;
  background-image: 
    linear-gradient(rgba(245, 158, 66, 0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(245, 158, 66, 0.03) 1px, transparent 1px);
  background-size: 50px 50px;
  mask-image: radial-gradient(ellipse 80% 60% at 50% 50%, black, transparent);
  -webkit-mask-image: radial-gradient(ellipse 80% 60% at 50% 50%, black, transparent);
  opacity: 0.5;
}

/* 浮动元素 */
.floating-elements {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
}

.floating-shape {
  position: absolute;
  filter: blur(40px);
  opacity: 0.4;
  mix-blend-mode: multiply;
  animation: float-morph 10s ease-in-out infinite;
}

.floating-shape--1 {
  top: 10%;
  left: 5%;
  width: 150px;
  height: 150px;
  background: linear-gradient(135deg, rgba(245, 158, 66, 0.6), rgba(255, 138, 128, 0.6));
  border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%;
  animation-delay: 0s;
}

.floating-shape--2 {
  top: 55%;
  right: 8%;
  width: 120px;
  height: 120px;
  background: linear-gradient(135deg, rgba(129, 212, 250, 0.6), rgba(206, 147, 216, 0.6));
  border-radius: 30% 70% 70% 30% / 30% 30% 70% 70%;
  animation-delay: -2s;
}

.floating-shape--3 {
  bottom: 15%;
  left: 10%;
  width: 100px;
  height: 100px;
  background: linear-gradient(135deg, rgba(255, 138, 128, 0.6), rgba(206, 147, 216, 0.6));
  border-radius: 50% 50% 20% 80% / 25% 80% 20% 75%;
  animation-delay: -4s;
}

.floating-shape--4 {
  top: 25%;
  right: 15%;
  width: 80px;
  height: 80px;
  background: linear-gradient(135deg, rgba(245, 158, 66, 0.6), rgba(129, 212, 250, 0.6));
  border-radius: 80% 20% 80% 20% / 80% 20% 80% 20%;
  animation-delay: -6s;
}

@keyframes float-morph {
  0% {
    transform: translate(0, 0) rotate(0deg);
    border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%;
  }
  33% {
    transform: translate(20px, -30px) rotate(120deg);
    border-radius: 30% 70% 70% 30% / 30% 30% 70% 70%;
  }
  66% {
    transform: translate(-20px, 20px) rotate(240deg);
    border-radius: 50% 50% 20% 80% / 25% 80% 20% 75%;
  }
  100% {
    transform: translate(0, 0) rotate(360deg);
    border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%;
  }
}

/* 内容区域 */
.hero__content {
  position: relative;
  z-index: 500;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2rem;
}

.hero__badge {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 44px;
  padding: 0.6rem 1.5rem;
  background: linear-gradient(135deg, rgba(245, 158, 66, 0.1), rgba(255, 138, 128, 0.08));
  border: 1px solid rgba(245, 158, 66, 0.25);
  border-radius: 50px;
  font-size: 0.95rem;
  font-weight: 500;
  color: #e67e22;
  box-shadow: 0 2px 10px rgba(245, 158, 66, 0.12);
  animation: badge-float 3s ease-in-out infinite;
  text-decoration: none;
  cursor: pointer;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  position: relative;
  overflow: hidden;
  z-index: 501;
}

.hero__badge::before {
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.3), transparent);
  transition: left 0.5s ease;
}

.hero__badge:hover {
  background: linear-gradient(135deg, rgba(245, 158, 66, 0.2), rgba(255, 138, 128, 0.15));
  border-color: rgba(245, 158, 66, 0.4);
  box-shadow: 0 4px 20px rgba(245, 158, 66, 0.25);
  transform: translateY(-2px) scale(1.05);
  color: #d35400;
  animation: none;
}

.hero__badge:hover::before {
  left: 100%;
}

.hero__badge:active {
  transform: translateY(-1px) scale(1.02);
}

@keyframes badge-float {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-4px); }
}

.hero__badge i {
  font-size: 1.1rem;
  animation: sparkle 2s ease-in-out infinite;
}

@keyframes sparkle {
  0%, 100% { opacity: 1; transform: rotate(0deg) scale(1); }
  50% { opacity: 0.7; transform: rotate(180deg) scale(1.08); }
}

.hero__welcome {
  margin: 0;
  font-size: clamp(3rem, 6vw, 5rem);
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: #f59e42; /* 回退颜色 */
  position: relative;
  display: inline-block;
  filter: drop-shadow(0 2px 8px rgba(0, 0, 0, 0.15));
  perspective: 1000px;
  transform-style: preserve-3d;
  transition: transform 0.3s ease;
  max-width: fit-content;
}

/* 标题文字裁剪动画 - 配合扫描线 */
.hero__welcome-text {
  position: relative;
  display: inline-block;
  z-index: 501;
  /* 移除旧的裁剪动画，使用更现代的渐变流光 */
  background: linear-gradient(
    120deg, 
    #d35400 0%, 
    #f59e42 25%, 
    #ffcc80 50%, 
    #f59e42 75%, 
    #d35400 100%
  );
  background-size: 200% auto;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  color: transparent; /* 确保文字透明 */
  animation: text-shimmer 8s linear infinite;
}

@keyframes text-shimmer {
  0% { background-position: 0% 50%; }
  100% { background-position: 200% 50%; }
}

/* 移除旧的扫描线效果 */
.hero__welcome::before,
.hero__welcome::after {
  display: none;
}

.hero__welcome:hover {
  filter: drop-shadow(0 0 15px rgba(245, 158, 66, 0.4));
  transform: scale(1.02);
}

/* 标题文字单个字符样式 */
.hero__welcome-text .char {
  display: inline-block;
  position: relative;
  transform-origin: center;
  will-change: transform;
  transition: transform 0.3s ease;
}

.hero__welcome-text .char:hover {
  transform: translateY(-10px) scale(1.1) !important;
  color: #ffcc80;
}

@keyframes gradient-shift {
  0%, 100% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
}

.hero__welcome-cursor {
  display: inline-block;
  width: 4px;
  height: 0.8em;
  background: #f59e42;
  margin-left: 0.1em;
  animation: cursor-blink 1s step-end infinite;
  vertical-align: middle;
}

@keyframes cursor-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

.hero__subtitle {
  margin: 0;
  font-size: clamp(1.3rem, 2.8vw, 1.8rem);
  line-height: 1.7;
  letter-spacing: 0.05em;
  color: var(--hero-foreground, var(--color-text-primary));
  max-width: 700px;
  font-weight: 600;
  position: relative;
  z-index: 501;
  text-shadow: var(--hero-subtitle-shadow, 0 2px 12px rgba(0, 0, 0, 0.34), 0 1px 0 rgba(255, 255, 255, 0.2));
}

.hero__subtitle::before,
.hero__subtitle::after {
  content: '';
  position: absolute;
  top: 50%;
  width: 40px;
  height: 2px;
  background: linear-gradient(90deg, transparent, #f59e42, transparent);
  animation: line-expand 1.5s ease forwards;
  transform-origin: center;
  opacity: 0;
}

.hero__subtitle::before {
  left: -60px;
  animation-delay: 1.8s;
}

.hero__subtitle::after {
  right: -60px;
  animation-delay: 2s;
}

@keyframes line-expand {
  from {
    width: 0;
    opacity: 0;
  }
  to {
    width: 40px;
    opacity: 1;
  }
}

.hero__signature {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  margin: 0;
  padding: 2rem 2.5rem;
  max-width: 700px;
  font-size: 1.05rem;
  line-height: 1.7;
  letter-spacing: 0.015em;
  color: var(--hero-foreground, var(--color-text-primary));
  font-weight: 500;
  /* 高级毛玻璃效果 */
  background: var(--hero-glass-bg, linear-gradient(135deg, rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.5)));
  backdrop-filter: blur(20px) saturate(180%);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  border: 1px solid var(--hero-glass-border, rgba(255, 255, 255, 0.18));
  border-radius: 20px;
  text-align: left;
  box-shadow: var(--hero-glass-shadow, 0 8px 32px rgba(245, 158, 66, 0.15), 0 2px 8px rgba(0, 0, 0, 0.05), inset 0 1px 0 rgba(255, 255, 255, 0.6));
  position: relative;
  overflow: hidden;
  text-shadow: none;
  transform-style: preserve-3d;
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}

.hero__signature:hover {
  transform: translateY(-6px);
  box-shadow: 
    0 12px 48px rgba(var(--color-primary-rgb), 0.25),
    0 4px 12px rgba(0, 0, 0, 0.08),
    inset 0 1px 0 rgba(255, 255, 255, 0.7);
  border-color: rgba(var(--color-primary-rgb), 0.3);
}

.hero__signature::before {
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, 
    transparent, 
    rgba(245, 158, 66, 0.15), 
    transparent);
  transition: left 0.6s ease;
}

.hero__signature:hover::before {
  left: 100%;
}

.hero__signature::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 2px;
  background: linear-gradient(90deg, 
    transparent, 
    #f59e42, 
    #ff8a80, 
    transparent);
  opacity: 0;
  transition: opacity 0.4s ease;
}

.hero__signature:hover::after {
  opacity: 1;
}

.hero__signature i {
  width: 56px;
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.6rem;
  background: linear-gradient(135deg, #f59e42 0%, #ff8a80 50%, #ce93d8 100%);
  color: white;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 
    0 4px 20px rgba(245, 158, 66, 0.5),
    0 2px 8px rgba(255, 138, 128, 0.3),
    inset 0 2px 4px rgba(255, 255, 255, 0.4),
    inset 0 -2px 4px rgba(0, 0, 0, 0.1);
  position: relative;
  cursor: pointer;
  transition: all 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
  animation: icon-pulse 3s ease-in-out infinite;
  transform-style: preserve-3d;
}

/* 图标脉冲动画 */
@keyframes icon-pulse {
  0%, 100% {
    box-shadow: 
      0 4px 20px rgba(245, 158, 66, 0.5),
      0 2px 8px rgba(255, 138, 128, 0.3),
      inset 0 2px 4px rgba(255, 255, 255, 0.4),
      inset 0 -2px 4px rgba(0, 0, 0, 0.1);
  }
  50% {
    box-shadow: 
      0 6px 28px rgba(245, 158, 66, 0.7),
      0 3px 12px rgba(255, 138, 128, 0.5),
      inset 0 2px 4px rgba(255, 255, 255, 0.5),
      inset 0 -2px 4px rgba(0, 0, 0, 0.15);
  }
}

/* 图标外圈光晕（悬停时旋转） */
.hero__signature i::before {
  content: '';
  position: absolute;
  inset: -8px;
  border-radius: 50%;
  background: conic-gradient(
    from 0deg,
    #f59e42,
    #ff8a80,
    #ce93d8,
    #81d4fa,
    #f59e42
  );
  opacity: 0;
  filter: blur(10px);
  transition: opacity 0.5s ease;
  z-index: -1;
  animation: icon-glow-breath 4s ease-in-out infinite;
}

/* 图标呼吸光环动画 */
@keyframes icon-glow-breath {
  0%, 100% {
    inset: -8px;
    opacity: 0.3;
  }
  50% {
    inset: -12px;
    opacity: 0.6;
  }
}

/* 图标内圈高光 */
.hero__signature i::after {
  content: '';
  position: absolute;
  top: 6px;
  left: 10px;
  width: 20px;
  height: 12px;
  background: rgba(255, 255, 255, 0.6);
  border-radius: 50%;
  filter: blur(6px);
  transform: rotate(-45deg);
}

.hero__signature:hover i {
  transform: rotate(360deg) scale(1.15);
  box-shadow: 
    0 8px 32px rgba(245, 158, 66, 0.8),
    0 4px 16px rgba(255, 138, 128, 0.6),
    0 0 0 4px rgba(245, 158, 66, 0.1),
    inset 0 2px 4px rgba(255, 255, 255, 0.5),
    inset 0 -2px 4px rgba(0, 0, 0, 0.15);
  animation: none;
}

.hero__signature:hover i::before {
  opacity: 1 !important;
  inset: -12px;
  animation: glow-rotate 2s linear infinite, icon-glow-breath 4s ease-in-out infinite;
}

/* 光晕旋转动画 */
@keyframes glow-rotate {
  0% {
    transform: rotate(0deg);
    filter: blur(10px) hue-rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
    filter: blur(10px) hue-rotate(360deg);
  }
}

/* 图标点击涟漪效果 */
.icon-ripple {
  position: absolute;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.6);
  width: 10px;
  height: 10px;
  transform: translate(-50%, -50%) scale(0);
  animation: ripple-expand 0.6s ease-out forwards;
  pointer-events: none;
  z-index: 10;
}

@keyframes ripple-expand {
  0% {
    transform: translate(-50%, -50%) scale(0);
    opacity: 1;
  }
  100% {
    transform: translate(-50%, -50%) scale(8);
    opacity: 0;
  }
}

.hero__signature-text {
  position: relative;
  display: inline-block;
  flex: 1;
  color: rgba(44, 62, 80, 0.95);
  font-weight: 500;
}

.hero__signature-text::after {
  content: '|';
  position: absolute;
  right: -8px;
  color: #f59e42;
  animation: typing-cursor 1s step-end infinite;
  font-weight: 300;
  opacity: 1;
  transition: opacity 0.3s ease;
}

/* 添加类来隐藏光标 */
.hero__signature-text.typing-complete::after {
  opacity: 0;
  animation: none;
}

@keyframes typing-cursor {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

.hero__cta {
  margin-top: 1rem;
  padding: 1rem 2.5rem !important;
  font-size: 1.05rem !important;
  font-weight: 600 !important;
  background: linear-gradient(135deg, #f59e42, #e67e22) !important;
  border: none !important;
  border-radius: 50px !important;
  color: white !important;
  box-shadow: 0 4px 20px rgba(245, 158, 66, 0.35),
              0 2px 10px rgba(0, 0, 0, 0.15),
              0 0 0 0 rgba(245, 158, 66, 0.3);
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1) !important;
  position: relative;
  overflow: hidden;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
  animation: btn-pulse 2s ease-in-out infinite;
}

@keyframes btn-pulse {
  0%, 100% {
    box-shadow: 0 4px 20px rgba(245, 158, 66, 0.35),
                0 2px 10px rgba(0, 0, 0, 0.15),
                0 0 0 0 rgba(245, 158, 66, 0.3);
  }
  50% {
    box-shadow: 0 4px 20px rgba(245, 158, 66, 0.45),
                0 2px 10px rgba(0, 0, 0, 0.15),
                0 0 0 8px rgba(245, 158, 66, 0.1);
  }
}

.hero__cta::before {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: 0;
  height: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.25);
  transform: translate(-50%, -50%);
  transition: width 0.6s, height 0.6s;
}

.hero__cta:hover::before {
  width: 300px;
  height: 300px;
}

.hero__cta:hover {
  transform: translateY(-2px) scale(1.05) !important;
  box-shadow: 0 8px 30px rgba(245, 158, 66, 0.4),
              0 0 0 6px rgba(245, 158, 66, 0.08) !important;
  animation: none;
}

.hero__cta:active {
  transform: translateY(-1px) !important;
}

.hero__cta-icon {
  font-size: 1.1rem;
  animation: bounce-arrow 2s ease-in-out infinite;
  transition: transform 0.3s ease;
}

.hero__cta:hover .hero__cta-icon {
  animation: none;
  transform: translateY(6px) scale(1.2);
}

@keyframes bounce-arrow {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(4px); }
}

.hero__cta :deep(.p-button-label) {
  position: relative;
  z-index: 1;
  color: white !important;
}

.hero__cta :deep(.p-button-icon) {
  position: relative;
  z-index: 1;
  color: white !important;
}

/* 响应式 */
@media (max-width: 768px) {
  .hero {
    margin-top: 6vh;
    margin-bottom: 4rem;
    padding: 3rem 1.5rem;
  }
  
  /* 移动端禁用渐变文字动画和3D效果，让文字正常显示 */
  .hero__welcome {
    font-size: clamp(1.6rem, 5vw, 3rem) !important;
    animation: none !important;
    background: none !important;
    -webkit-text-fill-color: initial !important;
    color: #f59e42 !important;
    line-height: 1.3 !important;
    word-break: keep-all !important;
    overflow-wrap: normal !important;
    perspective: none !important;
    transform: none !important;
  }

  .hero__welcome-text {
    background: linear-gradient(135deg, #f59e42 0%, #ffb3a7 50%, #ce93d8 100%) !important;
    background-size: 100% auto !important;
    -webkit-background-clip: text !important;
    -webkit-text-fill-color: transparent !important;
    background-clip: text !important;
  }
  
  /* 移动端禁用字符悬浮动画 */
  .hero__welcome-text .char {
    animation: none !important;
  }
  
  /* 移动端简化签名文字光标 */
  .hero__signature-text::after {
    display: none;
  }
  
  /* 移动端简化按钮脉冲动画 */
  .hero__cta {
    animation: none !important;
  }

  .hero__subtitle::before,
  .hero__subtitle::after {
    display: none;
  }

  .hero__signature {
    display: flex !important;
    visibility: visible !important;
    opacity: 1 !important;
    padding: 1.5rem 1.5rem;
    font-size: 0.95rem;
    margin-top: 1.5rem;
    max-width: 100%;
    gap: 1rem;
    backdrop-filter: blur(15px) saturate(160%);
    -webkit-backdrop-filter: blur(15px) saturate(160%);
    box-shadow: 
      0 4px 20px rgba(245, 158, 66, 0.12),
      0 2px 6px rgba(0, 0, 0, 0.05);
  }

  .hero__signature i {
    width: 44px;
    height: 44px;
    font-size: 1.3rem;
    animation: icon-pulse 3s ease-in-out infinite;
  }
  
  /* 移动端禁用 hover 时的复杂动画 */
  .hero__signature:hover i {
    transform: scale(1.05);
  }
  
  .hero__signature:hover i::before {
    animation: none;
  }

  .hero__signature-text {
    display: block !important;
    opacity: 1 !important;
  }

  .floating-shape {
    opacity: 0.08;
  }

  .hero__glow {
    opacity: 0.25;
  }
}

@media (max-width: 480px) {
  .hero__welcome {
    font-size: clamp(1.4rem, 5.5vw, 2.2rem) !important;
  }

.hero__badge {
    font-size: 0.85rem;
    padding: 0.5rem 1.2rem;
    min-height: 44px;
  }

  .hero__signature {
    padding: 1.2rem 1.2rem !important;
    font-size: 0.9rem !important;
    gap: 0.8rem;
  }

  .hero__signature i {
    width: 38px;
    height: 38px;
    font-size: 1.1rem;
  }

  .hero__cta {
    padding: 0.9rem 2rem !important;
    font-size: 1rem !important;
  }
}

/* ============ 深色模式优化 ============ */
:global([data-theme="dark"]) .hero__welcome {
  /* 移除父级渐变，避免冲突 */
  background: none;
  -webkit-text-fill-color: initial;
  color: #ffb369;
}

:global([data-theme="dark"]) .hero__welcome-text {
  background: linear-gradient(135deg, #ffb369 0%, #ffb3a7 50%, #e1bee7 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

:global([data-theme="dark"]) .hero__subtitle {
  color: #ffffff;
  text-shadow: 0 2px 4px rgba(0,0,0,0.6);
  font-weight: 500;
}

:global([data-theme="dark"]) .hero__signature {
  background: linear-gradient(135deg, 
    rgba(36, 31, 26, 0.85), 
    rgba(46, 40, 34, 0.82));
  border-color: rgba(255, 179, 105, 0.3);
  box-shadow: 
    0 8px 32px rgba(0, 0, 0, 0.4),
    0 2px 8px rgba(0, 0, 0, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

:global([data-theme="dark"]) .hero__signature:hover {
  border-color: rgba(255, 179, 105, 0.5);
  box-shadow: 
    0 12px 48px rgba(255, 179, 105, 0.25),
    0 4px 12px rgba(0, 0, 0, 0.3),
    0 0 0 1px rgba(255, 179, 105, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

:global([data-theme="dark"]) .hero__signature i {
  background: linear-gradient(135deg, #ffb369 0%, #ffb3a7 50%, #e1bee7 100%);
}

:global([data-theme="dark"]) .hero__signature-text {
  color: #ffffff;
  text-shadow: 0 1px 2px rgba(0,0,0,0.5);
}

:global([data-theme="dark"]) .hero__badge {
  background: linear-gradient(135deg, 
    rgba(255, 179, 105, 0.18), 
    rgba(255, 179, 167, 0.15));
  border-color: rgba(255, 179, 105, 0.3);
  color: #ffffff;
  text-shadow: 0 1px 2px rgba(0,0,0,0.5);
}

:global([data-theme="dark"]) .hero__badge:hover {
  background: linear-gradient(135deg, 
    rgba(255, 179, 105, 0.25), 
    rgba(255, 179, 167, 0.22));
  border-color: rgba(255, 179, 105, 0.45);
  box-shadow: 0 4px 16px rgba(255, 179, 105, 0.2);
  color: #ffffff;
}

:global([data-theme="dark"]) .hero__glow {
  background: radial-gradient(circle, rgba(255, 179, 105, 0.12), transparent 70%);
}

:global([data-theme="dark"]) .floating-shape {
  background: linear-gradient(135deg, 
    rgba(255, 179, 105, 0.05), 
    rgba(225, 190, 231, 0.05));
  border-color: rgba(255, 179, 105, 0.1);
}

:global([data-theme="dark"] .hero__badge) {
  background: linear-gradient(135deg, rgba(255, 179, 105, 0.18), rgba(255, 179, 167, 0.14)) !important;
  border-color: rgba(255, 179, 105, 0.34) !important;
  color: #fff4e6 !important;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55) !important;
}

:global([data-theme="dark"] .hero__subtitle) {
  color: #fff8f0 !important;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.55) !important;
}

:global([data-theme="dark"] .hero__signature) {
  background: linear-gradient(135deg, rgba(36, 31, 26, 0.88), rgba(46, 40, 34, 0.8)) !important;
  border-color: rgba(255, 179, 105, 0.32) !important;
  box-shadow:
    0 12px 36px rgba(0, 0, 0, 0.42),
    inset 0 1px 0 rgba(255, 255, 255, 0.08) !important;
}

:global([data-theme="dark"] .hero__signature-text) {
  color: #fff8f0 !important;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55) !important;
}

</style>
