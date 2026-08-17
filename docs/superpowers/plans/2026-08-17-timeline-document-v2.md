# Timeline 文档结构 v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将现有扁平 `data/timeline.json` 迁移为 schema v2 文档，并让前台编年史、MiniChangelog、Express API 与后台编辑器共享同一套可验证的数据契约。

**Architecture:** 新增集中式 Timeline domain adapter，统一规范化旧数组/v2 文档、Git 事实合并、月份分组和 public 过滤；前端组件只消费 adapter 输出。服务端沿用 `/api/timeline`，通过锁内 reload + patch scope 校验 + 原子写保护 Git 事实；后台新增 `/admin-guanli/timeline` 编辑页面，只提交 content/presentation patch。

**Tech Stack:** Vue 3 + TypeScript、Pinia、Express、Node test runner、JSON file storage、Lucide/AppIcon。

## Global Constraints

- 保持旧数组读取兼容；历史记录的 `git.sha` 不可伪造。
- Git 事实与后台编辑字段分离；后台不能写入 `git` 或 release 事实字段。
- 前台只展示 `presentation.visibility = public`，后台可查看全部记录。
- 所有正文均为普通纯文本，拒绝 HTML/Markdown 标记、控制字符和危险协议。
- 复用现有 `/api/timeline`、鉴权、2MB body 限制、`withFileLock`、`writeJSONAtomic`。
- 不 stage 或覆盖现有用户改动：`MOBILE_OPTIMIZATION.md`、`data/posts.json`、`data/profile.json`、未跟踪目录/文件。
- 每个任务先写失败测试，再实现最小行为；每个独立任务完成后提交。

---

### Task 1: Timeline domain schema, migration, and Git merge helpers

**Files:**
- Create: `src/utils/timelineDocument.ts`
- Modify: `src/types/models.ts`
- Test: `tests/timelineDocument.test.ts`

**Interfaces:**
- Produces `normalizeTimelineDocument(input): TimelineDocument`
- Produces `getPublicTimelineEntries(document): TimelineEntry[]`
- Produces `mergeTimelineGitFacts(document, commits, options): TimelineDocument`
- Produces shared constants for release kinds, visibility, icon/type validation and field limits.

- [ ] **Step 1: Write failing tests**

Add tests for old-array migration, v2 normalization, null legacy SHA, description summary/detail fallback, release migration, hidden filtering, stable ordering, Git merge preserving content/presentation, full-SHA entry IDs, `legacyCommitMap`, strict release creation, default release association, and rejection of duplicate/invalid commits.

- [ ] **Step 2: Run focused tests and verify RED**

Run `node --experimental-strip-types --test tests/timelineDocument.test.ts`.
Expected: module-not-found or missing-export failures for the new domain module.

- [ ] **Step 3: Implement the domain types and helpers**

Define `TimelineDocument`, `TimelineRelease`, `TimelineEntry`, `TimelineGitFact`, `TimelineContent`, `TimelinePresentation`, `TimelineCommitInput`, and `TimelineMergeOptions`. Normalize legacy records without fabricating SHA; migrate v5 semver release prefixes deterministically; use `fullSha` for new entry IDs; treat `release:<id>` mapping as release-only and `entry:<id>` mapping as entry-specific. Keep `meta.currentReleaseId` backend-owned.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run `node --experimental-strip-types --test tests/timelineDocument.test.ts tests/timeline.test.ts`.
Expected: all focused Timeline tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/utils/timelineDocument.ts src/types/models.ts tests/timelineDocument.test.ts
git commit -m "feat: add timeline document v2 domain adapter"
```

### Task 2: Migrate data and adapt public consumers

**Files:**
- Modify: `data/timeline.json`
- Modify: `src/utils/timeline.ts`
- Modify: `src/views/TimelineView.vue`
- Modify: `src/components/home/MiniChangelog.vue`
- Modify: `src/components/chronicle/TimelineEventCard.vue`
- Modify: `src/components/chronicle/TimelineEventDetail.vue`
- Modify: `src/components/chronicle/ScoreTimeline.vue`
- Modify: `tests/timeline.test.ts`
- Modify: `tests/timelineView.test.ts`

**Interfaces:**
- Consumes `normalizeTimelineDocument` and `getPublicTimelineEntries` from Task 1.
- Keeps the existing flat `TimelineEvent` view adapter so existing chronicle transitions/query restoration remain intact.

- [ ] **Step 1: Add consumer regression tests**

Assert that the migrated file is a v2 root object, TimelineView and MiniChangelog no longer assume a raw array, hidden entries do not affect month density, and card/detail content follows `summary → detail → subject` fallback.

- [ ] **Step 2: Migrate the JSON file**

Generate the v2 root object from the current 135 records, preserve IDs 1–135, add `meta`, v5 releases, and entry `git/content/presentation` blocks. Keep historical SHA values null unless explicitly known; preserve all existing title/description text.

- [ ] **Step 3: Adapt grouping and views**

Make `groupTimelineByMonth` accept normalized nested entries through the view adapter. Change TimelineView and MiniChangelog imports to call the document adapter. Use `presentation.featured`, release summaries, and public visibility instead of title regexes.

- [ ] **Step 4: Run focused view tests**

Run `node --experimental-strip-types --test tests/timeline.test.ts tests/timelineView.test.ts`.
Expected: existing chronicle motion/query tests and new v2 consumer tests pass.

- [ ] **Step 5: Commit**

```bash
git add data/timeline.json src/utils/timeline.ts src/views/TimelineView.vue src/components/home/MiniChangelog.vue src/components/chronicle tests/timeline.test.ts tests/timelineView.test.ts
git commit -m "feat: migrate timeline data and public consumers"
```

### Task 3: Server validation, patch envelope, and API/store contracts

**Files:**
- Create: `server/validation/timeline.js`
- Modify: `server/index.js`
- Modify: `src/services/api.ts`
- Modify: `src/stores/app.ts`
- Modify: `src/types/models.ts`
- Test: `tests/timelineServerValidation.test.ts`

**Interfaces:**
- Produces `validateTimelineDocument`, `validateTimelinePatch`, and `mergeTimelinePatch` in `server/validation/timeline.js`.
- Produces `api.fetchTimeline(): Promise<TimelineDocument>` and `api.updateTimelinePatch(payload): Promise<TimelineDocument>`.

- [ ] **Step 1: Write failing server contract tests**

Cover v2 GET normalization, patch scope `meta/release:<id>/month:<YYYY-MM>`, omitted vs explicit empty fields, unknown fields, Git tampering, hidden/public validation, unsafe markup, length limits, duplicate IDs/SHA, stale `baseLastGitSyncAt` returning 409, and file hash preservation on failure.

- [ ] **Step 2: Run focused tests and verify RED**

Run `node --experimental-strip-types --test tests/timelineServerValidation.test.ts`.
Expected: missing module/export or current array-only API failures.

- [ ] **Step 3: Implement validation and locked merge**

Reuse the schema constants from the domain contract where possible; validate all field lengths/date/type/icon rules, enforce one scope per request, reject `git` payloads, and perform reload → compare base sync time → validate → merge → atomic write under the existing file lock. Return 400 for bad patches and 409 for fact conflicts.

- [ ] **Step 4: Update API and store**

Change the client timeline methods to return the v2 document and expose a patch-save action that keeps the current document refreshed after successful save. Preserve any existing callers through a typed compatibility adapter.

- [ ] **Step 5: Run server tests**

Run `node --experimental-strip-types --test tests/timelineServerValidation.test.ts tests/serverValidation.test.ts`.
Expected: Timeline and existing profile/page-copy server validation pass.

- [ ] **Step 6: Commit**

```bash
git add server/validation/timeline.js server/index.js src/services/api.ts src/stores/app.ts src/types/models.ts tests/timelineServerValidation.test.ts
git commit -m "feat: secure timeline patch API"
```

### Task 4: Admin Chronicle Editor

**Files:**
- Create: `src/views/admin/AdminTimelineEditor.vue`
- Modify: `src/router/index.ts`
- Modify: `src/utils/adminWorkspace.ts`
- Modify: `src/components/layout/AdminTopBar.vue`
- Modify: `tests/adminWorkspace.test.ts`
- Test: `tests/adminTimelineEditor.test.ts`

**Interfaces:**
- Consumes `api.fetchTimeline`, `api.updateTimelinePatch`, and `TimelineDocument` from Tasks 1 and 3.
- Adds the concrete menu item “编年史编辑” and route `/admin-guanli/timeline`.

- [ ] **Step 1: Write failing editor/navigation tests**

Assert route metadata, nav active state, release/month grouping, read-only Git fields, editable content/presentation fields, scope-specific patch payload, saved state, and draft retention after 400/409 errors.

- [ ] **Step 2: Implement route and navigation**

Add the authenticated admin route, workspace item, active-state handling, and breadcrumb/topbar model without changing public navigation.

- [ ] **Step 3: Implement editor with draft isolation**

Hydrate the document, display Git facts read-only, group entries by release then month, edit title/summary/detail/highlights/icon/featured/visibility/releaseId, send only the current scope, preserve drafts on errors, and refresh on success.

- [ ] **Step 4: Run focused editor tests**

Run `node --experimental-strip-types --test tests/adminTimelineEditor.test.ts tests/adminWorkspace.test.ts`.
Expected: all editor and existing admin navigation tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/views/admin/AdminTimelineEditor.vue src/router/index.ts src/utils/adminWorkspace.ts src/components/layout/AdminTopBar.vue tests/adminTimelineEditor.test.ts tests/adminWorkspace.test.ts
git commit -m "feat: add admin timeline editor"
```

### Task 5: Full verification and release handoff

**Files:**
- Modify only files from Tasks 1–4 if verification exposes defects.

- [ ] **Step 1: Run all explicit tests**

Run `node --experimental-strip-types --test tests/*.test.ts` using the bundled Node runtime if the system Node cannot strip TypeScript.

- [ ] **Step 2: Run typecheck and production build**

Run bundled `vue-tsc -b`, then Vite production build. Existing chunk-size/terser timing warnings are acceptable; type or test failures are not.

- [ ] **Step 3: Inspect the final diff**

Verify only Timeline implementation/spec/plan files are staged; preserve unrelated user-owned modifications and untracked files.

- [ ] **Step 4: Commit verification fixes**

```bash
git add -- data/timeline.json src/types/models.ts src/utils/timeline.ts src/utils/timelineDocument.ts src/views/TimelineView.vue src/components/home/MiniChangelog.vue src/components/chronicle server/validation/timeline.js server/index.js src/services/api.ts src/stores/app.ts src/views/admin/AdminTimelineEditor.vue src/router/index.ts src/utils/adminWorkspace.ts src/components/layout/AdminTopBar.vue tests/timeline.test.ts tests/timelineView.test.ts tests/timelineDocument.test.ts tests/timelineServerValidation.test.ts tests/adminTimelineEditor.test.ts tests/adminWorkspace.test.ts
git commit -m "fix: harden timeline v2 integration"
```
