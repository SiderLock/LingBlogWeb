# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

个人主页与博客网站 (Nebula Nexus / 翎巡の避风港)，前后端分离架构，文件型 CMS。

## 常用命令

```bash
npm run dev:full     # 同时启动前端(Vite) + 后端(Express)，开发时首选
npm run dev          # 仅启动前端 Vite dev server (localhost:5173)
npm run server       # 仅启动后端 Express API (localhost:4000)，nodemon 热重载
npm run build        # TypeScript 编译 + Vite 生产构建
npm run preview      # 预览生产构建产物
```

无测试框架、无 linter 配置。构建前 `vue-tsc -b` 执行类型检查，TypeScript 严格模式已开启。

## 架构

### 前端 (src/)
- **Vue 3 + TypeScript SPA**，路由 `createWebHistory`，无 SSR/SSG
- **状态管理:** Pinia，4 个 store — `app` (全局数据)、`auth` (认证)、`theme` (主题)、`reading` (阅读偏好)
- **路由守卫:** Admin 页面 `meta: { requiresAuth: true }`，通过 `localStorage` 中的 token 鉴权
- **UI 层:** PrimeVue 4 (Aura 主题) + 自定义 Modern UI 组件库 (`src/components/ui/`) + PrimeFlex 工具类
- **图标:** 正从 PrimeIcons 迁移至 Lucide (`lucide-vue-next`)
- **动画:** GSAP (ScrollTrigger、时间线)
- **Markdown 渲染:** markdown-it + highlight.js + DOMPurify XSS 过滤

### 后端 (server/)
- **Express 文件型 API**，所有数据存为 JSON (`data/`) + Markdown (`content/`)
- `server/index.js` — 全部 API 端点、认证逻辑、文件 I/O
- `server/analytics.js` — 访客分析中间件 (IP + 地理位置)
- 认证：nanoid 生成 token，内存 Set 存储，无数据库
- 图片上传：Multer → `public/uploads/YYYY/MM/`，限 10MB

### 数据存储
- `data/config.json` — 站点配置 (标题、hero 文案、背景)
- `data/profile.json` — 个人信息 (简介、头像、联系方式、友链)
- `data/posts.json` — 博客文章元数据数组
- `data/timeline.json` — 时间线事件
- `data/admin.json` — 管理员凭证 (已 gitignore)
- `content/*.md` — 博客正文 Markdown 文件

### 设计系统
- "日照金山" 配色 (莫奈印象派风格)，CSS 自定义属性定义亮/暗两套 token (`src/styles/design-tokens.css`)
- 主题三模式：light / dark / auto (auto 模式按北京时间 18:00-06:00 切换暗色)
- 暗色模式：`data-theme="dark"` + `.dark-theme` class 同时作用于 `<html>`
- 移动端断点：768px，毛玻璃效果 (`backdrop-filter: blur`)
- 详细规范见 `DESIGN_SYSTEM.md`

### SEO & 分析
- 服务端动态生成 `sitemap.xml` 和 `rss.xml`
- 客户端 `src/services/seo.ts` 按路由更新 `<title>` / OG / Twitter Card meta
- 访客分析数据存 `data/analytics/`，通过 ip-api.com 获取地理位置，保留 30 天

## 关键约定

- **路径别名:** `@` → `src/`，在 `vite.config.ts` 和 `tsconfig.app.json` 中配置
- **API 代理:** Vite dev server 将 `/api` 请求代理到 `http://localhost:4000`
- **模块类型:** ESM (`"type": "module"`)，前端 TypeScript，后端纯 JavaScript
- **构建工具:** rolldown-vite (通过 npm overrides 替代标准 Vite)
- **无测试套件**，修改后需手动验证功能
