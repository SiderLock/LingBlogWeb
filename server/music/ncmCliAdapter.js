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

