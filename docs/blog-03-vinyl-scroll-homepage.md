# 黑胶唱片首页：CSS Scroll Snap + 滚动驱动动画

> **历史注记（2026-08-30）**：本文记录的是 scroll-snap 时期的实现方案。现实现已迁移至
> Lenis 物理滚动 + JS 离散轨道吸附（`useLenis.ts` / `useKineticScroll.ts`），CSS scroll-snap
> 已移除。本文保留作为方案演进的历史记录，当前实现细节以 AGENTS.md 首页结构章节为准。

> 如何用原生 CSS Scroll Snap + @vueuse/core 的 useScroll 实现一个「唱片随滚动旋转」的交互式首页。

## 设计构想

传统个人主页的首页就是一张大图 + 标题 + 按钮。我想做点不一样的：

- **左右分栏**：左边是一个巨大的黑胶唱片，右边是内容
- **滚动驱动**：滚动时唱片同步旋转，像在放音乐
- **轨道切换**：5 个轨道（欢迎、个人信息、博客、友链、时间线），吸附切换
- **无限循环**：滚到底部自动回弹到顶部
- **标题飞行**：离开第一个轨道时，Hero 标题飞到顶栏位置

## 布局结构

```
┌─────────────────────────────────────────┐
│  左栏 35%        │  右栏 65%            │
│                  │                       │
│  ████ 唱片 ██   │  [轨道 0: Hero]       │
│  ████ 旋转 ██   │  [轨道 1: 个人信息]   │
│  ████ 固定 ██   │  [轨道 2: 博客预览]   │
│                  │  [轨道 3: 友链]       │
│  position: fixed │  [轨道 4: 时间线]     │
│  left: 0         │  [克隆 Hero（循环）]  │
│  140vh 通天      │  scroll-snap: y       │
└─────────────────────────────────────────┘
```

唱片是 `position: fixed; left: 0`，尺寸 `140vh`（通天彻地），只露出右半圆。右栏是可滚动的内容区，每个轨道 `100vh`。

## 滚动驱动：useVinylScroll

```typescript
import { useScroll, useWindowSize } from '@vueuse/core';
import { TRACKS } from '../data/tracks';

export function useVinylScroll() {
  const scrollContainer = ref<HTMLElement | null>(null);
  const currentTrackIndex = ref(0);

  const { y } = useScroll(scrollContainer);
  const { height: windowHeight } = useWindowSize();

  // 滚动进度 0~1
  const scrollProgress = computed(() => {
    if (!scrollContainer.value) return 0;
    const maxScroll = scrollContainer.value.scrollHeight - scrollContainer.value.clientHeight;
    if (maxScroll <= 0) return 0;
    return scrollContainer.value.scrollTop / maxScroll;
  });

  // 当前轨道 = 滚动距离 / 视口高度（四舍五入）
  watch(y, (newY) => {
    if (!windowHeight.value) return;
    currentTrackIndex.value = Math.round(newY / windowHeight.value);
  });

  return { scrollContainer, currentTrackIndex, scrollProgress, ... };
}
```

核心思路：`useScroll` 监听右栏滚动，计算出 `currentTrackIndex`（当前轨道索引），再映射到唱片的旋转角度。

## 唱片旋转

唱片旋转通过 CSS 变量驱动，不需要 JS 操作 DOM：

```javascript
// 在组件中
const rotation = computed(() => scrollProgress.value * 288);
// 288° = 5 个轨道 × 57.6°，让唱片一整圈多一点
```

```css
.vinyl-disc {
  transform: rotate(var(--vinyl-rotation));
  transition: transform 0.1s linear;
}
```

`--vinyl-rotation` 由 `useVinylScroll` 每帧更新。唱片旋转和滚动进度 1:1 映射——手停唱片停。

## 轨道配置

轨道数据集中管理，包含颜文字和主题色：

```typescript
export const TRACKS = [
  { id: 0, title: '欢迎',     slug: 'welcome',   kaomoji: '(｡･ω･｡)',  accentColor: 'var(--color-primary)' },
  { id: 1, title: '个人信息',  slug: 'profile',   kaomoji: '(´・ω・`)', accentColor: 'var(--color-secondary)' },
  { id: 2, title: '博客',     slug: 'blog',      kaomoji: '(￣▽￣)',    accentColor: 'var(--color-accent)' },
  { id: 3, title: '友链',     slug: 'friends',   kaomoji: '(＾▽＾)',   accentColor: 'var(--color-mint)' },
  { id: 4, title: '编年史',   slug: 'chronicle', kaomoji: '(｡•̀ᴗ-)✧', accentColor: 'var(--color-primary-light)' },
];
```

## URL Hash 同步

轨道切换时同步 URL hash，支持直接链接到某个轨道：

```javascript
watch(currentTrackIndex, (idx) => {
  if (isRestoring) return;
  const slug = TRACKS[idx]?.slug;
  if (!slug) return;
  // debounce 避免快速滚动时频繁写入
  hashTimer = window.setTimeout(() => {
    window.location.replace(`#${slug}`);
  }, 150);
});
```

打开页面时从 hash 恢复轨道：

```javascript
function restoreFromHash() {
  const hash = window.location.hash.replace('#', '');
  const idx = TRACKS.findIndex(t => t.slug === hash);
  if (idx >= 0) {
    isRestoring = true;
    scrollContainer.value.scrollTo({
      top: idx * windowHeight.value,
      behavior: 'instant'
    });
    requestAnimationFrame(() => { isRestoring = false; });
  }
}
```

`isRestoring` 标志防止恢复时触发 hash 写入，造成循环。

## 无限循环

底部追加一个克隆的 Hero 轨道，触底时平滑回弹：

```javascript
// 检测触底
if (currentTrackIndex === TRACKS.length) {
  // 到达克隆轨道，延迟回弹
  setTimeout(() => {
    scrollContainer.scrollTo({ top: 0, behavior: 'smooth' });
  }, 300);
}
```

视觉上像是「滚到头了又重新开始」，实际是平滑回到顶部。

## 颜文字弹出

轨道切换时弹出颜文字动画（`KaomojiPop` 组件）：

- 颜文字从轨道配置的 `kaomoji` 字段读取
- 切换时从中心弹出 + 缩放动画
- 唱片中心的标签反向旋转，保持文字始终正向

## 标题 FLIP 飞行

离开轨道 0 时，Hero 标题从屏幕中心飞到顶栏位置（FLIP 动画）：

1. **First**：记录标题当前位置（中心大字）
2. **Last**：标题移动到顶栏位置（小字）
3. **Invert**：计算位移差，用 transform 补偿回原位
4. **Play**：移除 transform，触发过渡动画

```javascript
// 简化版
const firstRect = titleEl.getBoundingClientRect();
// 更新到顶栏位置
topBarTitle.style.opacity = '1';
const lastRect = titleEl.getBoundingClientRect();
const dx = firstRect.left - lastRect.left;
const dy = firstRect.top - lastRect.top;
const scale = firstRect.width / lastRect.width;

titleEl.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
requestAnimationFrame(() => {
  titleEl.style.transition = 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)';
  titleEl.style.transform = '';
});
```

## 移动端适配

移动端完全重构：
- 唱片隐藏（屏幕太小）
- 轨道改为纵向流式排列
- Scroll Snap 保留但吸附力度减弱
- 标题单行显示，去掉「的」字
- 各轨道内容量减少（终端 3 条 → 博客 2 篇 → 友链 3 个）

## 总结

用 CSS Scroll Snap + @vueuse/core 的 useScroll 可以做出非常顺滑的滚动驱动交互，不需要 GSAP 或 Framer Motion。关键经验：

1. **滚动进度 1:1 映射**——唱片旋转 = 滚动百分比 × 角度
2. **URL hash 双向同步**——`isRestoring` 防循环
3. **无限循环用克隆 + 回弹**——不要用虚拟滚动，直接 append 克隆节点
4. **FLIP 动画纯 JS 实现**——First/Last/Invert/Play 四步
5. **移动端完全重构**——不要用媒体查询硬套桌面端布局
