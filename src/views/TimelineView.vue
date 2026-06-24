<script setup lang="ts">
import { onMounted } from 'vue';
import { setPageMeta } from '../services/seo';

onMounted(() => {
  setPageMeta({
    title: '网站编年史',
    description: '翎巡的个人网站编年史与版本里程碑',
    type: 'website',
  });
});

const timelineEvents = [
  {
    id: 1,
    date: '2026-06-24',
    title: '灵动快捷舱 + 琴弦中枢重构',
    description: '右下角毛玻璃胶囊导航（颜文字生命体 + 果冻展开 + 聚光灯效应），琴弦中枢磁吸锚点（字符蜕变 + 流光碰撞点亮），ProfileBanner 改为终端风格个人资料卡'
  },
  {
    id: 2,
    date: '2026-06-24',
    title: '首页现代化重构',
    description: '动态琴弦（1px 基准线 + 120px 流光 + 颜文字伴随），极光背景（4 层 vw 光晕 + 20s 呼吸动画 + 噪点叠加），微缩日志卡片（终极毛玻璃 + Mac 终端控制台 + 阶梯式错落入场），View Transitions API 沉浸式转场'
  },
  {
    id: 3,
    date: '2026-06-24',
    title: '黑胶唱片轨道切换',
    description: '15:85 左右分栏布局 + CSS Scroll Snap 原生吸附 + 5 轨道（Hero/个人信息/博客/友链/时间线），滚轮驱动物理级联旋转，Hero 标题 FLIP 飞行到顶栏，颜文字弹出效果'
  },
  {
    id: 4,
    date: '2026-06-23',
    title: '友链微光胶囊',
    description: '终端式引导标识（> cd ~/friends_network），毛玻璃胶囊（blur(12px) + 1px 高光描边），双环引力头像，果冻悬浮 + 日照金山光影 + 箭头突进 + 聚光灯效应'
  },
  {
    id: 5,
    date: '2026-06-18',
    title: 'Pyisland 动效借鉴',
    description: '分析 Pyisland 网页动效设计，提取 5 项借鉴技巧：三曲线缓动哲学（easeOutExpo/回弹/Material），Hero 阶梯入场（4 级延迟），卡片光泽扫过，错时 transition，clamp() 流体字号'
  },
  {
    id: 6,
    date: '2026-06-17',
    title: 'Tab 导航重构',
    description: '底部 Tab 栏切换（Liquid Glass 效果），iOS 26 风格动态玻璃，卡片轮播器（CardCarousel），博客/友链改为轮播展示'
  },
  {
    id: 7,
    date: '2026-06-15',
    title: '智能主题系统',
    description: '深色/浅色/自动三种模式，自动模式根据北京时间智能切换（18:00-次日 6:00 为深色），深色模式下所有卡片、组件自动适配'
  },
  {
    id: 8,
    date: '2026-06-12',
    title: '博客系统完善',
    description: '列表页支持搜索与标签筛选，详情页渲染 Markdown 正文，代码块增强（行号、复制按钮），阅读模式、字体大小与行间距调节'
  },
  {
    id: 9,
    date: '2026-06-10',
    title: '设计系统建立',
    description: '「日照金山」配色方案，CSS 自定义属性系统，设计令牌（design-tokens.css），PrimeVue 4 Aura 主题集成'
  },
  {
    id: 10,
    date: '2026-06-08',
    title: '管理后台',
    description: '文件式 CRUD 操作，主页配置、个人资料、友链与博客管理，scrypt 哈希密码存储，登录限流（8 次/15 分钟）'
  },
  {
    id: 11,
    date: '2026-06-05',
    title: 'SEO 与 RSS',
    description: '动态页面标题、描述、Open Graph 分享信息，RSS 订阅源，Sitemap 生成，canonical URL'
  },
  {
    id: 12,
    date: '2026-06-01',
    title: '项目初始化',
    description: 'Vue 3 + TypeScript + PrimeVue 4 + Vite 技术栈搭建，Express 文件存储 API，Pinia 状态管理，Vue Router 路由系统'
  }
];

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}
</script>

<template>
  <div class="timeline-view" view-transition-name="timeline-space-expansion">
    <div class="timeline-view__container">
      <h1 class="timeline-view__title">网站编年史</h1>
      <p class="timeline-view__subtitle">记录每一个重要时刻与成长轨迹</p>

      <div class="timeline-view__list">
        <div v-for="event in timelineEvents" :key="event.id" class="timeline-entry">
          <div class="timeline-entry__dot"></div>
          <div class="timeline-entry__content">
            <span class="timeline-entry__date">{{ formatDate(event.date) }}</span>
            <h3 class="timeline-entry__title">{{ event.title }}</h3>
            <p v-if="event.description" class="timeline-entry__desc">{{ event.description }}</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.timeline-view {
  min-height: 100vh;
  background: #0a0a0f;
  padding: 80px 24px;
}

.timeline-view__container {
  max-width: 800px;
  margin: 0 auto;
}

.timeline-view__title {
  font-family: var(--font-family-title);
  font-size: var(--font-size-3xl);
  font-weight: 800;
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  margin: 0 0 8px;
}

.timeline-view__subtitle {
  color: rgba(255, 255, 255, 0.5);
  margin: 0 0 48px;
}

.timeline-view__list {
  position: relative;
  padding-left: 24px;
}

.timeline-view__list::before {
  content: '';
  position: absolute;
  left: 5px;
  top: 0;
  bottom: 0;
  width: 1px;
  background: rgba(255, 180, 50, 0.2);
}

.timeline-entry {
  position: relative;
  padding-bottom: 32px;
}

.timeline-entry__dot {
  position: absolute;
  left: -24px;
  top: 4px;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: var(--color-primary);
  box-shadow: 0 0 12px rgba(245, 158, 66, 0.4);
}

.timeline-entry__date {
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  color: rgba(255, 180, 50, 0.7);
}

.timeline-entry__title {
  font-size: 18px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  margin: 4px 0;
}

.timeline-entry__desc {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.6);
  line-height: 1.6;
  margin: 0;
}
</style>
