# Nebula Nexus · 交互式个人站点

基于 **Vue 3 + PrimeVue 4 + Vite** 的互动式个人主页与博客系统，配套文件存储的管理后台。首页采用黑胶唱片轨道切换交互，配合颜文字效果与玻璃拟态视觉，适合需要快速搭建设计感个人站的场景。

## ✨ 功能亮点

- **黑胶唱片首页**：5 轨道切换（Hero → 个人信息 → 博客 → 友链 → 时间线），滚轮/滑动手势驱动，背景唱片同步旋转，颜文字弹出效果。
- **开屏动画**：打字特效的 Hero 模块，支持轮播背景与蒙版科技风视觉。
- **智能主题系统**：
  - 支持深色/浅色/自动三种模式，全局主题状态管理
  - 自动模式根据**北京时间**智能切换（18:00-次日6:00为深色，其他时间为浅色）
  - 深色模式下所有卡片、组件自动适配深色样式
- **沉浸式阅读**：博客详情页提供阅读模式、字体大小与行间距调节，滚动进度条指示。
- **卡片光泽扫过**：悬停卡片时光泽从左扫到右，与鼠标跟随光晕叠加。
- **流体字号**：使用 `clamp()` 实现 375px-1920px 范围内字号平滑缩放。
- **博客系统**：详情页渲染 Markdown 正文，代码块增强（行号、复制按钮）。
- **Git-Branch 编年史**：时间线采用 Git 风格可视化，自动生成 commit hash、智能分支标签（hotfix/refactor/design/main），按年份分组展示，配合 GitHub 贡献热力图。
- **管理后台**：提供主页配置、个人资料、友链与博客的文件式 CRUD 操作。
- **实时时钟**：顶栏显示联网获取的北京时间。

## 🧱 技术栈

- **前端**：Vue 3、TypeScript、PrimeVue 4、PrimeFlex、Pinia、Vue Router。
- **动画**：CSS Animations + `@vueuse/motion`（无 GSAP 依赖）。
- **后台**：Node.js (Express)、fs-extra、nanoid —— 所有数据持久化到 `data/*.json` 与 `content/*.md`。
- **工具**：Vite (Rolldown 版)、markdown-it、dayjs、Fuse.js (本地搜索)。

## 🚀 快速开始

```bash
npm install          # 安装依赖
npm run dev:full     # 同时启动前端与文件式 API 服务

# 或者独立运行
npm run server       # 仅启动 Express 接口（默认 http://localhost:4000）
npm run dev:client   # 仅启动 Vite 开发服务器

npm run build        # TypeScript + 生产构建
npm run preview      # 查看生产构建预览
```

管理后台账号不会提交到仓库。首次本地运行前，请创建 `data/admin.json`，或设置 `ADMIN_USERNAME` 与 `ADMIN_PASSWORD` 环境变量后启动服务。

常用后台环境变量：

- `SITE_URL`：站点公开访问地址，用于 SEO、RSS 与 Sitemap。
- `CORS_ORIGIN`：允许访问 API 的前端来源，多个来源用英文逗号分隔。
- `ADMIN_TOKEN_TTL_MS`：后台登录 Token 有效期，默认 8 小时。
- `TRUST_PROXY=true`：部署在反向代理后方时开启。
- `ENABLE_GEO_LOOKUP=true`：开启外部 IP 地理位置查询；默认关闭。

## 📂 目录概览

- `src/`
  - `components/`：按 home / blog / admin / layout 分类的界面组件。
    - `home/VinylDisc.vue`：黑胶唱片背景组件
    - `home/TrackIndicator.vue`：轨道指示器（进度点 + 颜文字）
    - `home/KaomojiPop.vue`：颜文字弹出动画组件
    - `home/GithubHeatmap.vue`：GitHub 贡献热力图（实时同步）
  - `composables/`：Vue 组合式函数。
    - `useVinylScroll.ts`：滚轮劫持 + 触摸手势 + 轨道切换
  - `data/`：静态配置数据。
    - `tracks.ts`：5 轨道配置（标题、颜文字、颜色）
  - `views/`：Home / Blog 详情 / Admin 登录与控制台页面。
    - `TimelineView.vue`：Git-Branch 风格编年史（commit hash + 分支标签 + 年份分组）
  - `stores/`：Pinia 状态（全局数据、认证 Token）。
  - `services/`：REST API 封装与时间工具。
  - `styles/`：全局主题与动效样式（design-tokens.css、scroll-reveal.css）。
- `server/index.js`：Express 文件存储 API，负责读取/写入 JSON 与 Markdown。
- `data/`：站点配置、个人信息、友链、文章元数据。
- `content/`：Markdown 文章正文。

## 🗂 文件存储结构

- `data/config.json`：站点文案、轮播图、开屏配置。
- `data/profile.json`：头像、简介、联系方式、友链。
- `data/posts.json`：博客元数据（slug、标签、时间戳、是否发布）。
 `data/timeline.json`：网站编年史与版本里程碑。
- `content/<slug>.md`：对应文章正文 Markdown。
- `data/admin.json`：管理后台账号信息，本地私有文件，不提交到仓库。
- `data/analytics/*.json`：访客统计运行数据，本地私有文件，不提交到仓库。

所有写入操作均通过后台接口完成，前端管理面板会自动刷新 Pinia 状态并更新视图。

## 🎵 黑胶唱片交互

首页采用左右分栏布局，左侧唱片固定，右侧内容滚动吸附：

**布局结构**：
- **左栏（35%）**：黑胶唱片固定在左侧边缘（`position: fixed; left: 0`），尺寸 140vh 通天彻地，只露出右半圆
- **右栏（65%）**：5 个轨道自然排列，`scroll-snap-type: y mandatory` 吸附，滚轮/手势驱动原生滚动

| 轨道 | 颜文字 | 内容 |
|---|---|---|
| 0 Hero | (｡･ω･｡) | 打字标题 + 副标题 + 签名 + CTA |
| 1 个人信息 | (´・ω・`) | 头像、名称、简介、联系方式 |
| 2 博客预览 | (￣▽￣) | 最新文章卡片轮播 |
| 3 友链 | (＾▽＾) | 友链卡片轮播 |
| 4 时间线 | (｡•̀ᴗ-)✧ | 时间线入口卡片 + 编年史摘要 |

**滚动驱动**：唱片旋转角度与滚动进度 1:1 映射（`progress × 288°`），手停唱片停。颜文字中心标签反向旋转保持正向。

**无限循环**：底部追加克隆 Hero 轨道，触底时 `scrollTo({ top: 0 })` 平滑回弹，唱片反向高速旋转。

**顶栏 + 标题飞行**：离开轨道 0 时，Hero 标题从屏幕中心 FLIP 飞行到顶栏位置并缩小，顶栏淡入；回滚时反向飞回。

## 🌳 Git-Branch 编年史

时间线页面采用 Git 风格可视化设计，将网站发展历程呈现为代码提交历史：

**核心特性**：
- **Commit Hash**：基于标题和日期生成伪随机 6 位哈希（同数据永远同 hash）
- **智能分支标签**：根据标题和描述自动分类
  - `hotfix`（红色）：包含"修复"、"bug"、"解决"
  - `refactor`（黄色）：包含"重构"、"优化"、"重做"
  - `design`（紫色）：包含"设计"、"ui"、"视觉"
  - `main`（绿色）：默认分支（新功能）
- **年份分组**：按年份倒序排列，每年独立展示
- **GitHub 热力图**：实时同步 GitHub 贡献数据（ghchart.rshah.org）

**视觉设计**：
- 左侧轴线 + 彩色节点（悬停缩放 + 发光）
- 右侧毛玻璃卡片（悬停右移 + 日照金山光影）
- JetBrains Mono 等宽字体（终端/极客风格）
- 移动端自适应（隐藏轴线，优化间距）

**数据结构**（`data/timeline.json`）：
```json
{
  "id": "41",
  "date": "2026-06-24",
  "title": "v4.4.0 - 灵动胶囊顶栏 + Git-Branch 时间线",
  "description": "...",
  "type": "feature",
  "icon": "git-branch"
}
```

## 🧭 后续可拓展建议

1. 为博客详情页预留评论系统。
2. 引入多语言切换，基于 PrimeVue 主题配置扩展。
3. 对接对象存储或图床，实现封面图上传。
4. 为轨道内容添加更多交互效果（如卡片 3D 倾斜）。

欢迎根据个人需求继续深化视觉与交互设计。祝创作愉快！
