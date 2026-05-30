<script setup lang="ts">
// 页面装饰动效组件
</script>

<template>
  <div class="page-decorations">
    <!-- 左侧装饰 -->
    <div class="deco-left">
      <div class="deco-orb deco-orb--1"></div>
      <div class="deco-orb deco-orb--2"></div>
      <div class="deco-orb deco-orb--3"></div>
      <div class="deco-lines">
        <span v-for="i in 8" :key="i" :class="`deco-line deco-line--${i}`"></span>
      </div>
    </div>
    
    <!-- 右侧装饰 -->
    <div class="deco-right">
      <div class="deco-orb deco-orb--4"></div>
      <div class="deco-orb deco-orb--5"></div>
      <div class="deco-orb deco-orb--6"></div>
      <div class="deco-lines">
        <span v-for="i in 8" :key="i" :class="`deco-line deco-line--${i}`"></span>
      </div>
    </div>
    
    <!-- 浮动粒子 -->
    <div class="deco-particles">
      <span v-for="i in 20" :key="i" :class="`particle particle--${i}`"></span>
    </div>
    
    <!-- 顶部光晕 -->
    <div class="deco-glow deco-glow--top"></div>
    <!-- 底部光晕 -->
    <div class="deco-glow deco-glow--bottom"></div>
  </div>
</template>

<style scoped>
.page-decorations {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: -999;
  overflow: hidden;
}

/* 光晕效果 */
.deco-glow {
  position: absolute;
  width: 800px;
  height: 800px;
  border-radius: 50%;
  filter: blur(120px);
  opacity: 0.15;
  animation: glow-pulse 8s ease-in-out infinite;
}

.deco-glow--top {
  top: -400px;
  right: -200px;
  background: radial-gradient(circle, rgba(52, 152, 219, 0.4), transparent 70%);
  animation-delay: 0s;
}

.deco-glow--bottom {
  bottom: -400px;
  left: -200px;
  background: radial-gradient(circle, rgba(155, 89, 182, 0.4), transparent 70%);
  animation-delay: 4s;
}

@keyframes glow-pulse {
  0%, 100% {
    transform: scale(1) translate(0, 0);
    opacity: 0.15;
  }
  50% {
    transform: scale(1.2) translate(30px, 30px);
    opacity: 0.25;
  }
}

/* 左右侧装饰容器 */
.deco-left,
.deco-right {
  position: absolute;
  top: 0;
  height: 100%;
  width: 200px;
}

.deco-left {
  left: 0;
}

.deco-right {
  right: 0;
}

/* 发光球体 */
.deco-orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(40px);
  opacity: 0.2;
  animation: float-vertical 15s ease-in-out infinite;
}

.deco-orb--1 {
  width: 150px;
  height: 150px;
  top: 10%;
  left: 20px;
  background: linear-gradient(135deg, #f59e42, #e67e22);
  animation-duration: 12s;
  animation-delay: 0s;
}

.deco-orb--2 {
  width: 100px;
  height: 100px;
  top: 40%;
  left: 40px;
  background: linear-gradient(135deg, #ce93d8, #ba68c8);
  animation-duration: 15s;
  animation-delay: 2s;
}

.deco-orb--3 {
  width: 120px;
  height: 120px;
  top: 70%;
  left: 10px;
  background: linear-gradient(135deg, #ff8a80, #ce93d8);
  animation-duration: 18s;
  animation-delay: 4s;
}

.deco-orb--4 {
  width: 140px;
  height: 140px;
  top: 15%;
  right: 30px;
  background: linear-gradient(135deg, #ff8a80, #f06292);
  animation-duration: 14s;
  animation-delay: 1s;
}

.deco-orb--5 {
  width: 110px;
  height: 110px;
  top: 50%;
  right: 50px;
  background: linear-gradient(135deg, #ffb74d, #ffa726);
  animation-duration: 16s;
  animation-delay: 3s;
}

.deco-orb--6 {
  width: 130px;
  height: 130px;
  top: 80%;
  right: 20px;
  background: linear-gradient(135deg, #81d4fa, #ce93d8);
  animation-duration: 13s;
  animation-delay: 5s;
}

@keyframes float-vertical {
  0%, 100% {
    transform: translateY(0) translateX(0);
  }
  25% {
    transform: translateY(-30px) translateX(10px);
  }
  50% {
    transform: translateY(0) translateX(-10px);
  }
  75% {
    transform: translateY(30px) translateX(10px);
  }
}

/* 装饰线条 */
.deco-lines {
  position: absolute;
  top: 0;
  width: 100%;
  height: 100%;
}

.deco-line {
  position: absolute;
  width: 1px;
  height: 100px;
  background: linear-gradient(to bottom, transparent, rgba(52, 152, 219, 0.3), transparent);
  animation: line-move 8s linear infinite;
}

.deco-left .deco-line {
  left: 50%;
}

.deco-right .deco-line {
  right: 50%;
}

.deco-line--1 { animation-delay: 0s; opacity: 0.6; }
.deco-line--2 { animation-delay: 1s; opacity: 0.4; }
.deco-line--3 { animation-delay: 2s; opacity: 0.7; }
.deco-line--4 { animation-delay: 3s; opacity: 0.5; }
.deco-line--5 { animation-delay: 4s; opacity: 0.6; }
.deco-line--6 { animation-delay: 5s; opacity: 0.4; }
.deco-line--7 { animation-delay: 6s; opacity: 0.5; }
.deco-line--8 { animation-delay: 7s; opacity: 0.7; }

@keyframes line-move {
  0% {
    top: -100px;
    opacity: 0;
  }
  10% {
    opacity: 1;
  }
  90% {
    opacity: 1;
  }
  100% {
    top: 100%;
    opacity: 0;
  }
}

/* 浮动粒子 */
.deco-particles {
  position: absolute;
  inset: 0;
}

.particle {
  position: absolute;
  width: 4px;
  height: 4px;
  background: rgba(52, 152, 219, 0.5);
  border-radius: 50%;
  animation: particle-float 20s linear infinite;
}

.particle--1 { left: 10%; animation-duration: 15s; animation-delay: 0s; }
.particle--2 { left: 20%; animation-duration: 18s; animation-delay: 2s; }
.particle--3 { left: 30%; animation-duration: 22s; animation-delay: 4s; }
.particle--4 { left: 40%; animation-duration: 16s; animation-delay: 1s; }
.particle--5 { left: 50%; animation-duration: 20s; animation-delay: 3s; }
.particle--6 { left: 60%; animation-duration: 19s; animation-delay: 5s; }
.particle--7 { left: 70%; animation-duration: 17s; animation-delay: 2s; }
.particle--8 { left: 80%; animation-duration: 21s; animation-delay: 4s; }
.particle--9 { left: 90%; animation-duration: 18s; animation-delay: 1s; }
.particle--10 { left: 15%; animation-duration: 16s; animation-delay: 3s; }
.particle--11 { left: 25%; animation-duration: 19s; animation-delay: 0s; }
.particle--12 { left: 35%; animation-duration: 22s; animation-delay: 5s; }
.particle--13 { left: 45%; animation-duration: 17s; animation-delay: 2s; }
.particle--14 { left: 55%; animation-duration: 20s; animation-delay: 4s; }
.particle--15 { left: 65%; animation-duration: 18s; animation-delay: 1s; }
.particle--16 { left: 75%; animation-duration: 21s; animation-delay: 3s; }
.particle--17 { left: 85%; animation-duration: 16s; animation-delay: 0s; }
.particle--18 { left: 95%; animation-duration: 19s; animation-delay: 5s; }
.particle--19 { left: 12%; animation-duration: 20s; animation-delay: 2s; }
.particle--20 { left: 88%; animation-duration: 18s; animation-delay: 4s; }

@keyframes particle-float {
  0% {
    top: 100%;
    opacity: 0;
    transform: translateX(0) scale(0);
  }
  10% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    transform: translateX(50px) scale(1.2);
  }
  90% {
    opacity: 1;
  }
  100% {
    top: -10%;
    opacity: 0;
    transform: translateX(-50px) scale(0.5);
  }
}

/* 移动端优化 */
@media (max-width: 768px) {
  .deco-left,
  .deco-right {
    width: 80px;
  }
  
  .deco-orb {
    filter: blur(30px);
    opacity: 0.15;
  }
  
  .deco-orb--1,
  .deco-orb--4 {
    width: 100px;
    height: 100px;
  }
  
  .deco-orb--2,
  .deco-orb--5 {
    width: 70px;
    height: 70px;
  }
  
  .deco-orb--3,
  .deco-orb--6 {
    width: 80px;
    height: 80px;
  }
  
  .deco-glow {
    width: 500px;
    height: 500px;
    filter: blur(80px);
    opacity: 0.1;
  }
  
  .particle {
    width: 3px;
    height: 3px;
  }
  
  .deco-line {
    opacity: 0.3 !important;
  }
}

/* 减弱动画模式 */
@media (prefers-reduced-motion: reduce) {
  .deco-orb,
  .deco-glow,
  .deco-line,
  .particle {
    animation: none;
  }
}
</style>
