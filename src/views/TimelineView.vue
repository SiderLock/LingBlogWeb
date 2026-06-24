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
    date: '2025-10-28',
    title: 'v0.0.1 - 网站 Demo 试运行',
    description: '完成网站初版开发，集成 Vue 3 + TypeScript + PrimeVue + GSAP，实现交互式设计体验。采用文件存储架构，支持 Markdown 内容创作。'
  },
  {
    id: 2,
    date: '2025-10-28',
    title: 'v0.1.0 - 富文本编辑器',
    description: '集成 Quill 富文本编辑器，升级文章编辑系统，支持图片插入、格式设置、字体样式、颜色选择、链接和视频嵌入等高级功能。'
  },
  {
    id: 3,
    date: '2025-10-28',
    title: 'v0.2.0 - 网站编年史',
    description: '创建时间线页面，记录网站发展历程。采用 GSAP ScrollTrigger 实现滚动动画，支持里程碑、功能、更新和发布四种事件类型。'
  },
  {
    id: 4,
    date: '2025-10-28',
    title: 'v0.3.0 - 背景切换优化',
    description: '实现双层背景交叉淡入淡出系统，解决多图片切换闪烁问题。采用 GSAP Timeline 控制过渡动画，1.5 秒平滑切换。'
  },
  {
    id: 5,
    date: '2025-10-28',
    title: 'v0.4.0 - 社交链接扩展',
    description: '扩展社交平台支持，新增 B站、微博、QQ、Email 等多个平台链接。优化管理界面，提供 8 个常用平台预设和智能添加对话框。'
  },
  {
    id: 6,
    date: '2025-10-28',
    title: 'v0.5.1 - 界面优化',
    description: '重构首页布局，移除侧边栏友链，统一底部展示。添加编年史入口卡片，优化导航体验。完善响应式设计，提升移动端显示效果。'
  },
  {
    id: 7,
    date: '2025-10-28',
    title: 'v0.7.0 - 博客管理增强',
    description: '新增文章发布/下架、删除功能，显示修改时间记录。优化操作按钮组布局，增强文章状态管理能力。'
  },
  {
    id: 8,
    date: '2025-10-28',
    title: 'v0.9.0 - 智能导航系统',
    description: '快捷导航支持标签搜索跳转，点击导航卡片自动跳转到博客列表并搜索对应标签。空状态优化，未找到内容时显示随机推荐。'
  },
  {
    id: 9,
    date: '2025-10-29',
    title: 'v1.0 - 网站正式上线',
    description: '性能与稳定性提升，网站正式挂载到云服务器。修复主界面按钮显示错位的问题。'
  },
  {
    id: 10,
    date: '2025-10-29',
    title: 'v1.1.0 - 网页结构总体优化',
    description: '对网站卡片内的 Icon 进行优化建立统一标准，提升整体视觉一致性。优化文字排布，解决文字距离边界过近造成的视觉不适感。'
  },
  {
    id: 11,
    date: '2025-10-29',
    title: 'v1.2.0 - 访客统计系统上线',
    description: '新增访客统计功能，记录网站访问数据。集成分析图表，展示访问量、独立访客等关键指标。'
  },
  {
    id: 12,
    date: '2025-10-29',
    title: 'v1.3.1 - 博客上传系统升级',
    description: '对文件存储路径及方式进行全面重构，优化了对图片上传的支持。'
  },
  {
    id: 13,
    date: '2025-10-29',
    title: 'v2.0 - 移动端适配',
    description: '为移动端适配，优化性能与稳定性，解决动画鬼畜的问题。'
  },
  {
    id: 14,
    date: '2025-10-31',
    title: 'v2.1.0 - 后台控制面板全面升级',
    description: '重构管理后台界面布局，采用更宽松的间距设计和现代化卡片排列。统一操作按钮样式，所有按钮采用渐变配色和悬停效果。'
  },
  {
    id: 15,
    date: '2025-10-31',
    title: 'v2.2.0 - 图片上传系统完整实现',
    description: '服务端集成 Multer 中间件，创建 /api/upload 接口，支持 10MB 以内图片上传。图片按年月自动分类存储。'
  },
  {
    id: 16,
    date: '2025-10-31',
    title: 'v2.3.0 - 「日照金山」主题色上线',
    description: '全站主题色升级，采用莫奈取色风格的「日照金山」配色方案。主色调改为温暖的金山橙（#f59e42），辅以晨曦粉、霞光紫和晨雾蓝。'
  },
  {
    id: 17,
    date: '2025-10-31',
    title: 'v2.4.0 - 图标系统全面升级',
    description: '完成从 PrimeIcons 到 Lucide Vue Next 的完整迁移。替换全站 160+ 图标，创建 AppIcon 统一图标组件，支持 160+ 现代化 SVG 图标。'
  },
  {
    id: 18,
    date: '2025-10-31',
    title: 'v2.5.0 - 写实羽毛 Logo 上线',
    description: '网站 Logo 全面升级为写实羽毛飘落效果。采用 SVG 贝塞尔曲线绘制超密集羽支，金色顶端与蓝色光晕渐变，羽干立体高光。'
  },
  {
    id: 19,
    date: '2025-11-07',
    title: 'v2.6.0 - Modern UI 组件库上线',
    description: '参考 uiverse.io 设计理念，创建现代化 UI 组件库。包含 ModernButton、ModernCard、ModernInput、ModernBadge、ModernLoader 等 7 个核心组件。'
  },
  {
    id: 20,
    date: '2025-11-07',
    title: 'v2.7.0 - 主题切换控件重构',
    description: '全新设计的主题切换开关，灵感来自 uiverse.io。白天模式展示蓝天白云与太阳，夜晚模式呈现星空与月亮。'
  },
  {
    id: 21,
    date: '2025-11-07',
    title: 'v2.8.0 - 主标题扫描线动画',
    description: '主页标题应用科技感扫描线特效，灵感源自 uiverse.io。红色渐变扫描线上下循环移动，配合模糊光晕和文字裁剪动画。'
  },
  {
    id: 22,
    date: '2025-11-10',
    title: 'v2.9.0 - UI/UX 诊断修复',
    description: '根据前端全维度诊断完成体验修复：修正移动端导航按钮定位，TimeLine 接入全站顶栏，补齐设计令牌别名，优化暗色模式可读性。'
  },
  {
    id: 23,
    date: '2025-11-12',
    title: 'v2.10.0 - 全站 UI/UX 诊断优化',
    description: '完成首轮全站视觉与体验诊断：精简主页、博客、阅读页和时间线动效，修复移动端导航抽屉定位，移除外部时间接口。'
  },
  {
    id: 24,
    date: '2025-11-20',
    title: 'v2.11.0 - 视觉系统与时间线再优化',
    description: '重做主页背景切换为预加载双层过渡，建立 Claude 风格标题、鸿蒙副标题与 MiSans 正文字体栈，优化毛玻璃与背景联动。'
  },
  {
    id: 25,
    date: '2025-11-30',
    title: 'v3.0.0 - 设计系统建立',
    description: '「日照金山」配色方案定稿，CSS 自定义属性系统（design-tokens.css），PrimeVue 4 Aura 主题集成，设计系统文档（DESIGN_SYSTEM.md）。'
  },
  {
    id: 26,
    date: '2025-12-02',
    title: 'v3.1.0 - 博客系统完善',
    description: '列表页支持搜索与标签筛选，详情页渲染 Markdown 正文，代码块增强（行号、复制按钮），阅读模式、字体大小与行间距调节。'
  },
  {
    id: 27,
    date: '2025-12-03',
    title: 'v3.2.0 - 智能主题系统',
    description: '深色/浅色/自动三种模式，自动模式根据北京时间智能切换（18:00-次日 6:00 为深色），深色模式下所有卡片、组件自动适配。'
  },
  {
    id: 28,
    date: '2025-12-10',
    title: 'v3.3.0 - Tab 导航重构',
    description: '底部 Tab 栏切换（Liquid Glass 效果），iOS 26 风格动态玻璃，卡片轮播器（CardCarousel），博客/友链改为轮播展示。'
  },
  {
    id: 29,
    date: '2026-06-18',
    title: 'v3.4.0 - Pyisland 动效借鉴',
    description: '分析 Pyisland 网页动效设计，提取 5 项借鉴技巧：三曲线缓动哲学，Hero 阶梯入场（4 级延迟），卡片光泽扫过，错时 transition，clamp() 流体字号。'
  },
  {
    id: 30,
    date: '2026-06-23',
    title: 'v4.0.0 - 黑胶唱片轨道切换',
    description: '15:85 左右分栏布局 + CSS Scroll Snap 原生吸附 + 5 轨道（Hero/个人信息/博客/友链/时间线），滚轮驱动物理级联旋转，Hero 标题 FLIP 飞行到顶栏，颜文字弹出效果。'
  },
  {
    id: 31,
    date: '2026-06-23',
    title: 'v4.1.0 - 友链微光胶囊',
    description: '终端式引导标识（> cd ~/friends_network），毛玻璃胶囊（blur(12px) + 1px 高光描边），双环引力头像，果冻悬浮 + 日照金山光影 + 箭头突进 + 聚光灯效应。'
  },
  {
    id: 32,
    date: '2026-06-24',
    title: 'v4.2.0 - 首页现代化重构',
    description: '动态琴弦（1px 基准线 + 120px 流光 + 颜文字伴随），极光背景（4 层 vw 光晕 + 20s 呼吸动画 + 噪点叠加），微缩日志卡片（终极毛玻璃 + Mac 终端控制台 + 阶梯式错落入场），View Transitions API 沉浸式转场。'
  },
  {
    id: 33,
    date: '2026-06-24',
    title: 'v4.3.0 - 灵动快捷舱 + 琴弦中枢',
    description: '右下角毛玻璃胶囊导航（颜文字生命体 + 果冻展开 + 聚光灯效应），琴弦中枢磁吸锚点（字符蜕变 + 流光碰撞点亮），ProfileBanner 改为终端风格个人资料卡。'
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
