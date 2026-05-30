# Modern UI Components Library

## 概述

参考 [uiverse.io](https://uiverse.io/) 设计理念，创建的现代化 UI 组件库，具有以下特点：

- 🎨 **现代设计** - 圆角、渐变、阴影、毛玻璃效果
- ✨ **流畅动画** - 精心设计的过渡和微交互
- 🌓 **深色模式** - 完美支持深浅主题切换
- 📱 **响应式** - 移动端优先的设计理念
- ⚡ **高性能** - 优化的 CSS 动画和过渡

## 组件列表

### 1. ModernButton (现代按钮)

**功能特性:**
- 多种样式变体：primary, secondary, success, danger, ghost, glass
- 三种尺寸：sm, md, lg
- 支持图标、加载状态、禁用状态
- 悬停动画和点击反馈

**使用示例:**
```vue
<ModernButton variant="primary" icon="star" @click="handleClick">
  点击我
</ModernButton>

<ModernButton variant="glass" size="lg" loading>
  加载中...
</ModernButton>

<ModernButton variant="ghost" icon-right="arrow-right">
  查看更多
</ModernButton>
```

### 2. ModernCard (现代卡片)

**功能特性:**
- 多种样式：default, glass, glow, gradient
- 可悬停效果
- 支持 header、body、footer 插槽
- 毛玻璃和发光效果

**使用示例:**
```vue
<ModernCard variant="glass" hoverable title="卡片标题">
  <template #actions>
    <ModernButton variant="ghost" icon="edit" />
  </template>
  
  卡片内容
  
  <template #footer>
    <ModernButton>操作按钮</ModernButton>
  </template>
</ModernCard>

<ModernCard variant="glow" bordered>
  发光效果卡片
</ModernCard>
```

### 3. ModernInput (现代输入框)

**功能特性:**
- 浮动标签设计
- 前置/后置图标
- 清除按钮
- 错误提示和验证
- 聚焦动画

**使用示例:**
```vue
<ModernInput
  v-model="email"
  type="email"
  label="邮箱地址"
  icon="mail"
  placeholder="请输入邮箱"
  clearable
  required
  :error="emailError"
  hint="我们不会分享您的邮箱"
/>
```

### 4. ModernBadge (现代徽章)

**功能特性:**
- 多种颜色变体
- 支持图标
- 点状徽章
- 脉冲动画

**使用示例:**
```vue
<ModernBadge variant="primary" icon="star">
  新功能
</ModernBadge>

<ModernBadge variant="success" dot pulse />

<ModernBadge variant="danger" size="sm">
  99+
</ModernBadge>
```

### 5. ModernLoader (现代加载器)

**功能特性:**
- 多种动画类型：spin, dots, pulse, bars
- 可配置文本提示
- 流畅的动画效果

**使用示例:**
```vue
<ModernLoader variant="spin" text="加载中..." />

<ModernLoader variant="dots" />

<ModernLoader variant="pulse" />
```

### 6. ModernAvatar (现代头像)

**功能特性:**
- 图片/文字/图标显示
- 多种尺寸和形状
- 在线状态指示器
- 自定义背景色

**使用示例:**
```vue
<ModernAvatar
  src="/avatar.jpg"
  alt="用户头像"
  size="lg"
  status="online"
/>

<ModernAvatar
  initials="JD"
  bg-color="#f59e42"
  shape="square"
/>

<ModernAvatar size="sm" />
```

### 7. ModernTooltip (现代提示框)

**功能特性:**
- 四个方向定位
- 毛玻璃效果
- 淡入淡出动画
- 自适应深浅主题

**使用示例:**
```vue
<ModernTooltip
  :visible="showTooltip"
  position="top"
  :x="tooltipX"
  :y="tooltipY"
>
  这是提示内容
</ModernTooltip>
```

## 设计原则

### 1. 颜色系统
- **主色调**: 金山橙 (#f59e42)
- **辅助色**: 晨曦粉、霞光紫、晨雾蓝
- **渐变**: 135度线性渐变，创造深度感
- **透明度**: 毛玻璃效果使用 rgba 和 backdrop-filter

### 2. 动画设计
- **过渡时间**: 0.2s - 0.3s (快速响应)
- **缓动函数**: cubic-bezier(0.4, 0, 0.2, 1)
- **悬停效果**: translateY(-2px to -4px) + 阴影增强
- **点击反馈**: scale(0.95)

### 3. 间距系统
```css
--spacing-xs: 0.25rem;   /* 4px */
--spacing-sm: 0.5rem;    /* 8px */
--spacing-md: 1rem;      /* 16px */
--spacing-lg: 1.5rem;    /* 24px */
--spacing-xl: 2rem;      /* 32px */
--spacing-2xl: 3rem;     /* 48px */
```

### 4. 圆角系统
```css
border-radius: 8px;   /* 小组件 */
border-radius: 12px;  /* 中等组件 */
border-radius: 16px;  /* 大卡片 */
border-radius: 24px;  /* 超大容器 */
```

### 5. 阴影层次
```css
/* 轻微悬浮 */
box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);

/* 中等悬浮 */
box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);

/* 强悬浮 */
box-shadow: 0 8px 32px rgba(0, 0, 0, 0.16);

/* 品牌阴影 */
box-shadow: 0 4px 14px rgba(245, 158, 66, 0.3);
```

## 使用建议

### 组合使用
```vue
<ModernCard variant="glass" hoverable>
  <template #header>
    <div style="display: flex; align-items: center; gap: 1rem;">
      <ModernAvatar src="/user.jpg" status="online" />
      <div>
        <h3>用户名</h3>
        <ModernBadge variant="success" size="sm">在线</ModernBadge>
      </div>
    </div>
  </template>
  
  <ModernInput
    v-model="message"
    placeholder="输入消息..."
    icon="message-circle"
  />
  
  <template #footer>
    <ModernButton 
      variant="primary" 
      icon-right="send"
      :loading="sending"
      @click="sendMessage"
    >
      发送
    </ModernButton>
  </template>
</ModernCard>
```

### 主题适配
所有组件都自动支持深色模式，通过 CSS 变量控制：

```css
:global(.dark-mode) .modern-component {
  background: var(--surface-primary);
  color: var(--text-primary);
}
```

## 性能优化

1. **CSS 优先**: 使用 CSS transition/animation，避免 JS 动画
2. **GPU 加速**: transform 和 opacity 属性优先
3. **避免重绘**: 使用 will-change 提示浏览器
4. **响应式图片**: 头像组件支持 lazy loading
5. **按需加载**: 树摇优化，仅打包使用的组件

## 浏览器兼容性

- ✅ Chrome 90+
- ✅ Firefox 88+
- ✅ Safari 14+
- ✅ Edge 90+
- ⚠️ IE 11 (需要 polyfill)

## 未来规划

- [ ] ModernSelect 下拉选择器
- [ ] ModernModal 模态框
- [ ] ModernTabs 标签页
- [ ] ModernTable 数据表格
- [ ] ModernPagination 分页器
- [ ] ModernToast 消息提示
- [ ] ModernDrawer 抽屉
- [ ] ModernAccordion 手风琴

## 灵感来源

- [uiverse.io](https://uiverse.io/) - 开源 UI 组件库
- [Neumorphism.io](https://neumorphism.io/) - 新拟态设计
- [CSS Buttons](https://cssbuttons.io/) - 按钮设计
- Material Design 3
- Apple Human Interface Guidelines
