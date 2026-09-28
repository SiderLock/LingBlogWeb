/**
 * 文件原子写与按路径互斥锁——服务端各数据文件共用的唯一真源。
 *
 * 背景：index / analytics / image-cache / music cache 各自实现了一套
 * 「写 .tmp → move 覆盖」，锁语义还不一致。这里收成一份：
 * - `withFileLock`：同一路径的写操作串行（进程内 Promise 链）
 * - `writeJSONAtomic` / `writeFileAtomic` / `writeBufferAtomic`：临时文件 + 原子替换
 */
import { dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import fs from 'fs-extra';

const { ensureDir, move, writeFile, writeJSON } = fs;

const writeLocks = new Map<string, Promise<unknown>>();

export async function withFileLock<T>(
  filePath: string,
  action: () => Promise<T>,
): Promise<T> {
  const previous = writeLocks.get(filePath) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  writeLocks.set(filePath, current);
  await previous.catch(() => undefined);
  try {
    return await action();
  } finally {
    release();
    if (writeLocks.get(filePath) === current) {
      writeLocks.delete(filePath);
    }
  }
}

function tempPathFor(filePath: string): string {
  return `${filePath}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
}

export async function writeJSONAtomic(
  filePath: string,
  data: unknown,
  { locked = false, spaces = 2 }: { locked?: boolean; spaces?: number } = {},
): Promise<void> {
  const write = async () => {
    await ensureDir(dirname(filePath));
    const tempPath = tempPathFor(filePath);
    await writeJSON(tempPath, data, { spaces });
    await move(tempPath, filePath, { overwrite: true });
  };
  return locked ? write() : withFileLock(filePath, write);
}

export async function writeFileAtomic(
  filePath: string,
  data: string | Buffer,
  encoding: BufferEncoding = 'utf-8',
): Promise<void> {
  return withFileLock(filePath, async () => {
    await ensureDir(dirname(filePath));
    const tempPath = tempPathFor(filePath);
    await writeFile(tempPath, data, encoding);
    await move(tempPath, filePath, { overwrite: true });
  });
}

export async function writeBufferAtomic(filePath: string, data: Buffer): Promise<void> {
  return withFileLock(filePath, async () => {
    await ensureDir(dirname(filePath));
    const tempPath = join(dirname(filePath), `${process.pid}.${randomBytes(6).toString('hex')}.tmp`);
    await writeFile(tempPath, data);
    await move(tempPath, filePath, { overwrite: true });
  });
}
