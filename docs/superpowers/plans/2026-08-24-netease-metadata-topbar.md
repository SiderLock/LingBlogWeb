# 网易云每日推荐元数据顶栏 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 使用已登录的官方 ncm-cli 提供每日推荐元数据，并在全站薄顶栏中展示可访问的网易云外链，同时继续硬阻塞一切浏览器音频实现。

**Architecture:** 能力记录派生 `metadataStatus` 与 `streamStatus`；scope guard 只允许经审计的元数据文件和精确 CLI 依赖。Express 通过项目本地 CLI 入口获取 JSON，经纯函数归一化后写入北京时间每日原子缓存；Vue 顶栏只消费公开投影并打开网易云网页。

**Tech Stack:** Node.js 24、Express 4、Vue 3、TypeScript strict、官方 `@music163/ncm-cli@0.1.6`、Node test runner。

## Global Constraints

- KineticString 仍是唯一核心动效，顶栏保持 64px/44px 紧凑层级，不引入唱片或第二套大动效。
- 不得实现 `<audio>`、Howler、播放控制、媒体 URL、Range 代理、Cookie 登录或任何逆向接口。
- CLI 必须以 `execFile(process.execPath, [absoluteCliEntry, ...args])` 调用，禁止 shell 字符串拼接。
- 浏览器响应不得包含 provider ID、原始 CLI 响应、账号信息、令牌、签名材料或上游媒体地址。
- 缓存写入 `data/cache/music/`，使用临时文件加原子 rename；刷新失败时只允许返回标记为 stale 的旧缓存。
- 只暂存本计划相关文件，保留主工作区既有未提交改动。

---

### Task 1: 双层能力门禁与元数据范围守卫

**Files:**
- Modify: `server/music/capability.js`
- Modify: `server/music/scopeGuard.js`
- Modify: `scripts/verify-music-scope.mjs`
- Modify: `tests/musicCapability.test.ts`
- Modify: `tests/musicScopeGuard.test.ts`
- Modify: `docs/superpowers/specs/2026-08-23-netease-daily-music-player-design.md`

**Interfaces:**
- Produces: `evaluateMusicCapability(record) -> { status, metadataStatus, streamStatus, missingCriteria, missingMetadataCriteria, missingStreamCriteria }`.
- Produces: `findMusicScopeViolations({ repoRoot, capabilityStatus, metadataStatus, streamStatus })`。

- [ ] **Step 1: Write the failing capability split tests**

```ts
assert.equal(result.metadataStatus, 'passed');
assert.equal(result.streamStatus, 'blocked');
assert.deepEqual(result.missingMetadataCriteria, []);
assert.deepEqual(result.missingStreamCriteria, mediaCriterionKeys);
```

- [ ] **Step 2: Run the focused tests and verify RED**

Run: `node --test tests/musicCapability.test.ts tests/musicScopeGuard.test.ts`
Expected: FAIL because the evaluator and guard do not expose split statuses or metadata allowances.

- [ ] **Step 3: Implement the minimal split and exact metadata allowlist**

Allow only the planned metadata modules/component/API wiring and exact `@music163/ncm-cli` version when `metadataStatus=passed`. Continue scanning allowed files for native audio, Howler, media relay and playback-control markers.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `node --test tests/musicCapability.test.ts tests/musicScopeGuard.test.ts`
Expected: PASS while `npm run music:capability` remains exit 2.

- [ ] **Step 5: Commit**

```bash
git add docs/superpowers/specs/2026-08-23-netease-daily-music-player-design.md docs/superpowers/plans/2026-08-24-netease-metadata-topbar.md server/music/capability.js server/music/scopeGuard.js scripts/verify-music-scope.mjs tests/musicCapability.test.ts tests/musicScopeGuard.test.ts
git commit -m "拆分网易云元数据与流媒体门禁"
```

### Task 2: 官方 CLI 适配与公开模型归一化

**Files:**
- Create: `server/music/ncmCliAdapter.js`
- Create: `server/music/normalize.js`
- Create: `tests/musicMetadata.test.ts`
- Modify: `package.json`
- Modify: `package-lock.json`

**Interfaces:**
- Produces: `createNcmCliAdapter({ execFileImpl?, cliEntry? })` with `checkLogin()` and `fetchDaily(limit)`.
- Produces: `normalizeDailyRecommendations(raw, { now, revision }) -> DailyMusicResponse`.

- [ ] **Step 1: Write failing adapter and normalization tests**

Tests require argument-array execution, 10s timeout, sanitized failures, provider-ID removal, HTTPS cover allowlisting, opaque `trackId`, official external URL construction, and `visible/playFlag` classification.

- [ ] **Step 2: Run the new test and verify RED**

Run: `node --test tests/musicMetadata.test.ts`
Expected: FAIL because both modules are missing.

- [ ] **Step 3: Install the exact project-local CLI dependency**

Run: `npm install --save-exact @music163/ncm-cli@0.1.6`

- [ ] **Step 4: Implement adapter and normalizer**

The adapter parses JSON only and never returns stdout on errors. The normalizer validates the root `{ code: 200, data: [] }`, emits only public fields, and builds `https://music.163.com/#/song?id=<originalId>`.

- [ ] **Step 5: Run tests and verify GREEN**

Run: `node --test tests/musicMetadata.test.ts tests/musicCapability.test.ts tests/musicScopeGuard.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json server/music/ncmCliAdapter.js server/music/normalize.js tests/musicMetadata.test.ts
git commit -m "实现网易云每日推荐元数据适配"
```

### Task 3: 北京时间缓存、服务与公开 API

**Files:**
- Create: `server/music/cache.js`
- Create: `server/music/service.js`
- Create: `server/music/router.js`
- Modify: `server/index.js`
- Modify: `tests/musicMetadata.test.ts`

**Interfaces:**
- Produces: `createMusicMetadataService({ adapter, cache, now? }).getDaily()`.
- Produces: Express router mounted at `GET /api/music/daily`.

- [ ] **Step 1: Write failing cache/service/router tests**

Cover same-day cache hit, concurrent refresh coalescing, stale fallback, no-cache 503, stable public error shape, no-store error responses, and successful public cache headers.

- [ ] **Step 2: Run and verify RED**

Run: `node --test tests/musicMetadata.test.ts`
Expected: FAIL because cache, service, and router do not exist.

- [ ] **Step 3: Implement atomic cache and service**

Use `writeFile(temp) -> rename(temp, current)` under `data/cache/music/`; derive Asia/Shanghai date with `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' })` and share one in-flight refresh promise.

- [ ] **Step 4: Implement and mount the public router**

Return `200 DailyMusicResponse`, or `503 { error: { code: 'MUSIC_METADATA_UNAVAILABLE', message, retryable: true } }` without raw provider errors.

- [ ] **Step 5: Run tests and verify GREEN**

Run: `node --test tests/musicMetadata.test.ts tests/musicCapability.test.ts tests/musicScopeGuard.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add server/music/cache.js server/music/service.js server/music/router.js server/index.js tests/musicMetadata.test.ts
git commit -m "提供网易云每日推荐缓存接口"
```

### Task 4: 薄顶栏每日推荐入口

**Files:**
- Create: `src/components/layout/MusicDailyPill.vue`
- Create: `src/utils/musicMetadata.ts`
- Create: `tests/musicMetadataUi.test.ts`
- Modify: `src/types/models.ts`
- Modify: `src/services/api.ts`
- Modify: `src/components/layout/SiteTopBar.vue`
- Modify: `package.json`

**Interfaces:**
- Produces: `api.fetchDailyMusic(): Promise<DailyMusicResponse>`.
- Produces: `MusicDailyPill` metadata-only popover/bottom-sheet component.

- [ ] **Step 1: Write failing UI model and source-contract tests**

Require loading/error/ready copy, playable/unplayable labels, external links with `target=_blank` and `rel=noopener noreferrer`, no audio/playback APIs, and topbar integration in home plus public layouts.

- [ ] **Step 2: Run and verify RED**

Run: `node --test tests/musicMetadataUi.test.ts`
Expected: FAIL because the utility and component do not exist.

- [ ] **Step 3: Implement types, API and pure presentation utility**

Add the exact public response types and keep `/music/daily` in `PUBLIC_GET_PATHS` so admin tokens are never sent.

- [ ] **Step 4: Implement the component and topbar wiring**

Desktop shows a compact note/count/title pill and a maximum 760px list panel; mobile shows a 44px entry and a safe-area-aware bottom sheet. All song actions say “网易云打开”; no playback semantics or audio requests.

- [ ] **Step 5: Run tests and build**

Run: `node --test tests/musicMetadataUi.test.ts && npx vue-tsc -b && npm run build`
Expected: PASS; prebuild scope guard reports blocked stream with no violations.

- [ ] **Step 6: Commit**

```bash
git add src/components/layout/MusicDailyPill.vue src/utils/musicMetadata.ts src/types/models.ts src/services/api.ts src/components/layout/SiteTopBar.vue tests/musicMetadataUi.test.ts package.json
git commit -m "在薄顶栏展示网易云每日推荐"
```

### Task 5: Runtime and browser acceptance

**Files:**
- Modify only if a failing acceptance test identifies a defect in the files above.

**Interfaces:**
- Consumes: `GET /api/music/daily` and the built Vue application.
- Produces: verified desktop/mobile metadata experience with stream capability still blocked.

- [ ] **Step 1: Run complete automated verification**

Run: `npm run test:music-capability`, `node --test tests/musicMetadata.test.ts tests/musicMetadataUi.test.ts`, `npm run music:guard`, `npm run music:capability`, `npm run build`, `git diff --check`.

- [ ] **Step 2: Start the local server and client**

Run the Express server and Vite client from this worktree; verify the server process can see the logged-in CLI profile without copying credentials.

- [ ] **Step 3: Verify browser states**

At 1440x900, 390x844 and 360x800 verify loading, ready list, unavailable markers, external-link behavior, keyboard Escape, focus return, no horizontal overflow, no audio/media requests, and route persistence.

- [ ] **Step 4: Re-run scope and secret scans**

Confirm no credential prefixes, `MUSIC_U`, media URLs, `<audio>`, `new Audio`, Howler construction or stream proxy code exists in task files.

- [ ] **Step 5: Final commit if acceptance fixes were needed**

```bash
git add <only acceptance-fix files>
git commit -m "完善网易云元数据顶栏验收细节"
```
