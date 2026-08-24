# 网易云每日推荐全站播放器设计

## 2026-08-24 元数据阶段修订

本机使用官方 `@music163/ncm-cli@0.1.6` 完成受控复核后，能力门禁拆为两层：

- `metadataCapability`：已通过。`login --check` 能确认服务账号登录态，`recommend daily --output json` 能稳定返回每日推荐元数据、`visible` / `playFlag` 可播分类和明文 `originalId`；公开歌曲网页链接格式已有官方 Skill 依据。
- `streamCapability`：仍阻塞。CLI 返回结果不含浏览器音频地址，官方说明仍是本机 mpv 播放，匿名转发、共享播放条款、Range、续期和浏览器密钥隔离均无授权证据。

本修订允许先实施元数据闭环：锁定项目本地 CLI、北京时间每日缓存、公开只读 API、顶栏每日推荐入口、歌曲列表和网易云外链。该阶段不得出现播放/暂停/进度/音量控件，不得创建 `<audio>`、Howler、媒体地址解析或同源流代理，也不得把本机凭据复制进仓库。顶栏入口的文案必须明确为“每日推荐”或“在网易云打开”，不能暗示站内可播放。

### 2026-08-24 快照调度补充

元数据缓存刷新由“当天首次访问懒刷新”升级为双轨制：

- 主路径：Express 进程内定时器在每个北京时间 06:00 触发一次快照刷新（`server/music/scheduler.js`）。进程启动时若当日快照缺失会先补跑一次；当日已新鲜则直接命中缓存，不调用 CLI，nodemon 频繁重启安全。
- 保留窗口：成功刷新同时原子落盘 `snapshot.<YYYY-MM-DD>.json`，仅保留最近 3 个北京日。current 指针（`daily.json`）缺失时，公开接口回退到窗口内最新有效快照；刷新失败时窗口内的旧数据标记 `stale: true` 继续服务，窗口外一律拒绝。
- 懒刷新保留为兜底：访客请求发现非当日缓存时仍触发合并刷新（并发去重），与定时器共用同一入口。

### 2026-08-24 试听内嵌补充

在不动流媒体门禁的前提下，采用**网易云官方外链播放器**（`music.163.com/outchain/player` iframe）为访客提供试听：

- 音频字节完全由网易自有域名下发，本站不经手媒体流、不解析地址、不下发任何密钥——第零阶段禁止的自制播放链路（`<audio>`/Howler/同源代理）仍然全部不出现；
- 跨域 iframe 不提供回调，无法感知自然播完或 VIP 试听截止，因此切换由固定槽位驱动：每首 `min(元数据时长, 37s)`，到点弹出轻提示并前进到下一首可听曲目，走完队列即收尾；
- `playable: false` 的灰歌不可试听，行点击保持跳转网易云；每行保留“网易云打开”外链作为完整收听出口；
- 文案继续遵守“不得暗示站内可完整收听”的红线：统一表述为“试听/连播试听”。

### 2026-08-24 会话解耦与音律联动补充

- 试听会话状态机上移至共享仓库（`src/utils/musicMetadata.ts`）：关闭弹窗、首页↔博客/编年史切换都不中断；官方外链 iframe 的唯一宿主为右下角**常驻迷你条**（多胶囊实例按“后挂载持有”仲裁唯一渲染）。
- 顶栏胶囊在会话期间切换为“试听中”形态：模拟均衡器图标（错拍伸缩细条）+ 当前曲名 + 光晕呼吸。
- 页面联动：会话进行时在 `<html>` 标记 `data-music-live`，全局样式驱动整站顶部极淡呼吸光晕（soft-light、低透明度、pointer-events none，reduced-motion 关闭）。因跨域 iframe 拿不到真实频谱，“音律效果”为节拍化模拟，不读取任何音频数据。

### 2026-08-24 自有皮肤与控制面补充

顶栏试听条改为**自有玻璃卡片承担全部视觉与交互**，官方外链播放器退化为纯声源：

- 官方 iframe 藏进 1px 隐形容器（opacity 0 / pointer-events none），音频字节仍完全来自网易域名；
- 跨域 iframe 无遥控 API（无 postMessage 协议），因此控制语义映射为生命周期操作：开始/续听 = 挂载（auto=1）、暂听 = 卸载并冻结槽位时钟（续听从试听头开始，官方无 seek）、上/下一首 = 换 key 重挂载、结束 = 会话拆除；
- 进度刻度继续由本地槽位时钟驱动；暂听中切歌只换目标不出声，续听时生效；
- 控制面同时存在于常驻试听条与歌单弹窗的“正在试听”卡片（上一首/续停/下一首）。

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

当前设计只覆盖“服务端解析并同源转发音频”这一条路径。通过条件必须同时满足：

1. 官方开放平台文档、控制台授权说明或书面答复明确允许服务端获取媒体，并向已登记网站上的匿名访客转发；
2. 条款允许该共享播放场景，而不是仅允许账号本人、原生客户端或官方播放器内播放；
3. 服务端媒体能力支持单段 HTTP Range/seek，且能明确区分完整响应、分段响应和不可满足范围；
4. 官方能力提供地址过期信号或等价错误分类，允许服务端在尚未输出响应字节时重新解析；
5. 能明确判断歌曲不可播放，并提供经过官方验证的公开歌曲跳转地址规则；
6. 不需要把账号登录态、AppSecret、PrivateKey 或上游签名媒体地址下发到浏览器；
7. 验证记录包含授权能力名称、适用应用、域名、接口/SDK 版本、条款依据、Range 实测和有效期。

若官方最终只提供“浏览器直接接入的正式 Web 播放 SDK”，本设计仍标记为 `BLOCKED_BY_OFFICIAL_MEDIA_CAPABILITY`；届时必须另写一份 SDK 架构设计，重新评估访客授权、凭证边界、生命周期和 UI 集成，不能直接套用本文的服务端流代理方案。

任何一项无法确认，都停止后续播放器开发。不得以非官方 Cookie、逆向协议或第三方兼容接口绕过。

## 5. 总体架构

```text
管理员后台
  └─ 管理员 Bearer Token
      └─ Music Admin API
          ├─ 官方 CLI 适配器：扫码登录、登录状态、每日推荐
          └─ 手动刷新与诊断

公开访客
  ├─ GET /api/music/daily
  │   ├─ Music Service ── 北京时间每日元数据缓存
  │   └─ 签发短期匿名音乐会话 Cookie
  └─ GET /api/music/stream/:playlistRevision/:trackId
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
- `music/revisionStore.js`：服务端私有的不可变版本记录、current manifest、保留窗口和恢复清理；
- `music/normalize.js`：将官方响应转换为稳定的站内模型；
- `music/errors.js`：稳定错误码和可观测日志字段。

CLI 调用必须使用 `spawn`/`execFile` 的参数数组并禁止 shell 拼接，以规避命令注入和当前 Windows `cmd.exe EACCES` 问题。依赖安装到项目本地并锁定版本，不依赖机器的全局 PATH 或 npm 临时缓存目录。

## 6. 数据模型与缓存

公开歌曲模型：

```ts
interface MusicTrack {
  trackId: string;          // 当前版本内生成的 URL-safe 不透明标识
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
  playlistRevision: string; // URL-safe 不透明版本号
  fetchedAt: string;
  stale: boolean;
  streamCapability: 'ready' | 'blocked' | 'unknown';
  tracks: MusicTrack[];
}
```

不得返回网易云歌曲 ID、原始 CLI 响应、账号昵称、登录令牌、签名材料、上游媒体地址或请求追踪中的敏感字段。`externalUrl` 只能由第零阶段确认过的官方公开链接规则生成；若该规则无法得到官方依据，则第零阶段不通过，不能用推测 URL 上线。

缓存位于现有 `data/cache/` 运行时目录并保持 Git 忽略。每个 revision 使用一个服务端私有、不可变的完整记录，记录同时包含公开投影和 `(playlistRevision, trackId)` 到 provider 标识的私有映射；公开 API 只能从该记录生成 `DailyMusicResponse`，不能直接暴露缓存文件。另有一个很小的 current manifest 只保存当前 revision 与校验信息。

一次刷新必须按事务式发布顺序执行：

1. 在同目录写完整 revision 临时文件，校验 schema、记录数和内容摘要；
2. 将临时文件原子重命名为不可变 revision 记录，至此它已完整提交但尚未对外成为 current；
3. 最后原子替换 current manifest；只有这一步成功后，新 revision 才能由 daily 返回；
4. 任一步失败都保留旧 current，不允许公开投影与私有映射指向不同版本。

启动时先校验 current 指针、目标记录、内容摘要和私有映射完整性；current 无效时回退到最近一个完整且未过期的已提交 revision，并记录脱敏告警。随后清除未完成临时文件和未被 current/保留窗口引用的孤儿记录。清理任务在删除前再次读取 current，任何时候都不得删除 current。其余缓存规则：

- 当天首次请求触发一次刷新；
- 同一时刻的并发请求共享同一个刷新 Promise；
- 刷新有明确超时；
- 刷新失败时返回昨日缓存并标记 `stale: true`；
- 没有任何可用缓存时返回稳定的不可用响应；
- 每次成功刷新生成新的 `playlistRevision` 和该版本内的新 `trackId`，不能从 provider ID 推导；
- 当前版本始终保留，已被替换的版本从替换时起至少保留 8 小时，最多同时保留 32 个版本；达到上限且无法满足 8 小时窗口时拒绝新的手动刷新并返回限流错误，不能提前驱逐仍在窗口内的版本；
- 后台立即刷新和北京时间跨日都只切换“当前版本”，已打开访客继续使用原 revision 播放，直到保留窗口结束；
- revision 清理只删除过期的完整记录，不影响当前版本。

## 7. 本站 API 契约

除音频字节响应和下文明确的 `204` 外，成功响应使用下文明确的 JSON 结构，失败统一为：

```ts
interface MusicApiError {
  error: {
    code: string;
    message: string;
    retryable: boolean;
    retryAfterSeconds?: number;
  };
}
```

`MUSIC_AUTH_REQUIRED` 表示站点绑定的网易云登录失效，对公开访客返回 `503`，不能返回暗示访客登录的 `401`。每个稳定错误码在所有接口中固定映射到同一个 HTTP 状态：

| 错误码 | HTTP | 客户端恢复动作 |
| --- | ---: | --- |
| `MUSIC_NOT_CONFIGURED` | 503 | 暂停播放，提示站点配置 |
| `MUSIC_AUTH_REQUIRED` | 503 | 暂停播放，后台重新授权 |
| `MUSIC_MEDIA_CAPABILITY_BLOCKED` | 503 | 暂停播放，不自动重试 |
| `MUSIC_DAILY_UNAVAILABLE` | 503 | 保留现有 UI，稍后重取 daily |
| `MUSIC_STREAM_SESSION_REQUIRED` | 403 | 条件请求 daily 续签后，同曲最多重试一次 |
| `MUSIC_TRACK_NOT_FOUND` | 404 | 停止当前队列并重新获取 daily |
| `MUSIC_REVISION_EXPIRED` | 410 | 停止旧队列并重新获取 daily |
| `MUSIC_TRACK_UNPLAYABLE` | 422 | 标记该曲不可播并跳过 |
| `MUSIC_RANGE_UNSUPPORTED` | 416 | 停止当前曲，记录兼容性错误 |
| `MUSIC_UPSTREAM_RATE_LIMITED` | 429 | 遵守重试时间并暂停 |
| `MUSIC_UPSTREAM_PROTOCOL_ERROR` | 502 | 暂停，不把歌曲永久标为不可播 |
| `MUSIC_UPSTREAM_UNAVAILABLE` | 502 | 暂停，允许用户稍后重试 |

管理授权流程专用的 `MUSIC_LOGIN_CONFLICT`、`MUSIC_LOGIN_NOT_FOUND`、`MUSIC_LOGIN_EXPIRED` 和 `MUSIC_REFRESH_CAPACITY_LIMIT` 分别固定为 `409`、`404`、`410`、`429`。

### 7.1 公开接口

#### `GET /api/music/daily`

无需管理员身份。行为与响应：

- `200`：返回新鲜或 `stale: true` 的 `DailyMusicResponse`；旧缓存降级仍是成功响应；
- `304`：仅当规范化后的完整 `DailyMusicResponse` 表示未变化且 `If-None-Match` 命中；
- `503`：未配置、网易云登录失效、能力未通过且没有可读缓存，或 daily 上游失败且没有缓存；分别使用上表的稳定错误码；
- 响应设置 `Cache-Control: private, no-cache`；ETag 对规范化、字段顺序稳定的完整 `DailyMusicResponse` 做 SHA-256 摘要，因此 tracks、`fetchedAt`、`stale` 或 `streamCapability` 任一变化都会失效；不使用跨北京时间午夜的 `max-age`；
- `200`/`304` 都续签有效期 30 分钟的 `music_stream_session` Cookie：HMAC 签名、`HttpOnly`、生产环境 `Secure`、`SameSite=Strict`、`Path=/api/music`，不包含网易云账号信息；该 Path 只覆盖 music API，并确保浏览器同时向 stream 与 check 发送 Cookie；前端在上次校验超过 20 分钟或下一次播放前先条件请求 daily 续签，续签结果不能强制替换正在播放的旧 revision 队列。

#### `GET /api/music/stream/:playlistRevision/:trackId`

前置条件：

- revision 必须处于当前或 8 小时保留窗口，`trackId` 必须属于该 revision；
- 对应歌曲必须为 `playable: true`；
- 官方媒体能力状态必须为 `ready`。
- 匿名音乐会话 Cookie 必须有效；缺失或无效返回 `403 MUSIC_STREAM_SESSION_REQUIRED`，这与网易云登录失效的 `503 MUSIC_AUTH_REQUIRED` 区分。

行为：

- 不把上游地址重定向给浏览器，优先由本站同源流式转发；
- 只接受零个或一个 Range，支持 `start-end`、`start-` 和 suffix 形式；多段或语法非法的 Range 返回 `416`；
- 无 Range 时上游必须返回 `200`，有 Range 时必须返回匹配的 `206` 或合法 `416`；上游忽略 Range、`Content-Range` 不匹配或长度矛盾时，在输出响应头之前返回 `502 MUSIC_UPSTREAM_PROTOCOL_ERROR`；
- 只透传经过校验的 `Content-Type`、`Content-Length`、`Content-Range`、`Accept-Ranges`；`Content-Type` 必须属于允许的音频类型；
- 仅当 provider 把错误分类为“媒体地址已过期”、且本站尚未发送响应头/字节时，允许重新解析一次，并使用完全相同的 Range 重试；一旦发送任何字节，禁止拼接第二个上游响应，失败时直接中止客户端连接；
- 客户端断开时立即取消上游请求；使用 Node 流背压，不把完整音频缓冲进内存；
- 只允许 HTTPS 和第零阶段记录的官方媒体/CDN 主机，最多跟随 2 次仍在白名单内的重定向；不接受客户端 URL，也不记录签名查询串；
- 应用单 IP、匿名会话和全局三级并发、速率与字节预算，以及上游超时和全局熔断；
- 在发送响应头之前发生的失败返回 `MusicApiError` JSON；发送响应头之后发生的失败只能中止连接，并记录不含敏感信息的关联 ID。

响应状态至少包括 `200`、`206`、`403`、`404`、`410`、`416`、`422`、`429`、`502`、`503`。音频成功响应使用 `Cache-Control: private, no-store`。

#### `GET /api/music/check/:playlistRevision/:trackId`

这是同源 JSON 控制面诊断接口，仅在 HTML5 媒体加载失败后调用；它不返回媒体 URL、不输出音频字节，也不能替代实际 stream 配额。接口执行与 stream 相同的 session、revision、歌曲、登录、能力和 provider 可用性检查：可播放时返回 `200 { ready: true }`，否则按上表返回可解析的 `MusicApiError`。原始上游 `403/404` 不能直接解释成歌曲不可播；provider 只有在官方信号明确时才转换为 `422 MUSIC_TRACK_UNPLAYABLE`，地址过期则重新解析，无法分类时返回 `502 MUSIC_UPSTREAM_UNAVAILABLE`。所有 check 成功和错误响应都设置 `Cache-Control: private, no-store`。

check 先执行不访问上游的本地检查；只有本地状态无法解释媒体错误时才调用 provider。每次调用都计入独立的 IP 与 `sid` 请求预算，默认分别为 20 次/分钟和 6 次/分钟；实际调用 provider 时还计入与 stream 共享的 provider 解析预算、上游并发上限和全局熔断。上述阈值可由服务端环境配置，但不能关闭全局上限；任一预算超限都返回 `429 MUSIC_UPSTREAM_RATE_LIMITED` 和 `Retry-After`，且不再访问 provider。

Howler 的 HTML5 媒体元素无法可靠读取 stream 的 JSON 错误体，因此前端恢复流程固定为：

1. `Howl` 发生 load/play error 后调用 check；
2. check 返回 `403` 时，条件请求 daily 续签 Cookie，再对同一个 revision/trackId 重试 stream 一次；第二次仍失败则暂停，不能标记歌曲不可播；
3. check 返回 `422` 时才标记单曲不可播并自动跳过；
4. check 返回 `410` 或 `404` 时停止旧队列并获取最新 daily，不自动恢复有声播放；
5. check 返回 `200 ready` 时对同曲最多重试 stream 一次；若仍失败，或 check 返回 `429`、`502`、`503`，则暂停并展示相应状态，不永久修改歌曲可播性。

稳定错误码至少包含：

- `MUSIC_NOT_CONFIGURED`
- `MUSIC_AUTH_REQUIRED`
- `MUSIC_DAILY_UNAVAILABLE`
- `MUSIC_TRACK_NOT_FOUND`
- `MUSIC_REVISION_EXPIRED`
- `MUSIC_TRACK_UNPLAYABLE`
- `MUSIC_STREAM_SESSION_REQUIRED`
- `MUSIC_MEDIA_CAPABILITY_BLOCKED`
- `MUSIC_RANGE_UNSUPPORTED`
- `MUSIC_UPSTREAM_PROTOCOL_ERROR`
- `MUSIC_UPSTREAM_RATE_LIMITED`
- `MUSIC_UPSTREAM_UNAVAILABLE`

### 7.2 管理接口

以下接口全部复用现有管理员 Bearer Token，所有响应均设置 `Cache-Control: no-store`，失败使用统一错误包络：

```ts
interface AdminMusicStatusResponse {
  configured: boolean;
  loggedIn: boolean;
  lastRefreshAt: string | null;
  cacheDate: string | null;
  playlistRevision: string | null;
  trackCount: number;
  stale: boolean | null;
  streamCapability: 'ready' | 'blocked' | 'unknown';
  lastError: { code: string; at: string } | null;
}

interface AdminLoginStartResponse {
  loginId: string;
  qrUrl: string;
  expiresAt: string;
  pollIntervalMs: 2000;
}

interface AdminLoginPollResponse {
  status: 'waiting' | 'scanned' | 'success' | 'failed';
  expiresAt: string;
  errorCode?: string;
}

interface AdminRefreshResponse {
  date: string;
  playlistRevision: string;
  fetchedAt: string;
  trackCount: number;
  stale: false;
}
```

- `GET /api/music/admin/status`：`200` 返回 `AdminMusicStatusResponse`；
- `POST /api/music/admin/login/start`：请求体 `{}`；无活动会话时 `201`，同一管理员重复调用时 `200` 并返回同一个会话，另一个管理员已有活动会话时返回 `409 MUSIC_LOGIN_CONFLICT`；响应为 `AdminLoginStartResponse`；
- `GET /api/music/admin/login/:loginId`：`200` 返回 `AdminLoginPollResponse`；未知 ID 返回 `404 MUSIC_LOGIN_NOT_FOUND`，已过期返回 `410 MUSIC_LOGIN_EXPIRED`；客户端不得快于 `pollIntervalMs`，超频返回 `429`；
- `POST /api/music/admin/login/cancel`：请求体 `{ loginId }`；取消、重复取消和目标已结束均幂等返回 `204`，但不能取消另一管理员创建的会话；
- `POST /api/music/admin/logout`：请求体 `{}`；已登出时仍幂等返回 `204`，同时使需要重新解析的媒体请求进入 `503 MUSIC_AUTH_REQUIRED`；
- `POST /api/music/admin/refresh`：请求体 `{}`；成功 `200` 返回 `AdminRefreshResponse`；并发刷新共享同一任务，容量窗口不足返回 `429 MUSIC_REFRESH_CAPACITY_LIMIT`，上游失败返回 `503 MUSIC_DAILY_UNAVAILABLE`，失败不能替换当前版本。

二维码授权会话最长 5 分钟，绑定创建它的管理员 Token，服务端在成功、取消或过期后立即清理二维码与 CLI 子进程状态。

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

`MusicPlayerEngine` 是应用级 Howler 单例，负责加载、播放、暂停、seek、音量、结束事件和资源销毁。每日元数据加载后通过空闲任务动态导入 Howler 并预先安装解锁监听，但不得创建音频请求；播放按钮在引擎就绪前保持禁用。第一次“已启用”的点击必须在同一个用户手势调用栈中直接执行 `play()`，不能等二次点击。

每首歌使用 `html5: true`、`preload: false`，避免 WebAudio 预下载并解码完整文件。任一时刻只允许一个活动 `Howl`；换歌、队列替换和应用卸载时显式 `unload()` 旧实例。暂停后继续同一首歌不重建实例。

引擎错误回调不得自行猜测 HTTP 状态；它把播放置为“诊断中”，再由 `musicApi` 调用 check 并执行 §7.1 的固定恢复流程。诊断期间禁止连续自动跳歌，确保会话过期、密钥轮换或站点登录失效不会误伤整份队列。

Pinia store 只保存可序列化 UI 状态：

- 队列与当前索引；
- 当前播放状态；
- 进度、时长和音量；
- 控制台/抽屉开关；
- 加载状态与稳定错误码；
- 每日歌单日期、是否陈旧和能力状态。
- 当前 `playlistRevision`，所有 stream URL 都同时携带 revision 与不透明 trackId。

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
| 匿名会话过期/签名密钥轮换 | check 返回 `MUSIC_STREAM_SESSION_REQUIRED` | daily 续签后同曲重试一次，不标记不可播 |
| revision 过期/歌曲标识未知 | check 返回 `410`/`404` | 停止旧队列并获取最新 daily，不自动出声 |
| 官方明确单曲不可播 | check 返回 `422 MUSIC_TRACK_UNPLAYABLE` | 仅此时自动跳过并保留外链 |
| 上游 429 | 尊重 `Retry-After`，短时熔断 | 暂停自动重试，显示稍后重试 |
| 音频超时/断连 | 中止上游请求 | 调用 check 并按固定流程重试或暂停；没有 `422` 不跳歌 |
| 全队列不可播 | 停止播放器 | 显示服务不可用 |
| 媒体能力未通过 | 流接口保持禁用 | 不进入完整播放器发布 |

## 12. 安全与隐私

- 密钥只来自服务器环境变量；
- 生产环境使用独立的音乐会话 HMAC keyring，不能复用 AppSecret、管理员密码或管理员 Token 密钥；环境变量固定为活动的 `MUSIC_SESSION_ACTIVE_KID`、`MUSIC_SESSION_SECRET`，以及轮换期可选的 `MUSIC_SESSION_PREVIOUS_KID`、`MUSIC_SESSION_PREVIOUS_SECRET`；生产环境缺少活动 kid/secret 时 fail closed，daily 不签发 Cookie，stream/check 返回 `503 MUSIC_NOT_CONFIGURED`；
- CLI 登录态保存在运行 Express 的专用系统账号配置目录，不放入仓库；
- `.gitignore` 在实施时补充本地环境文件和任何音乐运行时凭证路径；
- 当前全局 `app.use(cors())` 需要收敛到 `CORS_ORIGIN` 白名单；stream 路由不返回跨域许可头，但 CORS 不能作为访问控制；
- `music_stream_session` token 格式固定为 `v1.<base64url(canonical-json-payload)>.<base64url(signature)>`，payload 为 `{ sid, iat, exp, kid }`：`sid` 使用 CSPRNG 生成至少 128 bit 的 URL-safe 随机值，时间为整数 Unix 秒；以 `HMAC-SHA-256` 对 `v1.<payload>` 签名并使用常量时间比较；未知 `kid`、签名错误、过期或未来时间异常均拒绝；
- 密钥轮换后只给新会话签活动 `kid`，上一版密钥最多保留一个 30 分钟 Cookie 生命周期，宽限结束立即拒绝；服务端单会话预算以 `sid` 为键，状态在 `exp + 5 分钟` 后清理，进程重启导致会话预算清空时仍由 IP 与全局预算兜底；
- stream/check 校验 `Path=/api/music` 的短期签名匿名会话 Cookie；存在 `Origin` 时必须精确匹配 `SITE_URL`，存在 Fetch Metadata 时 `Sec-Fetch-Site` 必须为 `same-origin`，任何明确的跨站信号都拒绝；兼容不发送这些头的浏览器仍依赖签名 Cookie 与配额；
- 无法从 HTTP 层证明 curl、脚本或服务器客户端来自真实网页，因此必须保留单 IP、单会话、全局并发和字节预算，按公开代理容量设计而不是假设“强制同源”即可防滥用；
- 管理接口继续使用现有管理员 Token，并维持登录限流；
- 二维码登录会话不可跨管理员 Token 使用；
- 音频代理只代理白名单歌曲，不接受上游 URL；
- provider 返回的 URL 在每次请求和每次重定向后都重新验证 HTTPS、主机白名单、端口和解析结果，防止 SSRF 与 DNS 重绑定；
- 日志不记录二维码、登录态、私钥、AppSecret、签名查询串或完整上游 URL；
- 封面 URL 统一为 HTTPS；
- 音频不落盘，revision 记录与 current manifest 使用 §6 的事务式发布协议。

## 13. 测试与验收

### 13.1 自动检查

- 使用 Node 内置 `node:test`：纯函数单测只覆盖解析、日期、规范化和状态决策；另启动回环 Express 服务与可控 mock upstream，通过真实 HTTP/socket 覆盖路由和流行为；
- 覆盖北京时间日期切换、并发刷新合并、旧缓存降级和归一化；
- 覆盖 23:59→00:01 跨日、手动刷新条件请求，以及 stale/能力状态/任一公开字段改变时的 ETag 失效；
- 覆盖 opaque trackId、revision 映射、8 小时保留、过期清理和容量上限；
- 覆盖手动刷新与跨日后，旧队列在保留窗口内继续播放且不会串到新版本；
- 对 revision 记录写入、原子发布、current 切换的每个边界做崩溃故障注入，验证启动恢复、孤儿清理和 current 永不被删；
- 覆盖不可播判断、公开模型不含 provider ID 和所有稳定错误码/HTTP 状态；
- 覆盖无 Range、三种单段 Range、多个 Range、合法 `206`/`416`、上游忽略 Range、Content-Range 不匹配、超时和上游断连；
- 真实 HTTP/socket 集成覆盖 Express/Node 的 `headersSent`、`200/206/416` 头、仅在 headers 前对“地址过期”重试、首字节后绝不重试拼接、客户端断开取消上游与流背压；
- 覆盖 HTTPS/CDN 白名单、重定向上限、SSRF 拒绝、Cookie payload/篡改/过期、生产缺密钥、kid 轮换宽限和 IP/独立 sid/全局预算；
- 覆盖 Howler 媒体错误后的 check 恢复：Cookie 过期与密钥轮换先续签并同曲重试、上游单曲明确不可播才跳过、登录/能力/未知上游错误均暂停；
- 真实浏览器/HTTP Cookie 测试断言 `Path=/api/music` 的 Cookie 会发送给 stream 与 check，但不会发送给 `/api/steam-status` 等无关路径；
- 覆盖 check 的 `private, no-store`、本地短路、独立 IP/sid 预算、共享 provider 预算/熔断，以及超限后不访问上游；
- 覆盖登录轮询间隔、会话冲突/过期/取消幂等和刷新并发合并；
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
- Chromium、Safari 和 iOS Safari 冷启动时，播放按钮就绪后的第一次点击即可出声；
- 首次点击播放前没有音频请求，Howler 使用 HTML5 流式模式且换歌后旧实例已释放；
- 浏览器的音频请求只出现本站 `/api/music/stream/*`，不出现上游签名地址；封面可以使用第零阶段确认过的官方 HTTPS CDN；
- 手动刷新和 23:59→00:01 跨日后，已打开队列继续播放旧 revision，新打开队列取得新 revision；
- 篡改 revision/trackId/Cookie、跨站请求和超过配额均得到约定状态，不泄露 provider 标识。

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

阶段 1 拆为元数据门禁和流媒体门禁。元数据门禁通过后只允许实施阶段 2 中的 CLI 元数据适配/缓存、阶段 4 的公开日推荐 API，以及阶段 7 的元数据型顶栏入口；后台扫码、官方媒体解析、流代理、音频引擎和播放控制仍要求流媒体门禁全部通过。

## 15. 设计结论

该功能在“每日推荐元数据、后台扫码登录、顶栏展示”层面已经实测可行；“所有访客在浏览器内完整播放”仍取决于官方媒体能力。设计通过明确的 provider 边界和第零阶段门禁隔离这一不确定性，既保留完整播放器目标，也不以非官方方案换取表面可行。
