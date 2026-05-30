<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { gsap } from 'gsap';

interface Props {
  size?: number;
  animated?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  size: 120,
  animated: true,
});

const featherRef = ref<SVGElement | null>(null);

onMounted(() => {
  if (!props.animated || !featherRef.value) return;

  // 悬浮动画
  const tl = gsap.timeline({ repeat: -1, yoyo: true });
  
  // 初始状态
  gsap.set(featherRef.value, { 
    rotation: -15, 
    y: 0,
    transformOrigin: "50% 50%"
  });

  // 呼吸感悬浮
  tl.to(featherRef.value, {
    y: -8,
    rotation: -10,
    duration: 4,
    ease: 'sine.inOut',
  }).to(featherRef.value, {
    y: 0,
    rotation: -15,
    duration: 3.5,
    ease: 'sine.inOut',
  });
});
</script>

<template>
  <div class="feather-logo" :style="{ width: `${size}px`, height: `${size}px` }">
    <svg
      ref="featherRef"
      viewBox="0 0 200 200"
      :width="size"
      :height="size"
      xmlns="http://www.w3.org/2000/svg"
      class="feather-svg"
    >
      <defs>
        <!-- 1. 极致丝滑的羽毛纹理 -->
        <!-- 使用各向异性噪点模拟发丝/羽枝感 -->
        <filter id="silkyFiber" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.005 0.2" numOctaves="3" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="2" xChannelSelector="R" yChannelSelector="G" />
          <feComposite operator="in" in="noise" in2="SourceGraphic" result="textured" />
          <feBlend mode="soft-light" in="textured" in2="SourceGraphic" opacity="0.6" />
        </filter>

        <!-- 2. 3D 表面光泽 (模拟角质蛋白的光泽) -->
        <filter id="glossySheen">
          <feGaussianBlur in="SourceAlpha" stdDeviation="1.5" result="blur" />
          <feSpecularLighting in="blur" surfaceScale="3" specularConstant="0.8" specularExponent="30" lighting-color="#ffffff" result="specular">
            <fePointLight x="-50" y="-50" z="200" />
          </feSpecularLighting>
          <feComposite in="specular" in2="SourceAlpha" operator="in" result="specularMasked" />
          <feComposite in="SourceGraphic" in2="specularMasked" operator="arithmetic" k1="0" k2="1" k3="0.6" k4="0" />
        </filter>

        <!-- 3. 升级版日照金山渐变 (更鲜艳、更有层次) -->
        <linearGradient id="premiumVaneGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFF9C4" /> <!-- 雪山之巅 (淡金) -->
          <stop offset="20%" stop-color="#FFD700" /> <!-- 纯金光辉 -->
          <stop offset="45%" stop-color="#FF6F00" /> <!-- 浓郁琥珀 -->
          <stop offset="70%" stop-color="#C2185B" /> <!-- 玫瑰晚霞 -->
          <stop offset="100%" stop-color="#311B92" /> <!-- 深邃山影 -->
        </linearGradient>

        <!-- 4. 立体羽轴渐变 -->
        <linearGradient id="taperedQuillGradient" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#5D4037" /> <!-- 深褐 -->
          <stop offset="40%" stop-color="#D7CCC8" /> <!-- 亮部 -->
          <stop offset="60%" stop-color="#FFFFFF" /> <!-- 高光 -->
          <stop offset="100%" stop-color="#8D6E63" /> <!-- 阴影 -->
        </linearGradient>

        <!-- 5. 自然裂痕遮罩 (模拟真实羽毛的开裂) -->
        <mask id="naturalSplits">
          <rect x="0" y="0" width="200" height="200" fill="white" />
          <!-- 裂痕1 -->
          <path d="M 120,60 L 140,55 L 125,65 Z" fill="black" />
          <!-- 裂痕2 -->
          <path d="M 60,110 L 40,115 L 55,118 Z" fill="black" />
          <!-- 裂痕3 (微小) -->
          <path d="M 130,100 L 145,98 L 132,102 Z" fill="black" />
        </mask>

        <!-- 6. 环境光晕 (羽化效果) -->
        <filter id="ambientGlow" x="-50%" y="-50%" width="200%" height="200%">
          <!-- 第一层：紧贴的金色光晕 -->
          <feGaussianBlur in="SourceAlpha" stdDeviation="2" result="blur1" />
          <feFlood flood-color="#FFD700" flood-opacity="0.5" result="color1" />
          <feComposite in="color1" in2="blur1" operator="in" result="glow1" />
          
          <!-- 第二层：扩散的暖色氛围 -->
          <feGaussianBlur in="SourceAlpha" stdDeviation="6" result="blur2" />
          <feFlood flood-color="#FF5722" flood-opacity="0.3" result="color2" />
          <feComposite in="color2" in2="blur2" operator="in" result="glow2" />

          <feMerge>
            <feMergeNode in="glow2" />
            <feMergeNode in="glow1" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <g transform="translate(100, 100) rotate(-45) translate(-100, -100)" filter="url(#ambientGlow)">
        
        <!-- 阴影层 (提升层次感) -->
        <g filter="blur(4px)" opacity="0.3" transform="translate(4, 6)">
           <!-- 阴影跟随新的曲线路径 -->
           <path d="M 100,20 C 100,20 90,100 115,170 L 120,195 L 125,195 L 120,170 C 140,100 120,20 100,20 Z" fill="black"/>
        </g>

        <!-- 主体组合 -->
        <g mask="url(#naturalSplits)" filter="url(#glossySheen)">
          
          <!-- 左羽片 (Left Vane) - 完美贴合羽轴左侧 -->
          <path
            d="M 99.5,25 
               Q 98,30 98,35
               C 60,80 65,140 108,165 
               L 114,172
               C 91,100 99.5,25 99.5,25 Z"
            fill="url(#premiumVaneGradient)"
            filter="url(#silkyFiber)"
          />

          <!-- 右羽片 (Right Vane) - 完美贴合羽轴右侧 -->
          <path
            d="M 100.5,25 
               Q 102,30 102,35
               C 140,80 165,140 128,165 
               L 117,172
               C 94,100 100.5,25 100.5,25 Z"
            fill="url(#premiumVaneGradient)"
            filter="url(#silkyFiber)"
          />
        </g>

        <!-- 羽轴 (Rachis) - 优化的曲线，作为骨架 -->
        <path
          d="M 99.5,25 
             L 100.5,25
             C 100.5,25 94,100 117,172
             L 114,172
             C 91,100 99.5,25 99.5,25 Z"
          fill="url(#taperedQuillGradient)"
        />

        <!-- 根部 (Calamus) - 无缝衔接羽轴底部 -->
        <path
          d="M 114,172 
             L 117,172
             Q 125,190 135,200
             L 131,202
             Q 120,190 114,172 Z"
          fill="url(#taperedQuillGradient)"
        />

        <!-- 根部绒毛 (Downy Barbs) - 从衔接处自然生长 -->
        <g stroke="url(#premiumVaneGradient)" stroke-width="0.4" fill="none" opacity="0.7">
          <path d="M 114,172 Q 104,175 98,180" />
          <path d="M 115,170 Q 100,170 90,175" />
          <path d="M 117,172 Q 127,175 132,180" />
          <path d="M 116,170 Q 130,170 140,175" />
        </g>

      </g>
    </svg>
  </div>
</template>

<style scoped>
.feather-logo {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.3s ease;
  /* 增强立体感 */
  filter: drop-shadow(0 5px 15px rgba(0,0,0,0.15));
}

.feather-logo:hover {
  transform: scale(1.05) translateY(-2px);
  filter: drop-shadow(0 8px 20px rgba(0,0,0,0.2));
}

/* 深色模式适配 */
:global(.dark) .feather-logo {
  filter: drop-shadow(0 5px 15px rgba(255, 179, 105, 0.15));
}
</style>
