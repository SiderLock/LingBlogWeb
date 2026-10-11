# 网站设计规范文档

## 🎨 设计系统概览

「日照金山」配色方案，灵感源自莫奈印象派风格。暖色调的金橙、珊瑚粉与薰衣草紫交织，营造温暖且富有艺术感的视觉体验。

> **v5.8.2 起的场景级分歧**：基础 token（`:root`）与暗色模式保持「日照金山」暖调；**浅色模式的主页场景**经「冷峻化」覆写为冷瓷灰底 + 去饱和钢青单色族（`design-tokens.css` 的「浅色模式 · 主页场景冷峻化」区块），博客等公共页浅色仍为暖调。本文以下描述以基础 token 为准，主页浅色的覆写值以 design-tokens.css 为准。

---

## 1. 色彩系统

### 主色调（Primary）— 金山橙
- **主色**: `#f59e42` — 日出时的暖金色
- **浅色变体**: `#ffb369`
- **深色变体**: `#e67e22`
- **RGB**: `245, 158, 66`
- **用途**: 主要按钮、链接、CTA、重点强调

### 辅助色（Secondary）— 晨曦粉
- **主色**: `#ff8a80` — 天边的柔和粉色
- **浅色变体**: `#ffb3a7`
- **深色变体**: `#ff6659`
- **RGB**: `255, 138, 128`
- **用途**: 渐变效果、装饰元素、次要强调

### 强调色（Accent）— 霞光紫
- **主色**: `#ce93d8` — 紫红色的云彩
- **浅色变体**: `#e1bee7`
- **深色变体**: `#ab47bc`
- **RGB**: `206, 147, 216`
- **用途**: 标签、渐变终点、装饰点缀

### 辅助色（Mint）— 天际蓝
- **主色**: `#81d4fa`
- **用途**: 少量点缀

### 背景色（亮色模式）
```
主背景: #fffcf8
次背景: #fff8f0
三级背景: #ffebdc
遮罩: rgba(255, 252, 248, 0.85)
```

### 背景色（暗色模式）
```
主背景: #1a1612
次背景: #241f1a
三级背景: #2e2822
遮罩: rgba(26, 22, 18, 0.88)
```

### 文字色
```
亮色模式: #3d2f28 (主) / #6b5447 (次) / #997964 (三级)
暗色模式: #ffffff (主) / #c0a88c (次) / #8a7560 (三级)
```

### 边框色
```
亮色模式: rgba(245, 158, 66, 0.2) (轻) / 0.35 (中) / 0.5 (重)
暗色模式: rgba(255, 179, 105, 0.15) (轻) / 0.25 (中) / 0.4 (重)
```

---

## 2. 间距系统

### 首页版心与阅读顺序

五轨共用 `HomeView` 的 `--home-content-width`：桌面最大 1240px，随滚动区留边；手机由轨道统一保留至少 20px 边距。欢迎页标题的横坐标、宽度和高度从实际标题槽测量，字体加载与内容尺寸变化后同步，长标题可换行。

欢迎页正文按问候、站题、入口阅读，签名和社交链接组成侧栏；档案先展示身份和主叙事。五轨诗行导语集中到共享顶栏，档案配置的高亮仍在导语内保留。手机工具栈采用横向一行，避免重复留边和标签占满首屏。

单篇博客以 65/35 分开封面与正文，标题和摘要不再压在图片上，「查看全部」降为页脚入口；多篇文章保留右侧预览，空列表仍保留栏目标题。友链按内容量排布：少量为题签与胶囊对读，多量沿用横向轨道，手机按纵向阅读顺序展开。

编年史终端连续展示跨月的最近记录；右栏最新条目按内容确定高度。小屏且高度不超过 800px 时，最新条目只展示标题与日期，把完整摘要留给编年史阅读页。

采用 8px 基础单位：

```
xs:  4px   — 极小间距（图标与文字间隔）
sm:  8px   — 小间距（元素内部间距）
md:  16px  — 中等间距（默认间距）
lg:  24px  — 大间距（组件间距）
xl:  32px  — 超大间距（区块间距）
2xl: 48px  — 模块级间距
3xl: 64px  — 页面区域间距
4xl: 96px  — 页面级大间距
```

使用 CSS 变量: `var(--spacing-md)`, `var(--spacing-xl)` 等。

---

## 3. 圆角系统

```
sm:   8px  — 小元素（标签、徽章）
md:   12px — 输入框、小卡片
lg:   16px — 标准卡片
xl:   24px — 大卡片、面板
full: 9999px — 完全圆角（按钮、胶囊标签）
```

---

## 4. 阴影系统

### 基础阴影（亮色模式）
```css
sm: 0 2px 8px rgba(245, 158, 66, 0.08)    — 轻微抬升
md: 0 4px 16px rgba(245, 158, 66, 0.15)   — 中等抬升
lg: 0 8px 24px rgba(245, 158, 66, 0.15)   — 明显抬升
xl: 0 12px 32px rgba(245, 158, 66, 0.25)  — 强烈抬升
```

### 悬停阴影
```css
hover-sm: 0 4px 12px rgba(...)
hover-md: 0 8px 20px rgba(...)
hover-lg: 0 12px 28px rgba(...)
```

元素悬停时阴影增强，配合向上移动 2-4px。

### 辉光阴影
```css
shadow-glow: 0 0 20px rgba(245, 158, 66, 0.3)
```

---

## 5. 字体系统

### 字体族
```css
主字体: Inter / HarmonyOS Sans SC / PingFang SC（正文与 UI）
展示衬线: Georgia → Palatino/Book Antiqua → 思源宋体/宋体系
         （--font-family-display-serif；Hero 主标题、弦上中枢、编年史与博客编辑性标题）
等宽字体: JetBrains Mono / Fira Code / Consolas / Monaco
```

### 字号标准
```
xs:   0.75rem (12px) — 辅助说明
sm:   0.875rem (14px) — 次要信息
base: 1rem (16px) — 正文（默认）
lg:   1.125rem (18px) — 大号正文
xl:   1.25rem (20px) — 小标题
2xl:  1.5rem (24px) — 中标题
3xl:  1.875rem (30px) — 大标题
4xl:  2.25rem (36px) — 特大标题
5xl:  3rem (48px) — 页面主标题
```

移动端自动缩小（768px 以下 base 降为 0.9rem，5xl 降为 2.5rem）。

### 字重
```
light:     300
normal:    400 — 正文
medium:    500 — 强调
semibold:  600 — 小标题
bold:      700 — 标题
extrabold: 800 — 主标题
```

### 行高
```
tight:   1.25 — 标题
normal:  1.5  — 默认
relaxed: 1.625 — 阅读
loose:   1.75 — 长文
```

---

## 6. 过渡动画

### 时长
```
fast:     0.15s ease
base:     0.25s ease-out
normal:   0.3s ease-out
slow:     0.45s ease-out
smooth:   0.35s cubic-bezier(0.4, 0, 0.2, 1)
```

### 缓动函数
```
ease-in:       cubic-bezier(0.4, 0, 1, 1)
ease-out:      cubic-bezier(0, 0, 0.2, 1)
ease-in-out:   cubic-bezier(0.4, 0, 0.2, 1)
ease-bounce:   cubic-bezier(0.68, -0.55, 0.265, 1.55)
ease-smooth:   cubic-bezier(0.25, 0.1, 0.25, 1)
ease-elastic:  cubic-bezier(0.68, -0.3, 0.265, 1.3)
```

### 常用动画
- **悬停**: 向上移动 2-4px + 阴影增强
- **淡入**: 透明度 0→1
- **上升淡入**: translateY(20-30px) + opacity 0→1
- **缩放淡入**: scale(0.95→1) + opacity 0→1

### 共享顶栏诗行分镜

以 `design-compare/poems.html` 的五句意象为参照，由共享顶栏内的 `PoemLead` 统一承接，保留五种有限分镜。欢迎为海面起字、轻翎回落和余波；档案为 90ms 敲字、浅角翻折和落字后的细金流光；博客为纸面洇墨、280ms 淡红划线和余香轻呼吸；友链为三灯错峰与拓扑连线；编年史为拨弦、叠字和书页合拢。博客独立页沿用博客分镜，编年史独立页沿用编年史分镜。

首页向顶栏发布当前轨道和到位状态，组件再检查自身可见性。开屏遮挡、恢复位置、跨轨掠过及目标轨未落定时不发起播放；语境切换或重新到位后可起拍。导语保持显示时每 15 秒重播诗句分镜，位置小字与编号保持静止；这是独立的重播计时，不要求开启标语轮播。分镜随实际文案长度安排尾声；自定义文案按「翎 / 报错 / 香 / 灯窗明 / 书」匹配意象，不把任意末字当作特殊字。

生产导语用随字号缩放的有限关键帧保留实验台节奏，纸面用两层静态渐变表现洇墨，文字不加模糊或扭曲滤镜。鼠标悬停在标语区、任一标语按钮获得键盘焦点、标签页转入后台、切页中、阅读对象尚未就绪、首页轨道未到位或手动沉浸时，轮播与重播暂停定时调度；标签页隐藏也暂停已在播放的分镜。减少动态效果时直接显示全文、隐藏装饰并禁用定时重播。动画层对辅助技术隐藏，定时重播不重复朗读播报；状态播报只响应手动切换与轮播开关。移动端保留各段实际时长，省去数据风，不受全局 0.8s 规则拉齐。不要再叠加整行入场动画。

### 按压 / 磁吸 / 成功微反馈
三拍触感：**抬起（hover）→ 按下（active）→ 弹回（release）**。按压走独立 `scale` 属性，与 hover 的 `transform` 位移、磁吸的 `translate` 正交叠加，互不覆盖。

| Token | 用途 | 典型挂点 |
|-------|------|---------|
| `--press-sink-soft` (0.982) | 大卡片轻压 | 博客卡、友链胶囊、编年史版本卡 |
| `--press-sink` (0.965) | 按钮/芯片 | 快捷导航、顶栏、复制按钮 |
| `--press-sink-deep` (0.945) | 主 CTA 硬按 | ModernButton |
| `--press-in` / `--press-out` | 按下 90ms / 弹回 220ms | 全站统一 |
| `--magnetic-strength` / `--magnetic-max` | 磁吸强度与位移上限 | 主 CTA（`useMagnetic`） |

约定：
- transition 列表需显式包含 `scale`（磁吸再加 `translate`），`:active` 里写 `scale: var(--press-sink*)` 并把 `transition-duration` 压到 `--press-in`。
- 磁吸只挂「主出口」（Hero 快捷芯片、查看全部、了解更多），JS 侧 `useMagnetic` 只写 `--mag-x/--mag-y`，桌面 fine-pointer 且非 reduced-motion 才生效。
- 成功微反馈用一次性类 `micro-success`（0.42s 弹一下 + 轻微提亮），挂在复制成功、主题切换等完成态；不要用 transition 做成功动画。

### 2.5D 倾斜 / 封面视差（D）
主出口大卡可捏：指针靠边时卡片轻微倾斜，封面反向漂移出景深。

| Token | 默认 | 用途 |
|-------|------|------|
| `--tilt-max` / `--tilt-soft` | 6deg / 3deg | 大卡 / 列表堆叠卡最大倾角 |
| `--tilt-perspective` | 900px | 透视距离 |
| `--tilt-return` | 0.45s | 离开弹回 |
| `--parallax-max` / `--parallax-light` | 10px / 6px | 封面位移上限 |
| `--parallax-depth` | 0.12 | 位移 = 指针偏移 × depth（反向） |

约定：
- 倾斜与 hover 抬升共用一条 `transform` 管线（`.tilt-card` 消费 `--tilt-rx/ry` + `--lift-y` + `--hover-scale`），按压 `scale`、磁吸 `translate` 仍独立。
- 封面视差挂在封面层（`data-tilt-parallax` + `.tilt-parallax` 或 `background-position`），与卡片 transform 分离。
- 挂点：首页 `blog-featured`（6° + 10px 视差）、`blog-stack-item`（3° 无封面）、博客列表卡（仅 6px 封面视差）。编年史卡、友链胶囊、正文不挂——易晕、易和现有悬浮打架。
- `focus-visible` 时倾角归零（键盘不被歪卡干扰）；触屏 / reduced-motion 整段关闭。
- 有 tilt 的卡不再挂 `sheen-sweep`（沿用悬停光效互斥）。

---

## 7. 组件设计标准

### 共享导语顶栏

- **适用范围**：首页五轨、博客列表与文章、编年史总览与版本详情共用 `SiteTopBar` / `TopbarMessage`。后台与登录沿用既有导航。色彩继续服从场景：首页浅色为冷瓷·钢青，博客与编年史浅色为暖瓷，暗色为深棕与暖金。
- **两行层级**：上行默认显示当前导语，下行显示当前位置与轨道编号或「列表 / 阅读 / 总览 / 详情」。诗句沿用展示衬线，欢迎标语使用 UI 字体，位置小字为辅助层级；长主句与阅读对象名称省略显示，完整位置保留在按钮的可访问名称和提示中。重播只作用于上行诗句。
- **手动切换**：点击主句，在导语与原 `config.siteTitle` 欢迎标语之间切换，并停止可选轮播。左侧星号按钮可开启或暂停轮播，开启后导语停留 8 秒、欢迎标语停留 5 秒。新语境默认回到导语；空导语直接显示欢迎标语，并禁用主句切换及轮播按钮。
- **语境来源**：首页发布当前轨道与到位状态；文章视图发布实际标题、加载中或错误状态；编年史视图发布当前版本号、未发布改动或总览、加载状态。顶栏复用页面文案、文章和编年史原数据源，经 `stores/topbar.ts` 与 `utils/topbarMessage.ts` 解析，不另发内容请求；加载与错误时的定位文案由视图状态决定。
- **交互目标**：主句与星号各为独立、可键盘聚焦的按钮，具有明确焦点轮廓。星号目标桌面宽 28px、手机宽 24px，高度至少 44px，满足至少 24px 的目标尺寸安排；这些尺寸仅约束本顶栏控件。
- **手机让位**：≤768px 的公开顶栏距顶部 `8px + env(safe-area-inset-top)`，框高 54px。对应内容顶距：首页 Hero、博客详情、编年史为 `74px + env(safe-area-inset-top)`，博客列表为 `78px + env(safe-area-inset-top)`，其余首页轨为 `86px + env(safe-area-inset-top)`。这些值属于各页面与顶栏的几何配合，修改顶栏高度时需同步核对。
- **显示控制**：主题与音乐控件保留，手机隐藏原顶栏专注按钮。正文悬停自动进入的阅读沉浸保留顶栏；用户手动进入沉浸时，顶栏框架隐藏并设置 `inert`，退出提示和 Esc 保持可用。
- **演示入口**：`design-compare/topbar-poems.html` 识别到正式顶栏后，切换与轮播操作直接调用正式主句按钮和星号按钮，并隐藏「查看原版」对照按钮。

### 卡片
- **背景**: 毛玻璃效果（`backdrop-filter: blur(12px)` + 半透明背景）
- **圆角**: 16px
- **阴影**: `var(--shadow-sm)` → 悬停 `var(--shadow-hover-md)`
- **内边距**: 32px（桌面）/ 24px（移动）
- **悬停**: 向上移动 2-4px + 阴影增强
- **边框高光**: `inset 0 1px 0 rgba(255,255,255,0.5)`
- **悬停光效互斥**: 同一元素的 hover 只保留 `spotlight-card`（鼠标跟随聚光）或 `sheen-sweep`（扫光）之一，禁止双挂。列表类、需要鼠标跟踪位置的卡片优先 spotlight；纯扫光反馈（上下篇、相关文章等固定热区）用 sheen。
- **卡片封面图**: 一律 `<img object-fit:cover>`（不用 `background-image`），`object-position: center 32%`（主体偏上）；加载淡入 `opacity 0→1` + 轻微 `scale 1.04→1`，失败退回渐变占位；加载中用微光扫过而非空洞。头像类用 `center 28%`。

### Mermaid 图表交互
- 正文图表点击/回车打开 `MermaidLightbox`：滚轮/**双指捏合**/按钮缩放（指针锚定）、拖拽平移、点选节点高亮（再点取消）、`0` 重置、`Esc` 关闭。
- **不做节点物理拖拽**：mermaid 布局时连线路径已写死，挪节点会立刻扯断边。
- 克隆 SVG 进放大层，正文原图不动；图表卡 `data-cursor-label="缩放"` + `cursor: zoom-in`。
- **触屏**：横滑图表滚动层后不误开预览（按下位移 >8px 判为滑动）；`hover:none` 时卡片右上角常驻「缩放」徽标；放大层工具按钮 44×44。

### 按钮（PrimeVue Button）
- **圆角**: 通过全局覆写统一为胶囊形（`border-radius: 9999px`）
- **悬停**: 向上移动 2px + 阴影增强

### 输入框（PrimeVue InputText）
- **高度**: 48px
- **圆角**: 12px
- **聚焦**: 边框变色 + 光晕效果

### 标签（PrimeVue Tag / Chip）
- **圆角**: 完全圆角
- **内边距**: 4px 16px

---

## 8. 响应式断点

```
sm:  640px
md:  768px  — 主要移动端断点
lg:  960px  — 平板
xl:  1024px
2xl: 1280px
3xl: 1536px
```

### 容器最大宽度
```
sm:  640px
md:  768px
lg:  1024px
xl:  1180px — 主要内容宽度
2xl: 1400px
```

---

## 9. 毛玻璃效果

**桌面端**核心视觉风格，由 `src/styles/design-tokens.css` 的玻璃令牌驱动（勿写死数值）：

```css
background: var(--glass-bg);                            /* rgba(255,255,255,0.52) */
backdrop-filter: blur(var(--glass-blur))                /* 18px */
                 saturate(var(--glass-saturation))      /* 172% */
                 brightness(var(--glass-brightness));   /* 1.05 */
border: 1px solid var(--glass-border);                  /* 顶部高光 */
```

**移动端不做毛玻璃。** `src/styles/main.css` 的「移动端 GPU 预算层」在 `@media (max-width: 768px)` 下以
`*, *::before, *::after { backdrop-filter: none !important }` 全站关停，玻璃改用高不透明度表面**等效表达**
——不是降级设计，是换一种更便宜的画法。原因是大面积实时模糊要逐帧重采样背景，移动 GPU 上代价过高。

> 排查提示：`main.css` 与 `design-tokens.css` 的移动端媒体查询里各有一条
> `body #app .card { backdrop-filter: blur(16px) … }`。该规则**在移动端不生效**——预算层带 `!important`，
> 按 CSS 级联规则胜过这条无 `!important` 的高特异性规则。看到它们不要以为移动端有毛玻璃，
> 也不要为了"恢复"它去动预算层。

---

## 10. 暗色模式

- 切换方式：`data-theme="dark"` 属性 + `.dark-theme` class 同时作用于 `<html>`
- 自动模式：北京时间 18:00-06:00 自动切换暗色
- 持久化：`localStorage` 存储用户偏好
- 色温：暗色模式保持暖色调（深棕底 + 暖金强调），非冷灰色

---

## 11. 可访问性

- `prefers-reduced-motion` 媒体查询：禁用动画
- 颜色对比度 ≥ 4.5:1（文字）
- 交互元素可键盘访问
- 语义化 HTML

---

## 12. 使用指南

### 引入
```ts
import '@/styles/design-tokens.css';
import '@/styles/main.css';
```

### 使用 CSS 变量
```css
.my-element {
  color: var(--color-primary);
  padding: var(--spacing-md);
  border-radius: var(--radius-lg);
  transition: all var(--transition-base);
  box-shadow: var(--shadow-sm);
}
```

### 暗色模式
```css
/* 不要使用 .dark-mode，使用以下选择器 */
[data-theme="dark"] .my-element {
  background: var(--color-bg-secondary);
}
```

### 响应式
```css
@media (max-width: 768px) {
  .container {
    padding: var(--spacing-md);
  }
}
```

---

## 13. Git-Branch 时间线设计

### 分支颜色系统

```
hotfix:   #ff5f57  — 修复分支（红色）
refactor: #febc2e  — 重构分支（黄色）
design:   #c45eff  — 设计分支（紫色）
main:     #28c840  — 主分支（绿色）
```

### 背景色（半透明）

```
hotfix:   rgba(255, 95, 87, 0.1)
refactor: rgba(254, 188, 46, 0.1)
design:   rgba(196, 94, 255, 0.1)
main:     rgba(40, 200, 64, 0.1)
```

### Commit 节点

```
尺寸: 18px × 18px
边框: 2px solid [分支颜色]
内部: 6px × 6px 圆点（悬停时显示）
悬停: scale(1.4) + 发光阴影
```

### 轴线

```
宽度: 2px
颜色: rgba(255, 255, 255, 0.06)
间距: 24px（commit-item 之间）
```

### 毛玻璃卡片

```
背景: rgba(255, 255, 255, 0.02)
边框: 1px solid rgba(255, 255, 255, 0.04)
圆角: 16px
内边距: 24px
悬停: 背景提亮 + 边框变日照金山色 + 右移 6px
```

### 字体

```
标题: JetBrains Mono, monospace
正文: 系统默认字体
hash: #f59e42（日照金山主色）
日期: rgba(255, 255, 255, 0.4)
```

---

**版本**: 2.2.0
**最后更新**: 2026-09-20
**配色方案**: 日照金山（浅色主页冷瓷·钢青）；主题名：弦迹 / StringTrace
