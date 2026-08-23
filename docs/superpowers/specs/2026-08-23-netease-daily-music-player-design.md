# 网易云每日推荐全站播放器设计

- 日期：2026-08-23
- 状态：设计已确认，待实施计划
- 范围：Vue 3 前端、Express 后端、网易云官方开放能力
- 原则：只使用官方接口；不使用 Cookie 抓取、非官方 API 或逆向接口

## 1. 背景与已验证事实

网站需要在现有顶栏中增加音乐模块，内容来自站长网易云账号的每日推荐。站长在管理后台完成网易云扫码授权，所有公开访客共享同一份每日推荐，并可在站内连续播放。

当前已经通过官方 `@music163/ncm-cli` 0.1.6 完成以下验证：

- AppID 与 PrivateKey 配置生效；
- 网易云 App 扫码登录成功；
- `recommend daily` 返回 `code: 200`；
- 返回数据包含歌曲、歌手、专辑、封面、时长、加密 ID、原始 ID、`visible`、`playFlag` 等字段；
- 部分推荐歌曲会明确标记为不可播放。

当前公开命令树只确认 `ncm-cli play` 使用服务器本地播放器（mpv），没有确认能够返回供浏览器消费的官方音频流地址。因此，完整站内播放必须先通过“官方浏览器媒体能力验收”。

参考资料：

- [网易云官方 Agent Skills](https://github.com/NetEase/skills)
- [网易云官方 CLI Skill](https://github.com/NetEase/skills/blob/master/netease-music-cli/SKILL.md)
- [`@music163/ncm-cli`](https://www.npmjs.com/package/%40music163/ncm-cli)

## 2. 已确认的产品决策

| 事项 | 决策 |
| --- | --- |
| 播放形态 | 完整站内播放器：播放/暂停、上一首、下一首、进度、音量和连续播放 |
| 访问范围 | 所有访客共享站长的每日推荐 |
| 网易云账号 | 仅站长在后台扫码授权；访客不登录网易云 |
| 更新策略 | 当天首次访问自动刷新并缓存；后台支持立即刷新 |
| 页面连续性 | 首页、博客和编年史之间切换不断播 |
| 自动播放 | 首次必须由访客点击；刷新页面后不自动出声 |
| 不可播歌曲 | 保留并标记“网易云打开”；连续播放自动跳过 |
| 密钥管理 | AppID、PrivateKey 只在服务器环境变量中；AppSecret 仅在官方媒体接口确实要求时使用 |
| 顶栏形态 | 中央桥接播放条 |
| 桌面展开 | 横向控制台 |
| 移动展开 | 44px 音乐入口 + 约 72vh 底部抽屉 |
| 合规边界 | 官方媒体能力不足时停止开发，不降级到非官方接口 |

## 3. 目标与非目标

### 3.1 目标

- 在现有 KineticString 视觉体系和薄顶栏约束内加入音乐播放；
- 提供公开、跨路由持续的每日推荐播放体验；
- 将网易云账号、签名材料和上游媒体信息完全隔离在服务端；
- 对缓存、登录过期、限流、不可播歌曲和媒体失败提供明确降级；
- 让网易云集成可以独立替换，不把官方 CLI 细节泄漏到前端。

### 3.2 非目标

- 不为每位访客提供个人网易云登录；
- 不创建、编辑或同步访客歌单；
- 不使用网易云 Cookie、NeteaseCloudMusicApi、网页抓取或逆向协议；
- 不在服务器落盘缓存音频文件；
- 首期不做歌词、均衡器、可视化频谱、收藏、评论、随机播放或跨设备续播；
- 不在本设计阶段编写功能代码。

## 4. 第零阶段：官方媒体能力硬门槛

完整播放器实施前，必须使用正式应用和当前账号完成一次受控能力验证。验证结果需要保存为不含密钥的测试记录。

通过条件：

1. 官方开放能力能返回浏览器可消费的音频响应、短期媒体地址或正式 Web 播放 SDK；
2. 能在已登记网站域名下合法使用；
3. 支持 HTTP Range 或等价 seek 能力；
4. 能处理地址过期与重新解析；
5. 能明确判断歌曲不可播放；
6. 不需要把账号登录态或私钥下发到浏览器。

任何一项无法确认，都将本项目标记为 `BLOCKED_BY_OFFICIAL_MEDIA_CAPABILITY`，停止后续播放器开发。不得以非官方方案绕过。

## 5. 总体架构

```text
管理员后台
  └─ 管理员 Bearer Token
      └─ Music Admin API
          ├─ 官方 CLI 适配器：扫码登录、登录状态、每日推荐
          └─ 手动刷新与诊断

公开访客
  ├─ GET /api/music/daily
  │   └─ Music Service ── 北京时间每日元数据缓存
  └─ GET /api/music/stream/:trackId
      └─ 官方媒体解析器 ── 官方媒体/CDN

Vue App
  └─ Pinia Music Store
      └─ MusicPlayerEngine（Howler 单例）
          ├─ SiteTopBar 中央播放条
          ├─ 桌面横向控制台
          └─ 移动端底部抽屉
```

后端新增 `server/music/` 独立模块。现有 `server/index.js` 只负责挂载路由，避免继续膨胀单文件。网易云 CLI、媒体解析方式和缓存实现均隐藏在服务接口之后。

建议的服务端边界：

- `music/router.js`：Express 路由、鉴权和 HTTP 响应；
- `music/service.js`：用例编排、缓存与并发合并；
- `music/ncmCliAdapter.js`：安全调用本地项目依赖中的官方 CLI；
- `music/mediaProvider.js`：官方媒体解析接口，验收前保持禁用；
- `music/cache.js`：元数据缓存读写和北京时间日期计算；
- `music/normalize.js`：将官方响应转换为稳定的站内模型；
- `music/errors.js`：稳定错误码和可观测日志字段。

CLI 调用必须使用 `spawn`/`execFile` 的参数数组并禁止 shell 拼接，以规避命令注入和当前 Windows `cmd.exe EACCES` 问题。依赖安装到项目本地并锁定版本，不依赖机器的全局 PATH 或 npm 临时缓存目录。

## 6. 数据模型与缓存

公开歌曲模型：

```ts
interface MusicTrack {
  trackId: string;          // 官方加密 ID，作为本站播放标识
  originalId: number;       // 仅用于生成网易云公开跳转地址
  name: string;
  artists: string[];
  album: string;
  coverUrl: string;
  durationMs: number;
  playable: boolean;
  unavailableReason: 'not_visible' | 'not_playable' | 'media_unavailable' | null;
  externalUrl: string;
}

interface DailyMusicResponse {
  date: string;             // Asia/Shanghai 的 YYYY-MM-DD
  fetchedAt: string;
  stale: boolean;
  streamCapability: 'ready' | 'blocked' | 'unknown';
  tracks: MusicTrack[];
}
```

不得返回原始 CLI 响应、账号昵称、登录令牌、签名材料、上游媒体地址或请求追踪中的敏感字段。

缓存只保存归一化元数据，建议位于现有 `data/cache/` 运行时目录并继续保持 Git 忽略。缓存键使用 `Asia/Shanghai` 日期：

- 当天首次请求触发一次刷新；
- 同一时刻的并发请求共享同一个刷新 Promise；
- 刷新有明确超时；
- 刷新失败时返回昨日缓存并标记 `stale: true`；
- 没有任何可用缓存时返回稳定的不可用响应；
- 后台立即刷新更新服务端缓存，但不强制替换已打开访客的当前队列。

## 7. 本站 API 契约

### 7.1 公开接口

#### `GET /api/music/daily`

返回 `DailyMusicResponse`。支持 ETag；短时间浏览器缓存可以存在，但服务端日期缓存是事实来源。

#### `GET /api/music/stream/:trackId`

前置条件：

- `trackId` 必须属于当前有效缓存；
- 对应歌曲必须为 `playable: true`；
- 官方媒体能力状态必须为 `ready`。

行为：

- 不把上游地址重定向给浏览器，优先由本站同源流式转发；
- 透传合法 Range，并正确返回 `200`、`206` 或 `416`；
- 只透传必要的 `Content-Type`、`Content-Length`、`Content-Range`、`Accept-Ranges`；
- 上游地址过期时最多重新解析一次；
- 应用单 IP 并发、请求速率、上游超时和全局熔断；
- 不接受任意 URL，不记录带签名的上游 URL。

稳定错误码至少包含：

- `MUSIC_NOT_CONFIGURED`
- `MUSIC_AUTH_REQUIRED`
- `MUSIC_TRACK_NOT_FOUND`
- `MUSIC_TRACK_UNPLAYABLE`
- `MUSIC_MEDIA_CAPABILITY_BLOCKED`
- `MUSIC_UPSTREAM_RATE_LIMITED`
- `MUSIC_UPSTREAM_UNAVAILABLE`

### 7.2 管理接口

以下接口全部复用现有管理员 Bearer Token：

- `GET /api/music/admin/status`
- `POST /api/music/admin/login/start`
- `GET /api/music/admin/login/:loginId`
- `POST /api/music/admin/login/cancel`
- `POST /api/music/admin/logout`
- `POST /api/music/admin/refresh`

`login/start` 返回一次性 `loginId`、二维码 URL 和过期时间。同一时间只允许一个活动授权会话，最长约 5 分钟。状态查询只返回 `waiting`、`scanned`、`success`、`expired`、`failed` 及脱敏错误码。

后台状态响应只展示：配置是否完整、网易云是否登录、最近刷新时间、缓存日期、歌曲数量、官方媒体能力状态和最近一次脱敏错误。

## 8. 前端组件与状态

建议新增：

- `src/components/music/MusicTopBarBridge.vue`
- `src/components/music/MusicPlayerPanel.vue`
- `src/components/music/MusicPlayerSheet.vue`
- `src/components/music/MusicTrackQueue.vue`
- `src/views/admin/AdminMusicView.vue`
- `src/stores/music.ts`
- `src/services/musicApi.ts`
- `src/services/musicPlayerEngine.ts`
- `src/types/music.ts`

`MusicPlayerEngine` 是应用级 Howler 单例，负责加载、播放、暂停、seek、音量、结束事件和资源销毁。Howler 在首次播放时动态导入，避免增加首页初始关键资源。

Pinia store 只保存可序列化 UI 状态：

- 队列与当前索引；
- 当前播放状态；
- 进度、时长和音量；
- 控制台/抽屉开关；
- 加载状态与稳定错误码；
- 每日歌单日期、是否陈旧和能力状态。

SPA 路由切换不销毁播放器引擎。页面刷新后保留音量偏好，但不恢复有声播放；用户必须再次点击播放。

## 9. 顶栏与响应式设计

视觉方向继续遵循 KineticString 为核心、“B 的联动 + A 的克制”和薄顶栏原则。

### 9.1 首页桌面端

- 现有中央轨道胶囊改为中央音乐播放条；
- 内容为封面、歌名、歌手/时间和播放按钮；
- KineticString 本体继续承担首页轨道身份，不新增第二套大幅轨道动效；
- Steam 在右岛保留为紧凑状态，聚焦和主题控制保持现有位置；
- 点击中央音乐条打开最大约 760px 的横向控制台。

### 9.2 博客与编年史桌面端

- 保持当前单岛顶栏；
- 在导航与工具之间嵌入紧凑音乐条；
- 播放状态与首页完全一致；
- 横向控制台通过 portal 定位到顶栏下方，不受局部 overflow 影响。

### 9.3 移动端

- `<= 900px` 时中央播放条收敛为至少 44px 的音乐入口；
- 点击后打开约 72vh 的模态底部抽屉；
- 抽屉包含封面、基本控制、进度和可滚动队列；
- 支持 Esc、遮罩点击和向下拖拽关闭；
- 管理焦点并锁定背景滚动；
- 遵循安全区和 `prefers-reduced-motion`。

### 9.4 行为规则

- 首次进入只加载元数据，不请求音频；
- 第一次播放必须来自明确用户手势；
- 切换站内路由不断播；
- 不可播歌曲保留在队列中，显示“网易云打开”，连续播放时自动跳过；
- 整个队列不可用时停止并显示服务不可用，不形成无限跳过循环；
- 首期不实现随机和循环模式，以降低状态复杂度。

## 10. 管理后台

新增 `/admin-guanli/music`，并在后台工作台导航、顶栏模型和命令面板中增加“网易云音乐”。页面提供：

- 配置完整性检查，但不显示密钥值；
- 网易云登录状态；
- 开始扫码、二维码展示、扫码状态、取消和重新授权；
- 今日缓存日期、最近刷新时间、歌曲数量和是否陈旧；
- 手动刷新；
- 官方媒体能力诊断结果；
- 最近一次脱敏错误与建议操作。

AppID、PrivateKey 和 AppSecret 不允许在后台输入或回显。生产部署前应轮换已经在对话中暴露过的凭证，再通过部署环境设置。

## 11. 故障处理

| 场景 | 服务端行为 | 前端行为 |
| --- | --- | --- |
| 未配置密钥 | 返回 `MUSIC_NOT_CONFIGURED` | 顶栏入口禁用，后台显示部署提示 |
| 网易云未登录/过期 | 元数据缓存可继续读取，流接口禁用 | 歌单可看但暂停播放；后台提示扫码 |
| 日推荐刷新失败 | 返回旧缓存并标记 stale | 保留列表并显示非阻塞状态 |
| 单曲 403/404 | 本会话标记不可播 | 自动跳过并保留外链 |
| 上游 429 | 尊重 `Retry-After`，短时熔断 | 暂停自动重试，显示稍后重试 |
| 音频超时/断连 | 中止上游请求 | 跳过当前歌曲；防止无限循环 |
| 全队列不可播 | 停止播放器 | 显示服务不可用 |
| 媒体能力未通过 | 流接口保持禁用 | 不进入完整播放器发布 |

## 12. 安全与隐私

- 密钥只来自服务器环境变量；
- CLI 登录态保存在运行 Express 的专用系统账号配置目录，不放入仓库；
- `.gitignore` 在实施时补充本地环境文件和任何音乐运行时凭证路径；
- 当前全局 `app.use(cors())` 需要收敛到 `CORS_ORIGIN` 白名单，音频接口强制同源；
- 管理接口继续使用现有管理员 Token，并维持登录限流；
- 二维码登录会话不可跨管理员 Token 使用；
- 音频代理只代理白名单歌曲，不接受上游 URL；
- 日志不记录二维码、登录态、私钥、AppSecret、签名查询串或完整上游 URL；
- 封面 URL 统一为 HTTPS；
- 音频不落盘，元数据缓存使用现有原子写入模式。

## 13. 测试与验收

### 13.1 自动检查

- 使用 Node 内置 `node:test` 覆盖后端纯模块；
- 覆盖北京时间日期切换、并发刷新合并、旧缓存降级和归一化；
- 覆盖歌曲 ID 白名单、不可播判断和所有稳定错误码；
- 覆盖 Range 完整请求、合法分段、非法 Range、超时和上游断连；
- 检查所有公开 JSON，确保不存在敏感字段；
- `vue-tsc -b` 与 Vite 生产构建通过；
- `git diff --check` 通过。

### 13.2 浏览器验证

视口：

- 1920×1080
- 1280×720
- 1024×768
- 390×844
- 360×800

路由与状态：

- 首页、博客、编年史；
- 未配置、未登录、加载中、正常、旧缓存、单曲不可播、全队列不可播、登录过期、限流；
- 播放、暂停、上一首、下一首、seek、音量、队列选择；
- 跨路由持续播放；
- 刷新后不自动出声；
- 键盘焦点、ARIA、Esc、移动抽屉与减少动效；
- 首次点击播放前没有音频请求；
- 浏览器网络面板只出现本站 `/api/music/*`，不出现上游签名地址。

### 13.3 交付证据

- 官方媒体能力验收记录；
- 自动检查与构建输出；
- 五个目标视口截图；
- 真实播放、跨页面连续和移动抽屉录屏；
- 无敏感信息的网络请求证据。

## 14. 实施阶段建议

后续实施计划应按以下门禁拆分：

1. 第零阶段：官方媒体能力验证；
2. 服务端模型、缓存与 CLI 适配器；
3. 后台扫码登录与诊断；
4. 公开日推荐 API；
5. 官方媒体解析与同源 Range 代理；
6. 全局播放器状态与音频引擎；
7. 顶栏、横向控制台和移动抽屉；
8. 安全收敛、故障测试和浏览器验收。

只有阶段 1 通过，阶段 2–8 才允许进入实施。

## 15. 设计结论

该功能在“每日推荐元数据、后台扫码登录、顶栏展示”层面已经实测可行；“所有访客在浏览器内完整播放”仍取决于官方媒体能力。设计通过明确的 provider 边界和第零阶段门禁隔离这一不确定性，既保留完整播放器目标，也不以非官方方案换取表面可行。
