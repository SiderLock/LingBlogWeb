<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import ThemeToggle from '../common/ThemeToggle.vue';
import { useAppStore } from '../../stores/app';

const router = useRouter();
const store = useAppStore();
const isScrolled = ref(false);

// 监听滚动，给胶囊增加滚动后的"收缩/暗化"质感
const handleScroll = () => {
  isScrolled.value = window.scrollY > 50;
};

onMounted(() => window.addEventListener('scroll', handleScroll));
onUnmounted(() => window.removeEventListener('scroll', handleScroll));
</script>

<template>
  <div class="site-topbar-wrapper">
    <nav class="glass-pill-nav" :class="{ 'is-scrolled': isScrolled }">

      <div class="nav-brand" @click="router.push('/')">
        <span class="brand-text">{{ store.config?.siteTitle ?? '翎巡' }}_</span>
      </div>

      <div class="nav-links">
        <a @click.prevent="router.push('/')" class="nav-item">首页</a>
        <a @click.prevent="router.push('/timeline')" class="nav-item">编年史</a>
      </div>

      <div class="nav-actions">
        <ThemeToggle />
      </div>

    </nav>
  </div>
</template>

<style scoped>
.site-topbar-wrapper {
  position: fixed;
  top: 24px;
  left: 0;
  width: 100%;
  display: flex;
  justify-content: center;
  z-index: 999;
  pointer-events: none;
}

/* 核心：毛玻璃灵动胶囊 */
.glass-pill-nav {
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
  padding: 10px 24px;

  /* 极致毛玻璃质感 */
  background: rgba(15, 12, 20, 0.4);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);

  /* 1px 物理反光边框与圆角 */
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 100px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3), inset 0 0 0 1px rgba(255, 180, 50, 0.05);

  /* 果冻过渡曲线 */
  transition: all 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
}

/* 滚动后的形态变化 */
.glass-pill-nav.is-scrolled {
  padding: 6px 20px;
  background: rgba(10, 8, 15, 0.6);
  border-color: rgba(255, 180, 50, 0.15);
}

/* 品牌 */
.nav-brand {
  cursor: pointer;
  display: flex;
  align-items: center;
}

.brand-text {
  font-family: 'JetBrains Mono', monospace;
  font-weight: 800;
  font-size: 1.1rem;
  color: #fff;
  letter-spacing: -0.5px;
}

/* 导航链接 */
.nav-links {
  display: flex;
  gap: 24px;
}

.nav-item {
  cursor: pointer;
  font-size: 0.9rem;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.6);
  transition: color 0.3s ease;
  text-decoration: none;
}

.nav-item:hover {
  color: #ffc44d;
}

/* 操作按钮 */
.nav-actions {
  display: flex;
  gap: 12px;
}

/* 移动端适配 */
@media (max-width: 768px) {
  .nav-links {
    display: none;
  }

  .glass-pill-nav {
    gap: 16px;
    width: 90%;
  }
}
</style>
