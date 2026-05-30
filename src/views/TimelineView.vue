<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Card from 'primevue/card';
import Tag from 'primevue/tag';
import AppIcon from '../components/common/AppIcon.vue';

gsap.registerPlugin(ScrollTrigger);

interface TimelineEvent {
  id: string;
  date: string;
  title: string;
  description: string;
  type: 'milestone' | 'feature' | 'update' | 'launch' | 'optimization'|'fix' ;
  icon: string;
}

const events = ref<TimelineEvent[]>([
  {
    id: '1',
    date: '2025-10-28',
    title: 'v0.0.1 - 网站Demo试运行',
    description: '完成网站初版开发，集成 Vue 3 + TypeScript + PrimeVue + GSAP，实现交互式设计体验。采用文件存储架构，支持 Markdown 内容创作。',
    type: 'launch',
    icon: 'rocket',
  },
  {
    id: '2',
    date: '2025-10-28',
    title: 'v0.1.0 - 富文本编辑器',
    description: '集成 Quill 富文本编辑器，升级文章编辑系统，支持图片插入、格式设置、字体样式、颜色选择、链接和视频嵌入等高级功能，提升内容创作体验。',
    type: 'feature',
    icon: 'file-text',
  },
  {
    id: '3',
    date: '2025-10-28',
    title: 'v0.2.0 - 网站编年史',
    description: '创建时间线页面，记录网站发展历程。采用 GSAP ScrollTrigger 实现滚动动画，支持里程碑、功能、更新和发布四种事件类型，响应式布局适配移动端。',
    type: 'feature',
    icon: 'history',
  },
  {
    id: '4',
    date: '2025-10-28',
    title: 'v0.3.0 - 背景切换优化',
    description: '实现双层背景交叉淡入淡出系统，解决多图片切换闪烁问题。采用 GSAP Timeline 控制过渡动画，1.5秒平滑切换，支持自动轮播（10秒间隔）。',
    type: 'update',
    icon: 'images',
  },
  {
    id: '5',
    date: '2025-10-28',
    title: 'v0.3.5 - 个性签名轮播',
    description: '实现多条签名自动切换功能，支持在管理界面录入多条签名。采用定时器（5秒间隔）配合 GSAP 淡入淡出动画，增加页面动态效果和个性化展示。',
    type: 'feature',
    icon: 'refresh-cw',
  },
  {
    id: '6',
    date: '2025-10-28',
    title: 'v0.4.0 - 社交链接扩展',
    description: '扩展社交平台支持，新增 B站、微博、QQ、Email 等多个平台链接。优化管理界面，提供 8 个常用平台预设和智能添加对话框，支持快速配置。',
    type: 'feature',
    icon: 'share',
  },
  {
    id: '7',
    date: '2025-10-28',
    title: 'v0.5.1 - 界面优化',
    description: '重构首页布局，移除侧边栏友链，统一底部展示。添加编年史入口卡片，优化导航体验。完善响应式设计，提升移动端显示效果。',
    type: 'update',
    icon: 'palette',
  },
  {
    id: '8',
    date: '2025-10-28',
    title: 'v0.6.0 - 联系页面',
    description: '新增联系我页面，提供多种联系方式展示和消息表单。集成 EmailJS 支持在线留言发送，采用卡片式布局，支持深色模式。',
    type: 'feature',
    icon: 'mail',
  },
  {
    id: '9',
    date: '2025-10-28',
    title: 'v0.6.3 - 友情链接系统',
    description: '完善友链管理系统，支持动态布局和自适应卡片大小。提供管理界面 CRUD 操作，支持名称、链接、头像和描述字段编辑，优化展示效果。',
    type: 'update',
    icon: 'link',
  },
  {
    id: '10',
    date: '2025-10-28',
    title: 'v0.7.0 - 博客管理增强',
    description: '新增文章发布/下架、删除功能，显示修改时间记录。优化操作按钮组布局，增强文章状态管理能力。',
    type: 'feature',
    icon: 'settings',
  },
  {
    id: '11',
    date: '2025-10-28',
    title: 'v0.8.1 - UI/UX 全面优化',
    description: '统一增大全站卡片内边距（提升 50-100%），优化文字与边框间距。统一圆角设计，提升视觉呼吸感。修复图标显示问题，完善深色模式适配。',
    type: 'update',
    icon: 'sparkles',
  },
  {
    id: '12',
    date: '2025-10-28',
    title: 'v0.8.3 - 富文本编辑器集成',
    description: '管理界面新建文章功能集成 Quill 富文本编辑器，支持图片、链接、格式化等高级编辑功能。移除博客详情页阅读工具栏，优化阅读体验。',
    type: 'feature',
    icon: 'edit',
  },
  {
    id: '13',
    date: '2025-10-28',
    title: 'v0.9.0 - 智能导航系统',
    description: '快捷导航支持标签搜索跳转，点击导航卡片自动跳转到博客列表并搜索对应标签。空状态优化，未找到内容时显示随机推荐。',
    type: 'feature',
    icon: 'compass',
  },
  {
    id: '14',
    date: '2025-10-29 1:30',
    title: 'v1.0 - 性能与稳定性提升,网站正式上线',
    description: '网站正式挂载到云服务器',
    type: 'launch',
    icon: 'rocket' ,

  },
  {
    id: '15',
    date: '2025-10-29',
    title: 'v1.0.1 - 修复已知问题',
    description: '修复主界面按钮显示错位的问题。',
    type: 'fix',
    icon: 'wrench',
  },
  {
    id: '16',
    date: '2025-10-29',
    title: 'v1.1.0 - 网页结构总体优化',
    description: '对网站卡片内的Icon进行优化建立统一标准，提升整体视觉一致性。优化文字的排布解决文字距离边界过近造成的视觉不适感。优化初始访问欢迎界面的显示效果。优化首页过渡效果。',
    type: 'optimization',
    icon: 'globe',
  },
  {
    id: '17',
    date: '2025-10-29',
    title: 'v1.1.1 - 问题修复',
    description: '修复了鼠标移动到卡片上方可能导致Icon乱跑错位的问题',
    type: 'fix',
    icon: 'wrench',
  },
  {
    id: '18',
    date: '2025-10-29',
    title: 'v1.2.0 - 访客统计系统上线',
    description: '新增访客统计功能，记录网站访问数据。集成分析图表，展示访问量、独立访客等关键指标。优化数据存储与处理，提升统计准确性。',
    type: 'feature',
    icon: 'bar-chart',
  },
  {
    id: '19',
    date: '2025-10-29',
    title: 'v1.3.1 - 博客上传系统升级',
    description: '对文件存储路径及方式进行全面重构，优化了对图片上传的支持',
    type: 'feature',
    icon: 'upload',
  },
  {
    id: '20',
    date: '2025-10-29',
    title: 'v2.0 - 移动端适配',
    description: '为移动端适配，优化性能与稳定性，解决动画鬼畜的问题。',
    type: 'milestone',
    icon: 'flag',
  },
  {
    id: '21',
    date: '2025-10-31',
    title: 'v2.1.0 - 后台控制面板全面升级',
    description: '重构管理后台界面布局，采用更宽松的间距设计和现代化卡片排列。统一操作按钮样式，所有按钮采用渐变配色和悬停效果。完善响应式布局，优化移动端显示效果。提升整体管理体验和视觉一致性。',
    type: 'optimization',
    icon: 'monitor',
  },
  {
    id: '22',
    date: '2025-10-31',
    title: 'v2.2.0 - 图片上传系统完整实现',
    description: '服务端集成 Multer 中间件，创建 /api/upload 接口，支持 10MB 以内图片上传。图片按年月自动分类存储，优化目录结构。富文本编辑器集成自定义图片上传处理器，支持拖拽和点击上传。实现内容创作工作流完整闭环，提升编辑效率。',
    type: 'feature',
    icon: 'image',
  },
  {
    id: '23',
    date: '2025-10-31',
    title: 'v2.3.0 - 「日照金山」主题色上线',
    description: '全站主题色升级，代替原本莫奈花园的取色改为莫奈取色风格的「日照金山」配色方案。从冷色调转向暖色调。主色调改为温暖的金山橙（#f59e42），辅以晨曦粉、霞光紫和晨雾蓝。更新设计令牌系统，统一所有配色变量。升级欢迎界面、主页、按钮和交互元素的配色。打造温暖而富有层次感的视觉体验。',
    type: 'milestone',
    icon: 'palette',
  },
  {
    id: '24',
    date: '2025-10-31',
    title: 'v2.4.0 - 图标系统全面升级',
    description: '完成从 PrimeIcons 到 Lucide Vue Next 的完整迁移。替换全站 160+ 图标，包括时间线 23 个事件图标、管理后台所有操作按钮、博客详情页代码复制功能。创建 AppIcon 统一图标组件，支持 160+ 现代化 SVG 图标。新增 heading、tv、gamepad-2 等图标支持。提升图标清晰度和视觉一致性，优化深色模式显示效果。',
    type: 'optimization',
    icon: 'sparkles',
  },
  {
    id: '25',
    date: '2025-10-31',
    title: 'v2.5.0 - 写实羽毛Logo上线',
    description: '网站Logo全面升级为写实羽毛飘落效果。采用SVG贝塞尔曲线绘制超密集羽支，金色顶端与蓝色光晕渐变，羽干立体高光，整体35°倾斜。GSAP驱动羽毛缓慢漂浮与旋转动画，增强真实感。已集成于顶部栏与欢迎界面，视觉更具品牌辨识度与艺术美感。',
    type: 'optimization',
    icon: 'feather',
  },
  {
    id: '26',
    date: '2025-11-07',
    title: 'v2.6.0 - Modern UI 组件库上线',
    description: '参考 uiverse.io 设计理念，创建现代化 UI 组件库。包含 ModernButton、ModernCard、ModernInput、ModernBadge、ModernLoader、ModernAvatar、ModernTooltip 等 7 个核心组件。采用渐变、毛玻璃、圆角、阴影等现代设计元素，支持流畅动画和深色模式。完整的设计系统文档，提升用户界面的美观度和交互体验。',
    type: 'feature',
    icon: 'layout',
  },
  {
    id: '27',
    date: '2025-11-07',
    title: 'v2.7.0 - 主题切换控件重构',
    description: '全新设计的主题切换开关，灵感来自 uiverse.io。白天模式展示蓝天白云与太阳，夜晚模式呈现星空与月亮。流畅的过渡动画、闪烁的星星、漂浮的云朵，配合弹性缓动函数。开关采用渐变背景和阴影效果，提供愉悦的切换体验。',
    type: 'optimization',
    icon: 'sun-moon',
  },
  {
    id: '28',
    date: '2025-11-07',
    title: 'v2.8.0 - 主标题扫描线动画',
    description: '主页标题应用科技感扫描线特效，灵感源自 uiverse.io。红色渐变扫描线上下循环移动，配合模糊光晕和文字裁剪动画。Hover 时扫描速度加快，文字发光增强。流畅的 cubic-bezier 缓动和多层动画叠加，营造赛博朋克视觉风格。',
    type: 'optimization',
    icon: 'zap',
  }


]);

const timelineRef = ref<HTMLElement | null>(null);

onMounted(() => {
  if (!timelineRef.value) return;

  const items = timelineRef.value.querySelectorAll('.timeline-item');
  
  items.forEach((item, index) => {
    gsap.fromTo(
      item,
      {
        opacity: 0,
        x: index % 2 === 0 ? -100 : 100,
      },
      {
        opacity: 1,
        x: 0,
        duration: 0.8,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: item,
          start: 'top 80%',
          end: 'top 20%',
          toggleActions: 'play none none reverse',
        },
      }
    );
  }); 
});

function getTypeColor(type: TimelineEvent['type']): string {
  const colors = {
    milestone: 'danger',
    feature: 'success',
    update: 'info',
    launch: 'warn',
    optimization: 'secondary',
    fix: 'danger',
  };
  return colors[type];
}

function getTypeLabel(type: TimelineEvent['type']): string {
  const labels = {
    milestone: '里程碑',
    feature: '新功能',
    update: '更新',
    launch: '发布',
    optimization: '优化',
    fix: '修复',
  };
  return labels[type];
}
</script>

<template>
  <div class="timeline-view">
    <div class="timeline-view__header">
      <div class="timeline-view__hero">
        <div class="timeline-view__icon">
          <AppIcon name="history" :size="48" />
        </div>
        <h1 class="timeline-view__title">WebSite TimeLine</h1>
        <p class="timeline-view__subtitle">记录开发时刻的点点滴滴</p>
      </div>
    </div>

    <div ref="timelineRef" class="timeline-container">
      <div class="timeline-line"></div>
      
      <div
        v-for="(event, index) in events"
        :key="event.id"
        class="timeline-item"
        :class="{ 'timeline-item--right': index % 2 === 1 }"
      >
        <div class="timeline-item__dot">
          <AppIcon :name="event.icon" :size="24" />
        </div>
        
        <Card class="timeline-item__card">
          <template #header>
            <div class="timeline-item__header">
              <Tag :severity="getTypeColor(event.type)" :value="getTypeLabel(event.type)" />
              <span class="timeline-item__date">{{ event.date }}</span>
            </div>
          </template>
          
          <template #title>
            <h3 class="timeline-item__title">{{ event.title }}</h3>
          </template>
          
          <template #content>
            <p class="timeline-item__description">{{ event.description }}</p>
          </template>
        </Card>
      </div>
    </div>

    <div class="timeline-view__footer">
      <div class="timeline-view__continue">
        <AppIcon name="arrow-down" :size="24" />
        <p>未完待续...</p>
      </div>
      <div class="timeline-view__ai-credit">
        <AppIcon name="sparkles" :size="16" />
        <span>本页面内容由 AI 辅助生成</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.timeline-view {
  min-height: 100vh;
  padding: var(--spacing-2xl) var(--spacing-xl) var(--spacing-4xl);
  background: linear-gradient(180deg, 
    rgba(var(--color-primary-rgb), 0.03) 0%,
    transparent 50%,
    rgba(var(--color-secondary-rgb), 0.03) 100%);
}

.timeline-view__header {
  max-width: 800px;
  margin: 0 auto var(--spacing-4xl);
  text-align: center;
}

.timeline-view__hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-lg);
  padding: var(--spacing-3xl) var(--spacing-xl);
}

.timeline-view__icon {
  width: 80px;
  height: 80px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  border-radius: 50%;
  box-shadow: 0 8px 24px rgba(var(--color-primary-rgb), 0.3);
  animation: float 3s ease-in-out infinite;
}

@keyframes float {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-10px); }
}

.timeline-view__icon i {
  font-size: 2.5rem;
  color: white;
}

.timeline-view__title {
  margin: 0;
  font-size: clamp(2rem, 5vw, 3rem);
  font-weight: var(--font-weight-bold);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.timeline-view__subtitle {
  margin: 0;
  font-size: var(--font-size-lg);
  color: var(--color-text-secondary);
  font-weight: var(--font-weight-medium);
}

.timeline-container {
  max-width: 1200px;
  margin: 0 auto;
  position: relative;
  padding: var(--spacing-2xl) 0;
}

.timeline-line {
  position: absolute;
  left: 50%;
  top: 0;
  bottom: 0;
  width: 4px;
  background: linear-gradient(180deg,
    transparent 0%,
    var(--color-primary) 10%,
    var(--color-primary) 90%,
    transparent 100%);
  transform: translateX(-50%);
  box-shadow: 0 0 20px rgba(var(--color-primary-rgb), 0.3);
}

.timeline-item {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 60px 1fr;
  gap: var(--spacing-xl);
  margin-bottom: var(--spacing-3xl);
}

.timeline-item__dot {
  position: relative;
  grid-column: 2;
  width: 60px;
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  border: 4px solid var(--color-surface);
  border-radius: 50%;
  z-index: 2;
  box-shadow: 0 4px 16px rgba(var(--color-primary-rgb), 0.4);
  transition: all var(--transition-normal);
  flex-shrink: 0;
}

.timeline-item__dot i {
  font-size: 1.5rem;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
}

.timeline-item:hover .timeline-item__dot {
  transform: scale(1.15);
  box-shadow: 0 8px 24px rgba(var(--color-primary-rgb), 0.6);
}

.timeline-item__card {
  grid-column: 1;
  transition: all var(--transition-normal);
}

.timeline-item--right .timeline-item__card {
  grid-column: 3;
}

.timeline-item__card:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-xl);
}

.timeline-item__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacing-xl) var(--spacing-2xl);
  background: var(--color-surface-2);
  border-radius: var(--radius-lg) var(--radius-lg) 0 0;
}

.timeline-item__date {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-tertiary);
  font-family: 'SF Mono', monospace;
}

.timeline-item__title {
  margin: 0;
  padding: 0 var(--spacing-2xl);
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-text);
  text-align: center;
}

.timeline-item__description {
  margin: 0;
  padding: 0 var(--spacing-2xl) var(--spacing-xl);
  font-size: var(--font-size-base);
  line-height: var(--line-height-relaxed);
  color: var(--color-text-secondary);
  text-align: center;
}

.timeline-view__footer {
  max-width: 800px;
  margin: var(--spacing-4xl) auto 0;
  text-align: center;
}

.timeline-view__continue {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-md);
  padding: var(--spacing-2xl);
  color: var(--color-text-tertiary);
  animation: pulse 2s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 0.5; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.05); }
}

.timeline-view__continue i {
  font-size: 2rem;
}

.timeline-view__continue p {
  margin: 0;
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-medium);
}

.timeline-view__ai-credit {
  margin-top: var(--spacing-3xl);
  padding-top: var(--spacing-xl);
  border-top: 1px solid rgba(var(--color-border-rgb), 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-xs);
  font-size: var(--font-size-sm);
  color: var(--color-text-tertiary);
  opacity: 0.7;
  transition: opacity var(--transition-normal);
}

.timeline-view__ai-credit:hover {
  opacity: 1;
}

.timeline-view__ai-credit i {
  font-size: 0.875rem;
  animation: sparkle 2s ease-in-out infinite;
}

@keyframes sparkle {
  0%, 100% { 
    opacity: 0.5;
    transform: scale(1);
  }
  50% { 
    opacity: 1;
    transform: scale(1.2);
  }
}

/* 响应式 */
@media (max-width: 768px) {
  .timeline-view {
    padding: var(--spacing-xl) var(--spacing-md) var(--spacing-3xl);
  }

  .timeline-line {
    left: 30px;
  }

  .timeline-item {
    grid-template-columns: 60px 1fr;
    gap: var(--spacing-lg);
  }

  .timeline-item__dot {
    grid-column: 1;
    width: 50px;
    height: 50px;
  }

  .timeline-item__card {
    grid-column: 2 !important;
  }

  .timeline-item__dot i {
    font-size: 1.2rem;
  }

  .timeline-item__header {
    padding: var(--spacing-md) var(--spacing-lg);
  }

  .timeline-item__title {
    padding: 0 var(--spacing-lg);
    font-size: var(--font-size-lg);
  }

  .timeline-item__description {
    padding: 0 var(--spacing-lg) var(--spacing-md);
    font-size: var(--font-size-sm);
  }

  .timeline-view__ai-credit {
    font-size: 0.75rem;
  }
}

/* 深色主题适配 */
.dark-theme .timeline-view {
  background: linear-gradient(180deg, 
    rgba(var(--color-primary-rgb), 0.05) 0%,
    transparent 50%,
    rgba(var(--color-secondary-rgb), 0.05) 100%);
}

.dark-theme .timeline-item__header {
  background: rgba(30, 35, 45, 0.8);
}

.dark-theme .timeline-item__dot {
  border-color: rgba(20, 25, 30, 0.9);
}
</style>
