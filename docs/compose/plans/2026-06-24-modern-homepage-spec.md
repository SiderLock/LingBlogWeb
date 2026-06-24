# 首页现代化重构 Spec

> **日期**：2026-06-24
> **状态**：已确认，开始实施
> **来源**：用户提供完整需求说明书

## 核心变更

1. **左 15% : 右 85% 非对称布局** — 左侧 fixed 动态琴弦，右侧 scroll-snap 5 轨道
2. **流体极光背景** — 纯 CSS radial-gradient + blur(60-80px) + 20s 呼吸动画 + 噪点叠加，移除背景图轮播
3. **动态琴弦 (Kinetic String)** — 替代黑胶唱片，1px 基准线 + 120px 流光 + 颜文字伴随
4. **飞行标题 FLIP** — JS 数学插值，scale 1→0.4 + translate 左上 + 85% 时 opacity→0 + 顶栏淡入
5. **微缩日志卡片 (Mini-Changelog)** — 终极毛玻璃 + Mac 终端控制台 + 阶梯式错落入场
6. **View Transitions API** — 卡片膨胀铺满全屏转场到 TimelineView，恢复 /timeline 路由
7. **全局果冻贝塞尔** — `cubic-bezier(0.34, 1.56, 0.64, 1)` 替代所有 ease/linear

## 文件变更

| 文件 | 操作 |
|---|---|
| `src/views/HomeView.vue` | 重写：15:85 布局 + 极光背景 + 琴弦 + 飞行标题 + 微缩日志卡片 |
| `src/components/home/VinylDisc.vue` | 删除（被 KineticString 替代） |
| `src/components/home/KineticString.vue` | 新建：动态琴弦组件 |
| `src/components/home/MiniChangelog.vue` | 新建：微缩日志卡片组件 |
| `src/composables/useVinylScroll.ts` | 重写：useScroll 物理映射 |
| `src/views/TimelineView.vue` | 新建：恢复时间线页面，带 view-transition-name |
| `src/router/index.ts` | 修改：恢复 /timeline 路由 |
| `src/styles/design-tokens.css` | 修改：添加 --ease-jelly 变量 |
