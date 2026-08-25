import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { promisify } from 'node:util';

const require = createRequire(import.meta.url);
const packagePath = require.resolve('@music163/ncm-cli/package.json');
const DEFAULT_CLI_ENTRY = path.join(path.dirname(packagePath), 'dist', 'index.js');
const defaultExecFile = promisify(execFile);

export class MusicMetadataProviderError extends Error {
  constructor(code) {
    super(code === 'MUSIC_PROVIDER_INVALID_RESPONSE'
      ? 'Music provider returned an invalid response'
      : 'Music provider is unavailable');
    this.name = 'MusicMetadataProviderError';
    this.code = code;
  }
}

function parseProviderJson(stdout) {
  try {
    const value = JSON.parse(stdout);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new TypeError('provider response must be an object');
    }
    return value;
  } catch {
    throw new MusicMetadataProviderError('MUSIC_PROVIDER_INVALID_RESPONSE');
  }
}

// 底层失败摘要：只记退出码/信号与 stderr 首行片段，不落 stdout（体积大且含业务数据）。
// 此前 provider 失败被整体吞成 MUSIC_PROVIDER_UNAVAILABLE，服务端日志毫无线索——
// 「服务器上装好并登录了 ncm-cli 却拿不到歌单」这类问题完全不可诊断。
function describeExecFailure(error) {
  if (!error || typeof error !== 'object') return '';
  const parts = [];
  if (typeof error.code === 'string' || typeof error.code === 'number') parts.push(`code=${error.code}`);
  if (error.signal) parts.push(`signal=${error.signal}`);
  if (error.killed) parts.push('timeout-killed=true');
  const stderr = typeof error.stderr === 'string' ? error.stderr.replace(/\s+/g, ' ').trim() : '';
  if (stderr) parts.push(`stderr="${stderr.slice(0, 160)}"`);
  if (parts.length === 0 && error.message) parts.push(error.message);
  return parts.join(' ');
}

export function createNcmCliAdapter({
  execFileImpl = defaultExecFile,
  cliEntry = DEFAULT_CLI_ENTRY,
} = {}) {
  if (typeof execFileImpl !== 'function') {
    throw new TypeError('execFileImpl must be a function');
  }
  if (typeof cliEntry !== 'string' || cliEntry.trim() === '') {
    throw new TypeError('cliEntry must be a non-empty path');
  }

  // 每次真实调用都留痕：命令、耗时、stdout 体量。成功失败各一条，
  // 服务端 `grep '\[music\]'` 即可还原完整调用时间线。
  async function run(args) {
    const startedAt = Date.now();
    const commandLabel = args.join(' ');
    try {
      const result = await execFileImpl(process.execPath, [cliEntry, ...args], {
        encoding: 'utf8',
        maxBuffer: 1024 * 1024,
        shell: false,
        // 实测跨网段下 CLI 单次往返可达 17s+（user+sys 仅 1.4s，其余为网络等待），
        // 原 10s 会把每次调用都杀在成功前——这正是「装好也登录了却拿不到歌单」的元凶。
        // 放宽到 30s：请求路径有 stale 快照兜底，调度预热也不受此上限约束。
        timeout: 30_000,
        windowsHide: true,
      });
      const stdoutBytes = Buffer.byteLength(result.stdout ?? '', 'utf8');
      console.log(`[music] ncm-cli ${commandLabel} ← ${Date.now() - startedAt}ms stdout=${stdoutBytes}B`);
      return parseProviderJson(result.stdout);
    } catch (error) {
      if (error instanceof MusicMetadataProviderError) {
        throw error;
      }
      const elapsed = Date.now() - startedAt;
      console.warn(`[music] ncm-cli ${commandLabel} 失败(${elapsed}ms): ${describeExecFailure(error)}`);
      throw new MusicMetadataProviderError('MUSIC_PROVIDER_UNAVAILABLE');
    }
  }

  return Object.freeze({
    async checkLogin() {
      const result = await run(['login', '--check']);
      const loggedIn = result.success === true;
      if (!loggedIn) {
        // CLI 的未登录原因（如「未登录，请执行 ncm-cli login 完成登录」）原样透传到日志；
        // 返回结构保持 spec 契约 {loggedIn} 不变。
        console.warn(`[music] 登录检查未通过: ${typeof result.message === 'string' ? result.message : 'success!=true'}`);
      }
      return { loggedIn };
    },

    async fetchDaily(limit = 30) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 40) {
        throw new TypeError('limit must be an integer from 1 to 40');
      }
      const result = await run(['recommend', 'daily', '--limit', String(limit), '--output', 'json']);
      // 契约体检：normalize 只接受 code=200 + data 数组；不符时把实际顶层结构打进日志，
      // CLI 版本差异（字段改名/嵌套层级变化）一眼可见，不必猜。
      const dataShape = Array.isArray(result.data)
        ? `tracks=${result.data.length}`
        : `data=${result.data === undefined ? '缺失' : Array.isArray(result.data) ? 'array' : typeof result.data}`;
      console.log(`[music] ncm-cli recommend daily 契约: code=${result.code} ${dataShape} keys=[${Object.keys(result).sort().join(',')}]`);
      return result;
    },
  });
}

