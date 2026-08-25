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

  async function run(args) {
    try {
      const result = await execFileImpl(process.execPath, [cliEntry, ...args], {
        encoding: 'utf8',
        maxBuffer: 1024 * 1024,
        shell: false,
        timeout: 10_000,
        windowsHide: true,
      });
      return parseProviderJson(result.stdout);
    } catch (error) {
      if (error instanceof MusicMetadataProviderError) {
        throw error;
      }
      console.warn(`[music] ncm-cli ${args.join(' ')} 失败: ${describeExecFailure(error)}`);
      throw new MusicMetadataProviderError('MUSIC_PROVIDER_UNAVAILABLE');
    }
  }

  return Object.freeze({
    async checkLogin() {
      const result = await run(['login', '--check']);
      return { loggedIn: result.success === true };
    },

    async fetchDaily(limit = 30) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 40) {
        throw new TypeError('limit must be an integer from 1 to 40');
      }
      return run(['recommend', 'daily', '--limit', String(limit), '--output', 'json']);
    },
  });
}

