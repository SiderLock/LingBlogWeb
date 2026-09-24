import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertSafeCapabilityRecord, evaluateMusicCapability } from '../server/music/capability.ts';
import { findMusicScopeViolations, scopeGuardExitCode } from '../server/music/scopeGuard.ts';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDirectory, '..');
const recordPath = path.join(repoRoot, 'data/music-capability.json');

try {
  const record = JSON.parse(await readFile(recordPath, 'utf8'));
  assertSafeCapabilityRecord(record);
  const capability = evaluateMusicCapability(record);
  const violations = await findMusicScopeViolations({
    repoRoot,
    capabilityStatus: capability.status,
    metadataStatus: capability.metadataStatus,
    streamStatus: capability.streamStatus,
  });

  process.stdout.write(`${JSON.stringify({
    status: capability.status,
    metadataStatus: capability.metadataStatus,
    streamStatus: capability.streamStatus,
    violations,
  })}\n`);
  process.exitCode = scopeGuardExitCode(violations);
} catch {
  process.stderr.write('MUSIC_SCOPE_GUARD_INVALID\n');
  process.exitCode = 1;
}
