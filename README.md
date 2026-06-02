# Nebula Nexus · 交互式个人站点

基于 **Vue 3 + PrimeVue 4 + Vite** 的互动式个人主页与博客系统，配套文件存储的管理后台。项目覆盖开屏动画、动态博客聚合、友链管理以及文件驱动的简易 API 服务，适合需要快速搭建设计感个人站的场景。

## ✨ 功能亮点

- **开屏动画**：打字特效的 Hero 模块，支持轮播背景与蒙版科技风视觉，优化的文字动画与渐变效果。
- **智能导航栏**：绿色选中指示器跟随鼠标移动，离开后自动回归当前页面位置，提供流畅的交互反馈。
- **智能主题系统**：
  - 支持深色/浅色/自动三种模式，全局主题状态管理
  - 自动模式根据**北京时间**智能切换（18:00-次日6:00为深色，其他时间为浅色）
  - 深色模式下所有卡片、组件自动适配深色样式
- **沉浸式阅读**：博客详情页提供阅读模式、字体大小与行间距调节，滚动进度条指示。
- **卡片优化**：统一优化 icon 位置固定，优化字距与模块间距，提升视觉呼吸感，深色模式完美适配。
- **首页折叠面板**：自动呈现博客列表、个人档案与友链星图，带入场动画效果。
- **博客系统**：列表页支持搜索与标签筛选，详情页渲染 Markdown 正文，代码块增强（行号、复制按钮）。
- **统计面板**：实时展示文章总数、真实字数、标签数、最近更新等信息。
- **SEO 输出**：提供动态页面标题、描述、Open Graph 分享信息、RSS 与 Sitemap。
- **网站编年史**：Timeline 数据独立存储在 `data/timeline.json`，便于持续维护。
- **管理后台**：提供主页配置、个人资料、友链与博客的文件式 CRUD 操作。
- **实时时钟**：顶栏显示联网获取的北京时间，提供全站导航入口。

## 🧱 技术栈

- **前端**：Vue 3、TypeScript、PrimeVue 4、PrimeFlex、GSAP、Pinia、Vue Router。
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
`data/admin.json` 支持保存 `{ "username": "...", "password": "..." }`，服务会在读取时迁移为哈希口令；生产环境建议直接使用环境变量并妥善保管部署密钥。

常用后台环境变量：

- `SITE_URL`：站点公开访问地址，用于 SEO、RSS 与 Sitemap。
- `CORS_ORIGIN`：允许访问 API 的前端来源，多个来源用英文逗号分隔；默认允许 `SITE_URL`、`localhost:5173` 与 `127.0.0.1:5173`。
- `ADMIN_TOKEN_TTL_MS`：后台登录 Token 有效期，默认 8 小时。
- `TRUST_PROXY=true`：部署在反向代理后方时开启，服务才会信任代理转发的客户端 IP。
- `ENABLE_GEO_LOOKUP=true`：开启外部 IP 地理位置查询；默认关闭，并仅保存匿名化后的访问 IP。

## 📂 目录概览

- `src/`
	- `components/`：按 home / blog / admin / layout 分类的界面组件。
	- `views/`：Home / Blog 列表与详情 / Admin 登录与控制台页面。
	- `stores/`：Pinia 状态（全局数据、认证 Token）。
	- `services/`：REST API 封装与时间工具。
	- `styles/`：全局主题与动效样式。
- `server/index.js`：Express 文件存储 API，负责读取/写入 JSON 与 Markdown。
- `data/`：站点配置、个人信息、友链、文章元数据。
- `content/`：Markdown 文章正文。

## 🗂 文件存储结构

- `data/config.json`：站点文案、轮播图、开屏配置。
- `data/profile.json`：头像、简介、联系方式、友链。
- `data/posts.json`：博客元数据（slug、标签、时间戳、是否发布）。
- `data/timeline.json`：网站编年史与版本里程碑。
- `content/<slug>.md`：对应文章正文 Markdown。
- `data/admin.json`：管理后台账号信息，本地私有文件，不提交到仓库。
- `data/analytics/*.json`：访客统计运行数据，本地私有文件，不提交到仓库；仓库仅保留 `.example.json` 示例。

所有写入操作均通过后台接口完成，前端管理面板会自动刷新 Pinia 状态并更新视图。

## 🧭 后续可拓展建议

1. 为 Timeline 增加后台编辑入口。
2. 为博客详情页预留评论系统。
3. 引入多语言切换，基于 PrimeVue 主题配置扩展。
4. 对接对象存储或图床，实现封面图上传。

欢迎根据个人需求继续深化视觉与交互设计，让站点更具未来科技氛围。祝创作愉快！
