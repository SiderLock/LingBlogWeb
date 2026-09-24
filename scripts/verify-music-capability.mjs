import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  assertSafeCapabilityRecord,
  capabilityStatusToExitCode,
  evaluateMusicCapability,
} from '../server/music/capability.ts';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const defaultRecordPath = path.resolve(scriptDirectory, '../data/music-capability.json');
const recordPath = process.argv[2]
  ? path.resolve(process.cwd(), process.argv[2])
  : defaultRecordPath;

try {
  const record = JSON.parse(await readFile(recordPath, 'utf8'));
  assertSafeCapabilityRecord(record);
  const result = evaluateMusicCapability(record);

  process.stdout.write(`${JSON.stringify({
    status: result.status,
    checkedAt: record.checkedAt,
    missingCriteria: result.missingCriteria,
  })}\n`);
  process.exitCode = capabilityStatusToExitCode(result.status);
} catch {
  process.stderr.write('MUSIC_CAPABILITY_RECORD_INVALID\n');
  process.exitCode = 1;
}
