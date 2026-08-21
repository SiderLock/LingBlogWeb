# 编年史设计范式（Timeline Paradigm v1）

> 适用范围：`/timeline` 页（ClassicTimelineBoard / TimelineEventDetail）、首页编年史预览卡（HomeChroniclePreview）、后台编年史编辑器的展示预览。任何新增的编年史展示面都必须遵循本范式。

编年史不是通用时间轴组件，而是**仓库档案（Repository Archive）**：整个页面的隐喻、字体、颜色都从 git 语义推导。以下五条是范式的不可变部分。

---

## 1. 双层叙事原则

每条记录都是两层结构，顺序固定：

```
[机器行]  TYPE 徽章 · hash · branch · version · 日期     ← mono，机器语言
[人话层]  标题（serif 700）                              ← 人话：发生了什么
          描述（正文灰，≤80ch）                           ← 人话：怎么做的
```

- **机器行**永远在标题上方，全部使用 `--font-family-mono`，字号 .72rem。
- **标题**用 `--font-family-display-serif`，1.12rem/700——"人话"层与全站标题语言一致。
- 两者颜色对比必须 ≥ 一个层级：机器行 muted/类型色，标题 text-main。

## 2. 类型色板（唯一色彩语义来源）

事件类型决定颜色，颜色只允许出现在**四处**：轴节点、卡片左缘条、类型徽章、hash。超出即"彩旗化"，禁止。

| 类型 | branch | 色相 | 语义 |
|---|---|---|---|
| feature | feature | 绿 `#28c840` | 新能力 |
| fix | hotfix | 红 `#ff5f57` | 修复 |
| perf | perf | 青 `#20c9a6` | 性能 |
| refactor / optimization | refactor | 黄 `#febc2e` | 重构/优化 |
| update | main | 蓝 `#58a6ff` | 内容更新 |
| launch | release | 紫 `#c45eff` | 发布 |
| milestone | milestone | 橙 `#f59e42` | 里程碑 |

色值源自 GitHub commit 惯例，明暗主题通用（低饱和背景色 `background` 字段随主题自动适配）。

## 3. 排版尺度

| 元素 | 规格 |
|---|---|
| 年份组头 | mono 600, clamp(2rem, 4vw, 3.2rem), 字距 -0.06em, 底部 hairline |
| 卡片标题 | display-serif 或 sans 700, 1.12rem/1.38 |
| 卡片描述 | .85rem/1.72, text-muted, max-width 80ch |
| 机器行 | mono .72rem；徽章内文字 .64rem 大写 |
| 统计区 | 数字 1rem + 标签 .64rem 大写，类型色点 7px |

## 4. 间距节奏

- 年组之间 52px；组头下缘到首卡 22px
- 卡片之间 18px；卡片内边距 21px 24px
- 轴线居左 12px（移动端 7px），节点 18px 直径、悬停放大 1.2 倍

## 4.5 层次感（单色系防单调）

不引入新色相，深度只来自**明度、体量与位置**：

- **幽灵版本号**：每张版本卡右下 3.6rem 描边数字（stroke ≈ text-main 21%），呼应首页水印语言
- **kind 表面节奏**：MINOR/MAJOR/MILESTONE 版本带极淡主题色渐变底与更亮的边框，PATCH 保持中性——发布层级形成疏密韵律
- **最新焦点锚**：列表首卡的版本胶囊实心点亮（primary 底白字）、左缘条全强度——视线入口
- **页面 wash**：三层 radial 渐变 + 底部 vignette，透明度 0.85
- 详情页提交列表：类型徽章列背后一条竖向连接线（迷你时间轴）

## 5. 状态与可访问性

- **hover**：卡片 translateX(4px)、边框过渡到类型色 72%、节点放大点亮、↗ 浮现
- **lifting**（点开详情的离场）：opacity .45 + translateY(-6px) scale(.985)
- **焦点**：`:focus-visible` 2px 主题色外环，offset 3px
- **reduced-motion**：所有 transition 关闭
- 空状态必须有文案（"暂无公开编年史记录。"）

## 6. 数据 → 展示映射

| 数据字段 | 展示位置 |
|---|---|
| `git.type` | 类型徽章 + 四处色相 |
| `git.sha` | hash（无真实 sha 时用 generateHash 稳定伪哈希） |
| `presentation.releaseId` | 版本胶囊（仅当条目归属 release） |
| `git.date` | meta 行右侧 MM.DD |
| `content.title / summary` | 标题 / 描述 |

新增展示面时，先问"这个信息的机器行/人话层位置在哪"，再写样式。
