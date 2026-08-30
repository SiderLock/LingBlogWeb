# Hero 3D 倾斜阻尼感优化 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 为 HeroSection 的 3D 鼠标跟随旋转效果添加弹性阻尼感，提升物理质感。

**Architecture:** 仅修改 CSS transition 属性，将 `ease` 曲线替换为项目标准的 `--ease-spring` 弹性曲线，持续时间从 0.3s/220ms 统一为 0.15s。

**Tech Stack:** Vue 3, CSS Custom Properties (`--ease-spring`)

---

### Task 1: 修改 .hero__welcome 的 transition

**Files:**
- Modify: `src/components/home/HeroSection.vue:523`

**Step 1: 定位并修改 CSS 属性**

找到行 523 的 `.hero__welcome` 样式块，将：
```css
transition: transform 0.3s ease;
```
改为：
```css
transition: transform 0.15s var(--ease-spring);
```

**Step 2: 验证修改**

在浏览器中打开首页，鼠标悬停在标题区域，快速左右移动鼠标。预期效果：
- 3D 倾斜带有 0.15s 弹性滞后
- 鼠标离开时标题弹性回正（轻微 overshoot）

**Step 3: Commit**

```bash
git add src/components/home/HeroSection.vue
git commit -m "fix: add spring damping to hero title 3D tilt"
```

---

### Task 2: 修改 .hero__signature-mark 的 transition

**Files:**
- Modify: `src/components/home/HeroSection.vue:695`

**Step 1: 定位并修改 CSS 属性**

找到行 695 的 `.hero__signature-mark` 样式块，将：
```css
transition: transform 220ms ease, box-shadow 220ms ease;
```
改为：
```css
transition: transform 0.15s var(--ease-spring), box-shadow 220ms ease;
```

注意：`box-shadow` 保持原有 220ms ease 不变，仅修改 `transform` 的缓动。

**Step 2: 验证修改**

在浏览器中打开首页，鼠标悬停在签名图标区域，快速移动鼠标。预期效果：
- 图标 3D 倾斜带有弹性阻尼
- hover 时的 scale 放大同样有弹性感
- box-shadow 过渡保持平滑（无弹性）

**Step 3: Commit**

```bash
git add src/components/home/HeroSection.vue
git commit -m "fix: add spring damping to signature icon 3D tilt"
```

---

### Task 3: 最终验证与合并

**Step 1: 全局验证**

在浏览器中测试以下场景：
- [ ] 桌面端：标题 3D 倾斜有弹性阻尼
- [ ] 桌面端：签名图标 3D 倾斜有弹性阻尼
- [ ] 桌面端：hover 上浮效果有轻微弹性
- [ ] 移动端：无变化（3D 效果已禁用）
- [ ] 深色模式：效果一致
- [ ] prefers-reduced-motion：无变化

**Step 2: 类型检查**

```bash
npx vue-tsc -b
```
预期：无错误

**Step 3: 最终 Commit（如需）**

如果验证过程中有微调，合并为单次提交：
```bash
git add -A
git commit -m "feat: hero 3D tilt spring damping optimization"
```

---

## 设计参考

- Spec: `docs/superpowers/specs/2026-07-02-hero-3d-tilt-damping-design.md`
- `--ease-spring` 定义: `src/styles/design-tokens.css:102`
