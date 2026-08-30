# Hero 3D 倾斜阻尼感优化

**日期**：2026-07-02  
**状态**：已批准  
**范围**：`src/components/home/HeroSection.vue`

## 问题描述

HeroSection 中 `.hero__welcome`（标题）和 `.hero__signature-mark`（签名图标）的 3D 鼠标跟随旋转效果缺乏物理阻尼感。

当前实现直接在 `mousemove` 事件中设置 `transform: rotateY(...) rotateX(...)`，虽然已有 `transition: transform` 属性，但使用的是 `ease` 曲线，视觉上显得"生硬"，鼠标快速掠过时有轻微抖动感。

## 设计方案

### 选定方案：CSS Spring Transition

将现有 `transition` 的缓动曲线替换为项目标准的 `--ease-spring` 弹性曲线，持续时间缩短至 0.15s。

### 具体改动

| 行号 | 选择器 | 当前值 | 新值 |
|------|--------|--------|------|
| 523 | `.hero__welcome` | `transition: transform 0.3s ease` | `transition: transform 0.15s var(--ease-spring)` |
| 695 | `.hero__signature-mark` | `transition: transform 220ms ease, box-shadow 220ms ease` | `transition: transform 0.15s var(--ease-spring), box-shadow 220ms ease` |

### 效果说明

| 场景 | 行为 |
|------|------|
| 鼠标移动时 3D 倾斜 | 0.15s 弹性滞后，视觉更沉稳 |
| 鼠标离开时回正 | 弹性回弹（`--ease-spring` 的 overshoot） |
| hover 上浮 | 同样带轻微弹性（一致的物理感） |
| box-shadow 过渡 | 保持原有 220ms ease 不变 |

### 不改动的部分

- JS 逻辑（`onMounted` 中的 mousemove/mouseleave 处理器）
- 移动端已通过 `isMobileViewport()` 跳过 3D 效果
- `prefers-reduced-motion` 用户已跳过

## 设计依据

- `--ease-spring` 定义于 `design-tokens.css` 行 102：`cubic-bezier(0.34, 1.56, 0.64, 1)`
- 0.15s 足够短促，不会感觉"拖沓"，但足以产生可感知的弹性
- 项目中其他交互反馈（按钮、卡片）已使用 `--ease-spring`，保持一致性

## 验证标准

1. 桌面端鼠标经过标题区域，3D 倾斜有弹性滞后感
2. 鼠标离开后，元素弹性回正（轻微 overshoot）
3. 签名图标区域同样有弹性阻尼
4. 移动端无变化（3D 效果已禁用）
5. `prefers-reduced-motion` 用户无变化
