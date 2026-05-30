# 网站设计规范文档

## 🎨 设计系统概览

本设计系统建立了统一的视觉语言和交互标准，确保整个网站的一致性和专业性。

---

## 1. 色彩系统

### 主色调（Primary）
- **主色**: `#3498db` - 明亮的蓝色，代表专业和可信赖
- **浅色变体**: `#5dade2` 
- **深色变体**: `#2980b9`
- **用途**: 主要按钮、链接、重点元素

### 辅助色（Secondary）
- **主色**: `#9b59b6` - 优雅的紫色，增添创意感
- **用途**: 渐变效果、装饰元素、标签

### 强调色（Accent）
- **主色**: `#2ecc71` - 清新的绿色，表示成功和积极
- **用途**: 成功状态、强调信息

### 中性色
```
文字主色: #2c3e50 (深灰蓝)
文字次色: #5a6c7d (中灰蓝)
文字三级: #7f8c8d (浅灰)
禁用状态: #95a5a6 (更浅灰)
```

### 背景渐变
```css
主背景: linear-gradient(135deg, #f5f7fa 0%, #e8eef5 50%, #d4dce8 100%)
卡片背景: #ffffff
次要背景: #f8f9fa
```

---

## 2. 间距系统

采用 8px 基础单位的间距体系：

```
xs:  4px   - 极小间距，图标与文字间隔
sm:  8px   - 小间距，元素内部间距
md:  16px  - 中等间距，默认间距
lg:  24px  - 大间距，组件间距
xl:  32px  - 超大间距，区块间距
2xl: 48px  - 模块级间距
3xl: 64px  - 页面区域间距
4xl: 96px  - 页面级大间距
```

---

## 3. 圆角系统

```
sm:   8px  - 小元素（标签、徽章）
md:   12px - 输入框、小卡片
lg:   16px - 标准卡片
xl:   24px - 大卡片、面板
full: 9999px - 完全圆角（按钮、标签）
```

---

## 4. 阴影系统

### 基础阴影
```css
sm: 0 2px 8px rgba(52, 152, 219, 0.08)    - 轻微抬升
md: 0 4px 16px rgba(52, 152, 219, 0.15)   - 中等抬升
lg: 0 8px 24px rgba(52, 152, 219, 0.15)   - 明显抬升
xl: 0 12px 32px rgba(52, 152, 219, 0.25)  - 强烈抬升
```

### 悬停阴影
元素悬停时阴影增强，向上移动 2-4px

---

## 5. 字体系统

### 字体族
```css
主字体: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC'
等宽字体: 'Fira Code', 'Consolas', 'Monaco'
```

### 字号标准
```
xs:   12px - 辅助说明文字
sm:   14px - 次要信息
base: 16px - 正文（默认）
lg:   18px - 大号正文
xl:   20px - 小标题
2xl:  24px - 中标题
3xl:  30px - 大标题
4xl:  36px - 特大标题
5xl:  48px - 页面主标题
```

### 字重
```
light:     300 - 极少使用
normal:    400 - 正文
medium:    500 - 强调
semibold:  600 - 小标题
bold:      700 - 标题
extrabold: 800 - 主标题
```

---

## 6. 组件设计标准

### 按钮
- **高度**: 40px (md), 48px (lg)
- **圆角**: `border-radius: 9999px` (完全圆角)
- **内边距**: `1rem 2rem`
- **悬停效果**: 向上移动 2px + 阴影增强

### 卡片
- **背景**: 白色 `#ffffff`
- **圆角**: 16px
- **阴影**: `0 2px 8px rgba(52, 152, 219, 0.08)`
- **内边距**: 32px (桌面), 24px (移动)
- **悬停**: 向上移动 2px + 阴影增强

### 输入框
- **高度**: 48px
- **圆角**: 12px
- **边框**: `1px solid rgba(52, 152, 219, 0.15)`
- **聚焦**: 边框变色 + 3px 光晕效果

### 标签/徽章
- **圆角**: 完全圆角
- **内边距**: `4px 16px`
- **背景**: 半透明渐变
- **边框**: 1px 浅色边框

---

## 7. 动画标准

### 过渡时长
```
fast: 0.15s - 快速反馈
base: 0.3s  - 标准过渡
slow: 0.5s  - 缓慢过渡
```

### 缓动函数
```
ease-out:    cubic-bezier(0, 0, 0.2, 1)    - 标准淡出
ease-in-out: cubic-bezier(0.4, 0, 0.2, 1)  - 平滑进出
ease-bounce: cubic-bezier(0.68, -0.55, 0.265, 1.55) - 回弹效果
```

### 常用动画
- **淡入**: 透明度 0→1
- **上升**: 向上移动 20-30px + 淡入
- **缩放**: scale 0.95→1 + 淡入
- **悬停**: 向上移动 2-4px

---

## 8. 响应式断点

```
sm:  640px  - 大手机
md:  768px  - 平板竖屏
lg:  1024px - 平板横屏/小笔记本
xl:  1280px - 标准笔记本
2xl: 1536px - 大屏幕
```

### 容器最大宽度
```
sm:  640px
md:  768px
lg:  1024px
xl:  1180px  - 主要使用
2xl: 1400px
```

---

## 9. 布局原则

### 页面结构
1. **顶部导航** - 固定高度，半透明背景
2. **页面标题** - 居中，渐变文字
3. **主要内容** - 最大宽度 1180px，两侧留白
4. **页脚** (可选)

### 内容间距
- 模块间距: 48px (3xl)
- 组件间距: 32px (xl)
- 元素间距: 16-24px (md-lg)

### 网格系统
- 使用 CSS Grid 布局
- 最小列宽: 280-320px
- 列间距: 24px

---

## 10. 交互设计

### 悬停状态
- 向上移动 2-4px
- 阴影增强
- 颜色略微变化

### 点击反馈
- 缩小至 0.95-0.98
- 持续时间 0.1-0.15s

### 加载状态
- 使用 Skeleton 占位
- 保持布局稳定

### 过渡效果
- 页面切换: 淡入淡出
- 元素显示: 向上淡入
- 模态框: 缩放淡入

---

## 11. 设计模式

### 卡片布局
```vue
<div class="card">
  <header>标题</header>
  <main>内容</main>
  <footer>操作</footer>
</div>
```

### 列表项
- 悬停高亮背景
- 向右移动 4px
- 点击涟漪效果

### 表单
- 垂直排列标签
- 输入框全宽
- 错误提示在输入框下方

---

## 12. 可访问性

- 颜色对比度 ≥ 4.5:1 (文字)
- 所有交互元素可键盘访问
- 焦点状态明显可见
- 语义化 HTML 标签

---

## 13. 使用指南

### 1. 引入设计系统
```ts
import '@/styles/design-tokens.css';
import '@/styles/main.css';
```

### 2. 使用 CSS 变量
```css
.my-element {
  color: var(--color-primary);
  padding: var(--spacing-md);
  border-radius: var(--radius-lg);
  transition: all var(--transition-base);
}
```

### 3. 使用工具类
```html
<div class="card">
  <button class="btn btn-primary">点击</button>
</div>
```

### 4. 响应式设计
```css
@media (max-width: 768px) {
  .container {
    padding: var(--spacing-md);
  }
}
```

---

## 14. 设计检查清单

开发新功能时，确保：

- [ ] 使用统一的颜色变量
- [ ] 遵循间距系统
- [ ] 应用正确的圆角和阴影
- [ ] 添加悬停和交互效果
- [ ] 支持移动端响应式
- [ ] 保持一致的动画时长
- [ ] 测试可访问性
- [ ] 检查文字对比度

---

## 15. 示例代码

### 标准卡片组件
```vue
<div class="card">
  <h3 class="card-title">卡片标题</h3>
  <p class="card-content">卡片内容</p>
  <button class="btn btn-primary">操作按钮</button>
</div>

<style scoped>
.card {
  background: var(--color-bg-primary);
  padding: var(--spacing-xl);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  transition: all var(--transition-base);
}

.card:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-hover-md);
}
</style>
```

---

**版本**: 1.0.0  
**最后更新**: 2025-10-28  
**维护者**: 开发团队
