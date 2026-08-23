import { readFile } from 'node:fs/promises';
import path from 'node:path';

import {
  assertSafeCapabilityRecord,
  evaluateMusicCapability,
} from '../server/music/capability.js';

const recordPath = path.resolve(process.cwd(), process.argv[2] ?? 'data/music-capability.json');

try {
  const record = JSON.parse(await readFile(recordPath, 'utf8'));
  assertSafeCapabilityRecord(record);
  const result = evaluateMusicCapability(record);

  process.stdout.write(`${JSON.stringify({
    status: result.status,
    checkedAt: record.checkedAt,
    missingCriteria: result.missingCriteria,
  })}\n`);
  process.exitCode = result.status === 'passed' ? 0 : 2;
} catch {
  process.stderr.write('MUSIC_CAPABILITY_RECORD_INVALID\n');
  process.exitCode = 1;
}
