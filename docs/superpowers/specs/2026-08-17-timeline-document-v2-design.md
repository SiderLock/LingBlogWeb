# Timeline 文档结构 v2 设计

## 状态

已获用户确认，进入规格审查阶段。本文只描述数据契约、迁移边界和验收标准，不包含实现代码。

## 背景

当前 `data/timeline.json` 是按时间倒序排列的扁平数组，字段为 `id/date/title/description/type/icon`。这种格式能够直接驱动旧版卡片，但无法稳定表达新版编年史需要的版本节点、月度聚合、详情展开、精选入口和后台可编辑文案；同时，Git 同步与人工编辑若共用同一批字段，容易在下一次同步时覆盖编辑内容。

本次设计将 Timeline 从“事件数组”升级为“可迁移的文档”，让 Git 提供可验证的事实，让后台维护叙事内容和展示策略。已有历史必须继续可读，且未来增加日志不应要求手工改页面布局。

## 目标

- 将数据组织为一个有版本号的根文档，支持未来 schema 演进。
- 将 Git 事实、编辑内容、展示策略分区，避免同步互相覆盖。
- 让编年史按月分组，并能自然扩展版本/发布节点、精选卡片和详情页。
- 保留旧数组的读取兼容，迁移后不伪造历史 commit SHA。
- 复用现有 `/api/timeline` GET/PUT、鉴权、2MB body 限制、原子写和文件锁。
- 让后台可以编辑标题、摘要、详情、亮点和展示字段，同时不能篡改 Git 事实。

## 非目标

- 不改变已有 Timeline 路由、卡片点击/详情展开的用户流程。
- 不新增第二份 Timeline 数据源或新的 API 路由。
- 不把历史记录补写成猜测的 SHA、日期、版本或类型。
- 不在本次设计中重做编年史视觉动效；动效只消费新的稳定数据字段。

## 方案概览

采用根对象（方案 A）和全量历史迁移到统一 `entries`（方案 A1），内容采用 Git + 后台双源边界（方案 A+B），所有数据仍放在同一个 `timeline.json` 中但按职责分区（方案 A）。

```text
timeline.json
├── meta             页面级文案和当前版本指针（后台可编辑）
├── releases         版本/里程碑索引（Git 事实 + 后台摘要）
└── entries          事件事实、叙事内容、展示策略
    ├── git          由 Git 同步维护，前台/后台只读
    ├── content      后台编辑的正文内容
    └── presentation 后台编辑的图标、精选和可见性
```

## 数据契约

### 根文档

```json
{
  "schemaVersion": 2,
  "meta": {
    "title": "网站编年史",
    "intro": "记录站点从构想到现在的每一次迭代。",
    "currentReleaseId": "v5.0.0",
    "lastGitSyncAt": "2026-08-17T10:30:00Z"
  },
  "releases": [
    {
      "id": "v5.0.0",
      "version": "v5.0.0",
      "kind": "major",
      "date": "2026-08-17",
      "title": "全站视觉与动效系统",
      "summary": "统一场景壳层、编年史和后台工作台。",
      "commit": "5f707ba",
      "featured": true
    }
  ],
  "entries": [
    {
      "id": "135",
      "git": {
        "sha": "5f707ba",
        "subject": "release: v5.0.0 sitewide visual motion system",
        "date": "2026-08-17",
        "type": "milestone",
        "source": "git"
      },
      "content": {
        "title": "全站视觉与动效系统",
        "summary": "统一场景壳层、编年史和后台工作台。",
        "detail": "将站点的页面切换、背景和内容编辑纳入同一套视觉语言。",
        "highlights": [
          "持久化场景壳层与跨页面转场",
          "编年史按月聚合并支持详情展开"
        ]
      },
      "presentation": {
        "releaseId": "v5.0.0",
        "icon": "rocket",
        "featured": true,
        "visibility": "public"
      }
    }
  ]
}
```

### 字段规则

- `schemaVersion`：必填正整数；当前为 `2`。读取器必须保留向后兼容分支，未知版本拒绝写入并返回可读错误。
- `meta`：页面标题、导语、当前版本指针和只读的 `lastGitSyncAt`。页面字符串均为普通正文，不接受 HTML/Markdown 标记；`currentReleaseId` 必须为空或引用现有 release。
- `releases`：版本或里程碑索引。`id/version/kind/date/commit` 是 Git/同步事实（其中无法确认的值可为 `null`），`title/summary/featured` 是后台编辑字段；`id` 全局唯一；`kind` 使用固定集合 `major | minor | patch | milestone`；`commit` 不能由迁移器伪造。
- `entries`：事件集合，前台只展示 `presentation.visibility = public` 的事件；数组物理顺序不是业务契约。读取器按 `git.date` 降序、完整 SHA 降序、数值化 ID 降序（无法数值化时按 Unicode 字典序）排序。
- `entries[].id`：稳定字符串。已有数字 id 转为字符串，保持原值；新 Git 记录使用完整 commit SHA 作为 id（若同一 SHA 已存在则复用该 id）。
- `git`：事实层。`sha/subject/date/type` 来自 Git 或旧数据，`source` 为 `git | legacy`。历史无法追溯的字段保留 `null`，不猜测。
- `content`：叙事层。`title/summary/detail` 为普通正文；`highlights` 为短句数组。保存前 trim，保留显式空的可选字段。
- `presentation`：展示层。`releaseId` 可为空；`icon` 使用 Lucide 白名单；`featured` 控制首页 MiniChangelog/编年史入口；`visibility` 使用 `public | hidden`。
- 所有数组元素必须是对象；未知字段在服务端写入时拒绝，读取时可忽略并记录兼容警告。

### 历史迁移映射

旧数组元素映射为：

| 旧字段 | v2 字段 | 规则 |
| --- | --- | --- |
| `id` | `entries[].id` | 转为稳定字符串，不重编号 |
| `date` | `entries[].git.date` | 保持 ISO 日期；非法值进入兼容错误 |
| `title` | `git.subject` + `content.title` | 同步事实和初始文案各保留一份 |
| `description` | `content.summary` + `content.detail` | 两处初始值相同；缺失时均为空字符串 |
| `type` | `git.type` | 未知类型降级为 `update` 并保留警告 |
| `icon` | `presentation.icon` | 未知图标降级为 `history` |

旧记录的 `git.sha` 为 `null`、`git.source` 为 `legacy`。只有 Git 同步明确匹配到的记录才填入 SHA；不得使用标题、日期拼接出伪 SHA。

### 现有 v5 发布记录迁移

迁移器只使用现有记录中明确的版本前缀/发布提交事实，不重新根据自由文本猜版本：

- 标题或 `git.subject` 以 `v<semver>` 开头的记录，提取该 semver 作为候选 `releaseId`；候选必须通过 `vMAJOR.MINOR.PATCH` 校验。
- 已同步的 v5 发布提交以 `5f707ba` 为 `v5.0.0` release commit；其余已有 v5.0.x 记录按原记录标题中的完整 semver 归入对应 release。
- 无明确版本前缀的历史记录保持 `presentation.releaseId = null`，归入后台的“历史记录”组。
- 如果同一 release 有多个候选 entry，`releases[].date` 取其 Git commit 日期的最早值，`commit` 取明确标记为发布/milestone 的 entry SHA；无法确认则为 `null`，不从排序结果猜测。
- 迁移后 `meta.currentReleaseId` 固定为最新且可确认的 release；若没有可确认 release 则为 `null`。

示例中的 `5f707ba` 明确是迁移中间态的短 SHA。迁移阶段的 release `commit` 可以暂时保留已有的 7–40 位 SHA 前缀；首次 Git 同步通过 `legacyCommitMap` 或当前提交集合的唯一前缀解析将其规范化为完整 SHA。前缀无匹配或多重匹配时保持原值并报告 warning，不写入猜测值；后续同步仍可重复解析，直到得到唯一完整 SHA。规范化完成后的 `source = git` 事实记录必须使用完整 SHA。

## Git 同步与后台编辑边界

### Git 同步输入

`mergeTimelineGitFacts(document, commits, options)` 的 `commits` 输入为已由 Git 读取器校验过的数组；`options.releaseCommitShas` 是来自已验证 Git tag/release 的映射：`Record<fullSha, "vMAJOR.MINOR.PATCH">`：

```ts
{
  sha: string;            // 7–40 位小写十六进制；同步前应为完整 SHA
  subject: string;        // 1–200 字符
  date: string;           // YYYY-MM-DD
  type: TimelineType;     // milestone | feature | update | launch | optimization | fix | refactor | perf
  releaseVersion?: string | null; // 来自显式 tag/release 元数据，vMAJOR.MINOR.PATCH
}
```

`releaseVersion` 只来自 Git tag、发布流水线元数据或调用方显式映射，不从普通 subject 推断；缺失或 `null` 表示该 commit 不是发布 commit。输入中 SHA 必须唯一，重复 SHA、非法日期/type、非字符串字段和无效 semver 均拒绝；`legacyCommitMap` 中重复 short/full SHA 或映射到不存在的 commit 也拒绝（无法唯一解析的前缀只保留原值并产生 warning）。

### Git 同步

新增纯函数 `mergeTimelineGitFacts(document, commits, options)`（名称可在实现阶段按现有命名规范调整）：

1. 读取并规范化旧数组或 v2 根文档。
2. entry 只按 `git.sha` 完整相等，或迁移期 `legacyCommitMap` 的 `entry:<id>` 显式映射匹配；`releases[].commit` 匹配只允许更新对应 release 的 `commit/date`，不能单独选择或新建 entry。`legacyCommitMap` 的 `release:<id>` 只更新 release；若需要同时关联 entry，必须另提供 `entry:<id>` 映射。短 SHA 必须在当前提交集合中唯一解析，否则保留原值并返回警告，不得猜测。该映射不写入最终文档，重复执行不会改变结果。
3. 对未匹配的新 commit 使用完整 SHA 作为 `entries[].id`；若该 SHA 已由其他 entry 占用则复用 entry，不创建重复记录。
4. 只更新 `entries[].git` 与受 Git 约束的 `releases[].commit/date`，同步时间写入 `meta.lastGitSyncAt`；不覆盖已有 content/presentation（下一步规定的空 release 关联补全除外）。
5. 只有 `releaseVersion` 明确存在且 subject 严格匹配 `^(release|milestone):\\s*vMAJOR.MINOR.PATCH(?:\\s|$)`，或该 SHA 存在于 `options.releaseCommitShas` 且映射值提供版本号时，才允许为新 commit 创建 release。`id/version` 为该版本号，`date` 为 commit 日期，`commit` 为完整 SHA，title/summary 为空，featured 为 false；`kind` 由上一个较小版本比较得出（无前序为 `major`，major/minor/patch 变化分别为对应 kind，同版本重复提交复用既有 release，版本回退拒绝）。普通 subject 中提到版本号且没有受信任 tag 不创建 release。
6. 新 release commit 创建 entry 时，默认设置 `presentation.releaseId = releaseId`；若复用已有 entry，仅当其 `presentation.releaseId` 为空时补上该关联。已有非空 release 归属属于后台编辑内容，Git 后续同步不得覆盖或移动它。
7. 同步只更新 entries 的 Git 事实、受 Git 约束的 release `commit/date`、以及上述空 release 关联；同步时间写入 `meta.lastGitSyncAt`。`meta.currentReleaseId` 始终由后台维护，Git 创建 release 不自动切换当前版本；不覆盖已有 content/presentation。
8. 输出按 `git.date` 倒序的规范文档，保留未匹配的 legacy 记录。

同步是幂等的：同一批 Git 提交重复执行不会产生重复 entry、release 或变化的 id。

### 后台保存

复用现有 `PUT /api/timeline`，使用明确的 patch envelope；请求体只允许修改：

- `meta` 的可编辑文案；
- `releases` 的 `title/summary/featured` 等编辑字段；
- `entries[].content` 和 `entries[].presentation`。

请求形状固定为：

```json
{
  "baseSchemaVersion": 2,
  "baseLastGitSyncAt": "2026-08-17T10:30:00Z",
  "scope": "release:v5.0.0",
  "patch": {
    "release": { "id": "v5.0.0", "title": "全站视觉与动效系统" },
    "entries": [
      { "id": "135", "content": { "summary": "更新后的摘要" }, "presentation": { "featured": true } }
    ]
  }
}
```

`patch` 中省略字段表示保持原值；显式空字符串/空数组表示清空可选值；`null` 只允许用于可空的 `releaseId`、`content.title`、`content.detail`、`content.summary` 和 `meta.currentReleaseId`。不允许删除 entry 或 release，不允许传完整 `git` 对象；数组顺序无意义，服务端按 id 合并。每次请求只有一个 scope：`meta` 只允许 `patch.meta`；`release:<id>` 允许该 release 和其 `presentation.releaseId` 等于 `<id>` 的 entries；`month:<YYYY-MM>` 只允许该月份 entries，不允许携带 meta/release。服务端验证每个 entry 确实属于 scope，其他字段一律拒绝；全局 meta 需要单独发起 `scope: "meta"` 请求。

服务端在同一把文件锁内完成“加锁 → reload → 校验 `baseLastGitSyncAt` → 校验 scope/字段 → 合并 → `writeJSONAtomic` 写入”，避免检查与写入之间出现竞态。事实层已变化时返回 `409 Conflict`，前端保留草稿并要求重新载入；请求格式/字段非法返回 400，原文件 hash 必须保持不变。

GET 兼容返回规范化 v2 文档；读取旧数组时可以即时规范化，但不要求 GET 自动写盘，避免无意修改用户文件。

## 前端消费契约

新增 `normalizeTimelineDocument(input)` 作为唯一入口：TimelineView、MiniChangelog、后台编辑器都只消费它返回的 v2 文档，不再直接假设导入值是数组。该函数保留全部 entries；前台调用 `getPublicTimelineEntries(document)` 得到过滤 hidden 后的只读集合，后台直接使用完整 entries。

- `groupTimelineByMonth(entries)` 继续按 `git.date` 派生月份、事件数量、类型密度和安静区间；不硬编码年份或月份数量。
- `getPublicTimelineEntries(document)` 在进入分组前过滤 `visibility = hidden`；hidden 事件仍保留在规范化文档供后台编辑器使用，但不参与前台月份数量、类型密度、安静区间、卡片、详情导航或 MiniChangelog 统计。
- `TimelineEvent` 视图适配层保留现有卡片需要的扁平字段，同时携带 `git/content/presentation`，避免一次性改写所有组件。
- 卡片摘要回退链为 `content.summary → content.detail → git.subject`；详情页使用 `content.detail → content.summary → git.subject` 和 `content.highlights`。适配层映射 `title = content.title || git.subject`、`description = content.summary || content.detail || git.subject`，以保持现有 `TimelineEvent` 组件契约。
- 版本标签、精选状态、图标和可见性来自 `presentation`/`releases`，不再通过标题正则猜版本。
- MiniChangelog 默认显示 `featured` 事件或当前 release 的摘要；无精选项时回退到最近 3 条公开 entry。
- 编年史入口继续支持“拨开琴弦 → 月度视图 → 点击卡片进入展开详情 → 返回琴弦”的现有动线；数据层只提供稳定的月份、版本和详情字段。

## 后台编辑工作台

沿用现有后台顶栏和单一编辑源，增加明确的“编年史编辑”菜单项与 `/admin-guanli/timeline` 路由：

- 顶部显示当前 schema、当前 release 和 `meta.lastGitSyncAt`（没有同步记录时显示“尚未同步”）。
- 按 release 分组，组内按月份折叠；没有 release 的 legacy 记录归入“历史记录”。
- Git 区域只读展示 SHA、subject、日期、type、source。
- 内容区域编辑 title、summary、detail、highlights；展示区域编辑 icon、featured、visibility、releaseId。
- 保存前重新拉取最新文档并只合并当前编辑组，避免覆盖其他管理员或 Git 同步刚写入的事实。
- 保存失败保留草稿并显示字段级错误；成功后刷新规范化文档和月份/版本索引。

## 校验与测试验收

### 服务端字段验证表

| 路径 | 规则 |
| --- | --- |
| `schemaVersion` | 必须为整数 `2`；未知版本拒绝写入 |
| `meta.title` / `meta.intro` | 字符串，0–120 / 0–500 字符，纯文本 |
| `meta.currentReleaseId` | `null` 或现有 release id |
| `meta.lastGitSyncAt` | 只读；`null` 或 ISO 8601 UTC，服务端写入 |
| `release.id` / `version` | 唯一；`version` 为 `vMAJOR.MINOR.PATCH` |
| `release.kind` | `major | minor | patch | milestone` |
| `release.date` | `YYYY-MM-DD` 或 `null` |
| `release.title` / `summary` | 字符串或 `null`；分别不超过 120 / 240 字符；后台可写 |
| `release.featured` | 布尔值；后台可写 |
| `release.commit` / `git.sha` | `null` 或 7–40 位小写十六进制；Git 同步可写，后台只读；Git source 记录最终应规范为完整 SHA；非空事实 SHA 在各自事实域唯一 |
| `git.subject` | 字符串，1–200 字符，来源为 Git/legacy |
| `git.date` | `YYYY-MM-DD`；来源为 Git/legacy，非法值拒绝 |
| `git.type` | `milestone | feature | update | launch | optimization | fix | refactor | perf` |
| `git.source` | `git | legacy`；后台只读 |
| `entries[].id` | 非空字符串，旧数字转字符串；同一文档唯一，新 Git entry 使用完整 SHA |
| `content.title` / `summary` / `detail` | 字符串或允许的 `null`；分别不超过 120 / 240 / 4000 字符 |
| `content.highlights` | 数组最多 8 项；每项 1–160 字符；不可为对象/HTML |
| `presentation.releaseId` | `null` 或现有 release id |
| `presentation.icon` | Lucide 白名单（含 `history`、`rocket`）；未知值拒绝 |
| `presentation.featured` | 布尔值 |
| `presentation.visibility` | `public | hidden` |

所有正文执行 trim；拒绝控制字符、`<script`、`javascript:`、事件处理器属性和其他 HTML/Markdown 标记。服务端和客户端复用同一组白名单/长度常量，避免校验漂移。

必须新增或扩展以下测试：

1. 旧数组读取并迁移为 v2；v2 文档读取保持等价。
2. legacy 记录 SHA 为 `null`，不会生成伪 SHA。
3. Git 合并只改变 `git`/受约束 release 字段，保留 content/presentation。
4. Git 合并幂等，不产生重复 entry/release；重复/歧义 `legacyCommitMap` 会被拒绝或警告；受信任 `releaseCommitShas` 必须提供合法版本号。
5. 服务端拒绝 Git 篡改、重复 id、未知 schema、未知 release 引用、非法 scope、未知图标、危险标记和超长正文；失败时文件 hash 不变。
6. Git 事实变化返回 409；后台保存保留草稿并提示重载；普通格式错误返回 400。
7. 月份分组、版本分组、featured 选择、hidden 过滤、详情回退和 MiniChangelog 选择均由数据驱动；新 release entry 的默认关联不会覆盖已有后台归属。
8. 后台编辑器保存/取消/失败保留草稿，且窄屏顶栏和现有转场契约不回归。
9. 全量显式 `tests/*.test.ts`、bundled `vue-tsc -b`、Vite production build 通过。

## 兼容与发布策略

1. 先落地规范化读取器和测试，保持现有扁平数组仍可读。
2. 迁移 `data/timeline.json` 为 v2 根对象，并只提交该文件及必要代码/测试。
3. 接入 TimelineView、MiniChangelog 和后台编辑器。
4. 最后启用服务端写入限制和 Git 同步命令；旧客户端遇到 v2 响应时通过适配层继续工作。

## 风险与取舍

- 根对象会改变直接 JSON import 的形状，因此必须集中到一个适配器，禁止组件各自兼容。
- Git 与后台并发写入存在竞态；通过“保存前 reload + 文件锁 + 事实层对比”避免静默覆盖。
- `releaseId` 由编辑层维护，Git 只能提供候选版本信息；不存在的引用一律拒绝。
- 历史内容可能很短，UI 应以空态/回退策略保持节奏，不通过猜测补全文案。

## 完成定义

当 `data/timeline.json` 使用 schema v2、旧数组仍可读取、Git 同步不会覆盖编辑字段、后台可编辑且服务端拒绝事实篡改，且上述测试/类型检查/生产构建全部通过，即视为本设计实现完成。
