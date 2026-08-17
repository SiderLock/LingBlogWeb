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
    └── presentation 后台编辑的排序、图标、精选和可见性
```

## 数据契约

### 根文档

```json
{
  "schemaVersion": 2,
  "meta": {
    "title": "网站编年史",
    "intro": "记录站点从构想到现在的每一次迭代。",
    "currentReleaseId": "v5.0.0"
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
- `meta`：页面标题、导语、当前版本指针。所有字符串均为普通正文，不接受 HTML/Markdown 标记。
- `releases`：版本或里程碑索引。`id` 全局唯一；`kind` 使用固定集合 `major | minor | patch | milestone`；`commit` 可为空，不能由迁移器伪造。
- `entries`：事件集合，按 `git.date` 倒序展示；数组物理顺序不是业务契约，读取器必须按日期和稳定 id 排序。
- `entries[].id`：稳定字符串。已有数字 id 转为字符串，保持原值；新 Git 记录按同步映射得到稳定 id。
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
| `description` | `content.detail` | 缺失时为空字符串 |
| `type` | `git.type` | 未知类型降级为 `update` 并保留警告 |
| `icon` | `presentation.icon` | 未知图标降级为 `history` |

旧记录的 `git.sha` 为 `null`、`git.source` 为 `legacy`。只有 Git 同步明确匹配到的记录才填入 SHA；不得使用标题、日期拼接出伪 SHA。

## Git 同步与后台编辑边界

### Git 同步

新增纯函数 `mergeTimelineGitFacts(document, commits)`（名称可在实现阶段按现有命名规范调整）：

1. 读取并规范化旧数组或 v2 根文档。
2. 按稳定 id/已记录 SHA 匹配 Git 提交。
3. 只更新 `entries[].git` 与受 Git 约束的 `releases[].commit/date`。
4. 对新提交创建默认 `content` 和 `presentation`，不覆盖已有编辑字段。
5. 输出按 `git.date` 倒序的规范文档，保留未匹配的 legacy 记录。

同步是幂等的：同一批 Git 提交重复执行不会产生重复 entry、release 或变化的 id。

### 后台保存

复用现有 `PUT /api/timeline`，请求体只允许修改：

- `meta` 的可编辑文案；
- `releases` 的 `title/summary/featured` 等编辑字段；
- `entries[].content` 和 `entries[].presentation`。

服务端每次保存前重新读取磁盘、校验 schema、检查 entry/release 唯一性，并将请求中的 Git 字段与磁盘事实层对比。任何 Git 字段篡改、未知字段、重复 id、未知版本引用、非法图标、危险标记或超长正文都返回 400，原文件 hash 必须保持不变。通过校验后使用现有 `writeJSONAtomic` 和 `withFileLock` 写回。

GET 兼容返回规范化 v2 文档；读取旧数组时可以即时规范化，但不要求 GET 自动写盘，避免无意修改用户文件。

## 前端消费契约

新增 `normalizeTimelineDocument(input)` 作为唯一入口：TimelineView、MiniChangelog、后台编辑器都只消费它返回的 v2 文档，不再直接假设导入值是数组。

- `groupTimelineByMonth(entries)` 继续按 `git.date` 派生月份、事件数量、类型密度和安静区间；不硬编码年份或月份数量。
- `TimelineEvent` 视图适配层保留现有卡片需要的扁平字段，同时携带 `git/content/presentation`，避免一次性改写所有组件。
- 卡片使用 `content.summary`，详情页使用 `content.detail` 和 `content.highlights`；缺失内容回退到 `git.subject`。
- 版本标签、精选状态、图标和可见性来自 `presentation`/`releases`，不再通过标题正则猜版本。
- MiniChangelog 默认显示 `featured` 事件或当前 release 的摘要；无精选项时回退到最近 3 条公开 entry。
- 编年史入口继续支持“拨开琴弦 → 月度视图 → 点击卡片进入展开详情 → 返回琴弦”的现有动线；数据层只提供稳定的月份、版本和详情字段。

## 后台编辑工作台

沿用现有后台顶栏和单一编辑源，增加“编年史编辑”入口（如当前工作台命名已有对应项则复用）：

- 顶部显示当前 schema、当前 release 和最近 Git 同步时间。
- 按 release 分组，组内按月份折叠；没有 release 的 legacy 记录归入“历史记录”。
- Git 区域只读展示 SHA、subject、日期、type、source。
- 内容区域编辑 title、summary、detail、highlights；展示区域编辑 icon、featured、visibility、releaseId。
- 保存前重新拉取最新文档并只合并当前编辑组，避免覆盖其他管理员或 Git 同步刚写入的事实。
- 保存失败保留草稿并显示字段级错误；成功后刷新规范化文档和月份/版本索引。

## 校验与测试验收

必须新增或扩展以下测试：

1. 旧数组读取并迁移为 v2；v2 文档读取保持等价。
2. legacy 记录 SHA 为 `null`，不会生成伪 SHA。
3. Git 合并只改变 `git`/受约束 release 字段，保留 content/presentation。
4. Git 合并幂等，不产生重复 entry/release。
5. 服务端拒绝 Git 篡改、重复 id、未知 schema、未知 release 引用、未知图标、危险标记和超长正文；失败时文件 hash 不变。
6. 月份分组、版本分组、featured 选择、详情回退和 MiniChangelog 选择均由数据驱动。
7. 后台编辑器保存/取消/失败保留草稿，且窄屏顶栏和现有转场契约不回归。
8. 全量显式 `tests/*.test.ts`、bundled `vue-tsc -b`、Vite production build 通过。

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
