# NetEase Music Official Capability Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an executable, secret-free repository gate that blocks the NetEase browser player until every official server-side anonymous retransmission criterion has affirmative evidence.

**Architecture:** A small pure evaluator owns the required criteria and rejects malformed or secret-bearing records. A tracked JSON record captures the current official evidence, while a CLI turns the evaluation into a deterministic CI/deployment exit code without invoking NetEase or reading credentials. A second pure scope guard scans `src/`, `server/`, related scripts, and package dependency declarations so a blocked record cannot be bypassed by adding Stage 2–8 implementation files.

**Tech Stack:** Node.js 24 built-ins, ESM, `node:test`, JSON, npm scripts.

## Global Constraints

- The gate starts as `blocked`; missing evidence never defaults to allowed.
- Only official NetEase sources or written NetEase authorization can satisfy a criterion.
- The record must not contain AppID, AppSecret, PrivateKey, cookies, login tokens, QR payloads, or media URLs.
- Capability exit codes are `0=passed`, `1=invalid record/runtime error`, `2=blocked`; scope violations use exit code `3`.
- No player, media resolver, proxy, admin login, or frontend code may be added while the gate is blocked.
- Only task-related files are staged; existing dirty files remain untouched.

---

### Task 1: Pure capability evaluator

**Files:**
- Create: `server/music/capability.js`
- Create: `tests/musicCapability.test.ts`

**Interfaces:**
- Produces: `MUSIC_CAPABILITY_CRITERIA`, `evaluateMusicCapability(record)`, `assertSafeCapabilityRecord(record)`.
- Consumes: plain JSON values only; it does not read files or environment variables.

- [ ] **Step 1: Write the failing evaluator tests**

Create tests that build a synthetic record from every key in `MUSIC_CAPABILITY_CRITERIA`, then assert:

```ts
test('fails closed when any official criterion lacks affirmative evidence', () => {
  const record = makePassingRecord();
  record.criteria.rangeAndSeek.passed = false;
  record.criteria.rangeAndSeek.evidence = [];
  const result = evaluateMusicCapability(record);
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.missingCriteria, ['rangeAndSeek']);
});

test('passes only when every criterion has official evidence', () => {
  assert.deepEqual(evaluateMusicCapability(makePassingRecord()), {
    status: 'passed',
    missingCriteria: [],
  });
});

test('rejects records containing secret-shaped keys', () => {
  const record = makePassingRecord() as Record<string, unknown>;
  record.appSecret = 'must-not-be-here';
  assert.throws(() => assertSafeCapabilityRecord(record), /sensitive field/i);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/musicCapability.test.ts`

Expected: FAIL because `server/music/capability.js` does not exist.

- [ ] **Step 3: Implement the evaluator**

Create an immutable criteria object with these exact keys:

```js
export const MUSIC_CAPABILITY_CRITERIA = Object.freeze({
  anonymousServerRetransmission: 'Officially permits server fetch and retransmission to anonymous visitors',
  sharedPlaybackTerms: 'Terms permit shared playback on the registered website',
  rangeAndSeek: 'Official media response supports one HTTP Range and seek',
  expiryRenewal: 'Official provider exposes an expiry signal and permits renewal before headers',
  playableClassification: 'Official provider distinguishes unplayable tracks',
  publicExternalUrl: 'Official source documents the public song-link format',
  browserSecretIsolation: 'No account login state or application secret is sent to browsers',
});
```

`assertSafeCapabilityRecord` must recursively reject keys matching `/app.?secret|private.?key|cookie|token|qr.?payload|media.?url/i`, validate `schemaVersion === 1`, require an object for every criterion, and require each evidence item to contain a non-empty `source` HTTPS URL and `note`. `evaluateMusicCapability` calls the assertion, then returns `passed` only when every item has `passed === true` and non-empty evidence.

- [ ] **Step 4: Run the evaluator tests**

Run: `node --test tests/musicCapability.test.ts`

Expected: all evaluator tests PASS.

- [ ] **Step 5: Commit**

```bash
git add server/music/capability.js tests/musicCapability.test.ts
git commit -m "实现网易云官方媒体能力门禁"
```

### Task 2: Tracked evidence record and deterministic CLI

**Files:**
- Create: `data/music-capability.json`
- Create: `scripts/verify-music-capability.mjs`
- Modify: `tests/musicCapability.test.ts`

**Interfaces:**
- Consumes: `evaluateMusicCapability` from Task 1 and a JSON record path.
- Produces: one-line JSON `{ status, checkedAt, missingCriteria }` and exit code 0/1/2.

- [ ] **Step 1: Add failing tests for the real record and CLI contract**

Add tests that assert the checked-in record is safe and currently blocked, and spawn the CLI to assert exit code 2 plus parseable JSON:

```ts
test('checked-in evidence remains secret-free and blocked until official authorization exists', async () => {
  const raw = await readFile(new URL('../data/music-capability.json', import.meta.url), 'utf8');
  const record = JSON.parse(raw);
  assertSafeCapabilityRecord(record);
  assert.equal(evaluateMusicCapability(record).status, 'blocked');
  assert.doesNotMatch(raw, /AppSecret|PrivateKey|MIIE|cookie|token/i);
});

test('CLI returns the blocked exit code and a machine-readable summary', () => {
  const result = spawnSync(process.execPath, ['./scripts/verify-music-capability.mjs'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    encoding: 'utf8',
  });
  assert.equal(result.status, 2);
  assert.equal(JSON.parse(result.stdout).status, 'blocked');
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/musicCapability.test.ts`

Expected: FAIL because the record and CLI do not exist.

- [ ] **Step 3: Add the current official evidence record**

Create schema version 1 with all seven criteria present. Mark only `playableClassification` and `publicExternalUrl` passed: the controlled official CLI daily-recommendation run exposed playable flags, and the official NetEase skill documents the public song-link format. Keep server retransmission, shared terms, Range/seek, expiry renewal, and browser secret isolation blocked with empty evidence. Add only these public sources:

- `https://www.npmjs.com/package/@music163/ncm-cli`
- `https://github.com/NetEase/skills`
- `https://developer.music.163.com/st/developer/apply/account?type=INDIVIDUAL`

The findings must state that official CLI 0.1.6 documents local mpv playback and does not document a browser media URL or anonymous retransmission authorization.

- [ ] **Step 4: Implement the CLI**

Read `process.argv[2] ?? 'data/music-capability.json'`, parse and evaluate it, print only:

```js
console.log(JSON.stringify({
  status: result.status,
  checkedAt: record.checkedAt,
  missingCriteria: result.missingCriteria,
}));
```

Set `process.exitCode = 0` for passed, `2` for blocked, and `1` after a sanitized `MUSIC_CAPABILITY_RECORD_INVALID` error for invalid input. Never print the record or source file contents.

- [ ] **Step 5: Run the tests and the blocked gate**

Run: `node --test tests/musicCapability.test.ts`

Expected: all tests PASS.

Run: `node scripts/verify-music-capability.mjs`

Expected: JSON with `"status":"blocked"` and process exit code 2.

- [ ] **Step 6: Commit**

```bash
git add data/music-capability.json scripts/verify-music-capability.mjs tests/musicCapability.test.ts
git commit -m "记录网易云媒体能力验收结论"
```

### Task 3: Repository scope guard, command wiring, and final verification

**Files:**
- Create: `server/music/scopeGuard.js`
- Create: `scripts/verify-music-scope.mjs`
- Create: `tests/musicScopeGuard.test.ts`
- Modify: `package.json`

**Interfaces:**
- Produces: `npm run music:capability`, `npm run music:guard`, the combined `npm run test:music-capability`, and a `prebuild` guard hook.
- Consumes: the capability evaluator/CLI and a Stage 0 source allowlist.

- [ ] **Step 1: Add the scope guard and package scripts**

The scope guard permits the Stage 0 capability and guard modules, scans the remaining `src/`, `server/`, and related script trees for provider imports, playback identifiers, music/audio routes, and common implementation filenames, and checks dependency names plus npm alias values. Wire all repository commands as follows:

```json
"prebuild": "npm run music:guard",
"music:capability": "node ./scripts/verify-music-capability.mjs",
"music:guard": "node ./scripts/verify-music-scope.mjs",
"test:music-capability": "node --test tests/musicCapability.test.ts tests/musicScopeGuard.test.ts"
```

- [ ] **Step 2: Run focused verification**

Run: `npm run test:music-capability`

Expected: all tests PASS.

Run: `npm run music:capability`

Expected: blocked JSON and npm exits non-zero because the intentional gate exit code is 2.

Run: `npm run music:guard`

Expected: the current blocked-but-Stage-0-only repository reports no violations and exits 0. A blocked repository containing Stage 2–8 implementation markers exits 3.

- [ ] **Step 3: Run repository checks**

Run: `npx vue-tsc -b`

Expected: PASS.

Run: `git diff --check`

Expected: PASS for task files; unrelated existing working-tree changes remain unstaged.

- [ ] **Step 4: Commit**

```bash
git add package.json server/music/scopeGuard.js scripts/verify-music-scope.mjs tests/musicScopeGuard.test.ts
git commit -m "接入网易云媒体能力检查命令"
```

## Stop Condition

After Task 3, stop with `BLOCKED_BY_OFFICIAL_MEDIA_CAPABILITY`. Do not create the player implementation plan until the user supplies official evidence satisfying the five missing criteria and the checked-in gate exits 0.
