import assert from 'node:assert/strict';
import test from 'node:test';
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';

test('隔离后台接口：鉴权、并发写入、正文分离与非法输入', { timeout: 30_000 }, async () => {
  const repository = fileURLToPath(new URL('../', import.meta.url));
  const temporary = await mkdtemp(join(tmpdir(), 'stringtrace-admin-api-'));
  let child: ReturnType<typeof spawn> | undefined;
  let logs = '';
  try {
    // 只复制源码；绝不复制工作区 data/、content/ 或凭据。
    await cp(join(repository, 'server'), join(temporary, 'server'), { recursive: true });
    for (const directory of ['utils', 'types', 'data']) await cp(join(repository, 'src', directory), join(temporary, 'src', directory), { recursive: true });
    await symlink(join(repository, 'node_modules'), join(temporary, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
    await mkdir(join(temporary, 'data'));
    await mkdir(join(temporary, 'content'));
    await writeFile(join(temporary, 'package.json'), '{"type":"module"}');
    await writeFile(join(temporary, 'data', 'config.json'), JSON.stringify({ siteTitle: '隔离测试', backgroundImages: [] }));
    await writeFile(join(temporary, 'data', 'profile.json'), JSON.stringify({ displayName: '测试', title: '', bio: '', avatar: '', contacts: [], friendLinks: [] }));
    const legacy = { slug: 'legacy', title: '已有文章', summary: '', cover: '', tags: [], published: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', wordCount: 4, readingMinutes: 1, content: '错误嵌入索引的正文' };
    await writeFile(join(temporary, 'data', 'posts.json'), JSON.stringify([legacy]));
    await writeFile(join(temporary, 'content', 'legacy.md'), '原始正文');
    // 子进程禁止所有出站连接；图片与音乐刷新只能得到离线失败。
    const preload = join(temporary, 'offline.mjs');
    await writeFile(preload, `import net from 'node:net';
import dns from 'node:dns';
globalThis.fetch = async () => new Response('{}', { status: 503 });
net.Socket.prototype.connect = function () { throw new Error('offline fixture: outbound connections disabled'); };
dns.promises.lookup = async () => { throw new Error('offline fixture: DNS disabled'); };
dns.lookup = (...args) => { const cb = args.at(-1); queueMicrotask(() => cb(new Error('offline fixture: DNS disabled'))); };
`);
    const reservation = createServer();
    reservation.listen(0, '127.0.0.1');
    await once(reservation, 'listening');
    const port = (reservation.address() as { port: number }).port;
    await new Promise<void>(done => reservation.close(() => done()));
    const password = randomUUID();
    const env: NodeJS.ProcessEnv = { PORT: String(port), ADMIN_USERNAME: 'fixture', ADMIN_PASSWORD: password, ENABLE_GEO_LOOKUP: 'false' };
    for (const key of ['PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP']) if (process.env[key]) env[key] = process.env[key];
    child = spawn(process.execPath, ['--import', pathToFileURL(preload).href, 'server/index.ts'], { cwd: temporary, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout!.on('data', chunk => { logs = (logs + chunk).slice(-8000); });
    child.stderr!.on('data', chunk => { logs = (logs + chunk).slice(-8000); });
    const base = `http://127.0.0.1:${port}/api`;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) throw new Error(`隔离服务启动失败: ${logs}`);
      try { if ((await fetch(`${base}/status`)).ok) break; } catch { /* 等待监听 */ }
      await new Promise(done => setTimeout(done, 50));
    }
    assert.equal((await fetch(`${base}/posts`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401);
    const login = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'fixture', password }) });
    assert.equal(login.status, 200, logs);
    const { token } = await login.json() as { token: string };
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    const request = (path: string, method = 'GET', body?: unknown) => fetch(base + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const publicList = await (await fetch(`${base}/posts`)).json() as Array<Record<string, unknown>>;
    assert.equal('content' in publicList[0]!, false);
    const created = await Promise.all(Array.from({ length: 12 }, (_, i) => request('/posts', 'POST', { slug: `parallel-${i}`, title: `并发文章 ${i}`, content: `正文 ${i}`, published: i % 2 === 0 })));
    assert.deepEqual(created.map(response => response.status), Array(12).fill(201));
    assert.equal((await (await request('/posts')).json() as unknown[]).length, 13);
    const sameSlug = await Promise.all([0, 1].map(() => request('/posts', 'POST', { slug: 'same-slug', title: '同名请求' })));
    assert.deepEqual(sameSlug.map(response => response.status).sort(), [201, 409]);
    const initial = await (await request('/posts/legacy')).json() as Record<string, unknown>;
    assert.match(String(initial.revision), /^[a-f0-9]{64}$/);
    assert.equal((await request('/posts/legacy', 'PUT', { content: '无版本不可覆盖' })).status, 428);
    assert.equal((await request('/posts/legacy', 'PUT', { title: '标题更新', content: '更新后的长正文'.repeat(1000), revision: initial.revision })).status, 200);
    const updates = await Promise.all([
      request('/posts/legacy', 'PUT', { published: false }),
      request('/posts/parallel-0', 'DELETE'),
      request('/posts', 'POST', { slug: 'during-delete', title: '删除同时新增', content: '新增正文' }),
    ]);
    assert.deepEqual(updates.map(response => response.status), [200, 200, 201]);
    const saved = await (await request('/posts/legacy')).json() as Record<string, unknown>;
    assert.equal(saved.title, '标题更新');
    assert.equal(saved.published, false);
    assert.equal(saved.content, '更新后的长正文'.repeat(1000));
    assert.equal((await fetch(`${base}/posts/legacy`)).status, 404);
    const disk = JSON.parse(await readFile(join(temporary, 'data', 'posts.json'), 'utf8')) as Array<Record<string, unknown>>;
    assert.equal(disk.length, 14);
    assert.ok(disk.every(item => !('content' in item)));
    assert.ok(disk.some(item => item.slug === 'during-delete'));
    assert.ok(!disk.some(item => item.slug === 'parallel-0'));
    const beforeInvalid = await readFile(join(temporary, 'data', 'posts.json'), 'utf8');
    for (const body of [{ title: ' ' }, { content: {} }, { published: 'false' }, { tags: [1] }]) {
      assert.equal((await request('/posts/legacy', 'PUT', body)).status, 400);
    }
    assert.equal(await readFile(join(temporary, 'data', 'posts.json'), 'utf8'), beforeInvalid);
    // 两个编辑页读到同一个完整快照：第二次写入必须被拒绝，正文和标题均不能回退。
    const editorA = await (await request('/posts/legacy')).json() as Record<string, unknown>;
    const editorB = structuredClone(editorA);
    assert.equal((await request('/posts/legacy', 'PUT', { ...editorA, title: '甲的新标题', content: '甲的新正文' })).status, 200);
    const conflict = await request('/posts/legacy', 'PUT', { ...editorB, summary: '乙的新摘要' });
    assert.equal(conflict.status, 409);
    assert.equal((await conflict.json() as { code: string }).code, 'POST_REVISION_CONFLICT');
    const latest = await (await request('/posts/legacy')).json() as Record<string, unknown>;
    assert.equal(latest.title, '甲的新标题');
    assert.equal(latest.content, '甲的新正文');
    assert.equal((await request('/posts/legacy', 'PUT', { ...latest, summary: '合并后的摘要' })).status, 200);
    await request('/auth/logout', 'POST');
    assert.equal((await request('/posts/legacy', 'PUT', { title: '登出后不可写' })).status, 401);
  } finally {
    if (child && child.exitCode === null) { const closed = once(child, 'exit'); child.kill(); await closed; }
    // 临时根目录已解析验证；不会递归进入 node_modules 的符号链接。
    assert.ok(resolve(temporary).startsWith(resolve(tmpdir()) + sep));
    await rm(temporary, { recursive: true, force: true });
  }
});
