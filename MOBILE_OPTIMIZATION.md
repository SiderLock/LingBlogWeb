# 移动端优化总结

## 优化内容

### 1. 基础响应式优化
- ✅ 在 `design-tokens.css` 中添加移动端专用的字体、间距、圆角变量（768px 断点）
- ✅ 统一设置移动端动画持续时间为 0.3s/0.8s，避免过快鬼畜
- ✅ 移动端禁用复杂的伪元素动画效果（`display: none`）
- ✅ 移动端卡片通过 `body #app .card` 提升权重，避免使用 `!important`
- ✅ `prefers-reduced-motion` 媒体查询：动画/过渡 duration 设为 0.01ms，完全关闭

### 2. SplashScreen 优化
- ✅ 缩小移动端 Logo 和文字大小
- ✅ 减少粒子数量和复杂度
- ✅ 隐藏多余粒子以减少性能开销，简化背景动画
- ✅ `prefers-reduced-motion` 检测：直接跳过开屏动画序列

### 3. 首页整屏轨道滚动优化
- ✅ `snap-section` 在移动端改为 `min-height: 100dvh` 允许内容超出滚动（CSS scroll-snap 已由 Lenis + JS 吸附取代）
- ✅ 移动端 Hero 居中，Profile 卡片置顶，其余轨道居中
- ✅ 移动端 `.modern-wrapper` 去掉玻璃表面（`padding: 0` / 无边框 / 无背景 / 无 `backdrop-filter`），内容直接落在场景底上
- ✅ 编年史 Bento Matrix 移动端单列堆叠，关闭毛玻璃避免 GPU 合成卡顿
- ✅ 移动端极光背景降级：模糊半径减半（80px → 40px），隐藏 3/4 号光晕球
- ✅ 移动端视口高度使用 `100dvh` + `--vh-unit` CSS 变量兜底 `100vh`，修复 Safari 地址栏跳动

### 4. 滚动驱动动画（useScrollDrivenStyle）
> ⚠️ 历史记录：`useScrollDrivenStyle` 已随滚动体系迁移（Lenis + KineticString）移除，
> 飞行标题现由场景切换编排接管。以下为此前方案的优化记录。
- ✅ 通过原生 DOM 操作传递滚动位置，绕过 Vue 响应式系统，避免每帧 VNode diff
- ✅ 飞行标题的 scale / translateY / opacity / letterSpacing 全部直接设置原生 style
- ✅ 飞行毛玻璃底座的 width / height / borderRadius / rotate 同理

### 5. 动画触发优化（useAnimationObserver）
- ✅ 使用 IntersectionObserver 监听 `.snap-section` 进入/离开视口
- ✅ 自动添加/移除 `.animation-paused` 类，暂停/恢复 `[data-animate]` 元素的动画
- ✅ 移动端同样生效，减少不可见区域的动画损耗

### 6. 光标追踪优化
- ✅ 移动端通过 `window.matchMedia('(hover: hover) and (pointer: fine)')` 检测，跳过光标追踪
- ✅ CustomCursor 组件仅在桌面端注册 mousemove 事件
- ✅ spotlight-card 的 `handleBentoSpotlight` 对不支持 hover 的设备直接 return

### 7. View Transition API
- ✅ `navigateWithTransition` 使用 `await router.push` + `nextTick` 修复转场截断问题

### 8. LocalStorage 解析健壮化
- ✅ Splash 冷却时间检查使用 `Number.isFinite` 防止非法值导致白屏

### 9. 顶栏与飞行标题
- ✅ SiteTopBar 桌面端为毛玻璃灵动胶囊（`glass-pill-nav`）
- ✅ 滚动超过 50% 轨道时通过 `showTopBar` computed 属性控制淡入/淡出
- ✅ Hero 标题从屏幕中心 FLIP 飞行到顶栏位置并缩小，回滚时反向飞回

### 10. 导航栏优化
- ✅ 移动端使用 `mobile-actions` 浮动操作按钮组（44px 触控热区）
- ✅ 按钮包括：返回（详情页）、首页、主题切换、汉堡菜单
- ✅ 点击汉堡菜单展开 `mobile-nav-drawer` 底部抽屉（博客/编年史/静音切换）
- ✅ 每日首次访问移动端弹出 `MobileWarningDialog` 提示（1 小时间隔）
- ✅ FloatingNavPod 灵动快捷舱在移动端隐藏（`display: none`）

### 11. 博客列表优化
- ✅ 单列布局（`grid-template-columns: 1fr`）
- ✅ 搜索框全宽显示，标题字体缩小
- ✅ 卡片内边距调整，禁用复杂 hover 效果

### 12. 博客详情页优化
- ✅ 调整标题和正文字体大小层级
- ✅ 代码块支持横向滚动，图片自适应宽度
- ✅ 简化装饰性伪元素，`ReadingPod` 阅读进度条适配安全区域
- ✅ Mermaid 图表深色模式提示（仅桌面端显示）

### 13. 音效系统（useSound）
> ⚠️ 历史记录：Howler 音效系统已整体移除（依赖仍在 package.json 中，属待清理的死依赖），
> 音乐体验由 v5.7 起的音乐播放器系统承接。以下为已移除方案的记录。
- ✅ 全局音效通过 Howler.js 管理
- ✅ 移动端首页轨道切换音效 `trackSwitch` 正常触发
- ✅ SiteTopBar 静音切换按钮在移动端和桌面端均可操作

### 14. 管理后台优化
- ✅ 表格支持横向滚动，操作按钮垂直堆叠
- ✅ Tab 标签自适应换行，表单单列布局
- ✅ 统计卡片垂直排列

## 断点设置

```css
/* 移动端 */
@media (max-width: 768px) { }

/* 平板/小屏笔记本 */
@media (max-width: 960px) { }

/* 桌面端 */
@media (min-width: 769px) { }
```

## 首页轨道的移动端体验

首页是**整屏轨道切换**（旧版的黑胶唱片左右分栏已下线）。移动端处理如下：

- **滚动列**：`.scroll-container` 桌面端 `right: 0; width: 86%`，移动端改为 `width: 100%`；5 个轨道 + 1 个克隆 Hero 轨道用于无限循环回弹。
- **弦线与中枢**：`KineticString` 桌面端是 `left: 8%` 的 1px 竖线 + 轨道中枢；移动端中枢 `display: none`，整条弦退化为**顶部 2px 横向进度条**（宽度按 `--track-progress` 走）。
- **离散轨道吸附**：CSS scroll-snap 已移除，由 Lenis + JS 吸附逻辑接管（`useLenis` / `useKineticScroll`）。
- **触摸驱动**：`useKineticScroll` 接管竖向手势（轴向锁定 + 轻弹速度判定），横向平移与捏合缩放交还浏览器（`touch-action: pan-x pinch-zoom`）。
- **果冻回弹**：到达最后一轨后继续滑动触发弹性回顶，移动端阈值更灵敏（33% 额外滚动即可触发）。
- **无限循环**：底部追加克隆 Hero 轨道，触底时 `lenis.scrollTo(0)` 平滑回弹。
- **URL hash 同步**：轨道切换时更新 `location.hash`（150ms 防抖）。刷新可恢复，但 hash **只在首次导航时生效**——同一文档内改 hash 不会触发恢复。

## 移动端安全区域

- 底部安全区域：`padding-bottom: calc(80px + env(safe-area-inset-bottom))`
- 视口高度变量 `--vh-unit`：
  - Fallback: `100vh`（旧设备）
  - 升级: `@supports (height: 100dvh)` 时使用 `100dvh`
  - 应用于 `.home-layout`、`.snap-section`、`.scroll-container`
- `ReadingPod` 阅读进度条底部间距同样适配安全区域

## 性能优化

1. **动画性能**
   - 使用 `transform: translate3d()` 和 `will-change` 开启硬件加速
   - 移动端禁用复杂的伪元素动画
   - 统一缓动曲线：4 条标准曲线（`--ease-out-expo`、`--ease-spring`、`--ease-jelly`、`--ease-standard`）

2. **滚动性能**
   - 滚动进度以 ref 本体传入消费方（如 KineticString），模板不再逐帧读取滚动值
   - 背景图片 `background-attachment: scroll`
   - `dvh` 单位代替 `vh`，避免 Safari 地址栏收缩时布局抖动
   - 移动端禁用 `backdrop-filter`，使用 `bg-glass-strong` 纯色透明背景

3. **渲染优化**
   - 减少 DOM 元素（隐藏装饰性极光球、粒子）
   - 简化 CSS 选择器（`body #app` 权重模式替代 `!important`）
   - `backface-visibility: hidden` 优化 3D 变换
   - IntersectionObserver 暂停不可视区域的动画
   - 光标 hover 检测：`@media (hover: hover) and (pointer: fine)` 防止移动端粘滞

4. **CSS 架构优化**
   - 统一缓动曲线：移除零散自定义贝塞尔，收敛到 4 条设计令牌曲线
   - 权重规范化：用 `body #app` 上下文选择器替代 `!important`
   - View Transition API 修复：`await router.push` + `nextTick` 避免截断
   - LocalStorage 解析健壮化：`Number.isFinite` 校验过滤非法值

## 测试建议

1. 在 Chrome DevTools 中使用不同设备模拟器测试
2. 实际移动设备测试触摸滑动手势切换轨道
3. 验证唱片旋转与滚动进度 1:1 映射
4. 测试顶栏/飞行标题在离开 Hero 轨道时的淡入效果
5. 验证果冻回弹触发阈值（移动端 33% 额外滚动量）
6. 确认移动端导航抽屉（mobile-nav-drawer）正常打开/关闭
7. 验证极光背景降级（移动端模糊减半、隐藏部分球体）
8. 检查安全区域 `env(safe-area-inset-bottom)` 是否生效
9. 验证 `--vh-unit` 在 Safari 地址栏收缩时不会跳变
10. 测试 `prefers-reduced-motion` 下所有动画关闭

## 已知问题

- 暂无已知问题

## 后续优化建议

1. 图片懒加载（博客封面、头像等）
2. PWA 支持（离线访问 + Service Worker）
3. 虚拟滚动优化长列表性能（时间线页面条目较多时）
4. 添加骨架屏优化加载体验
