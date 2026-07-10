import { mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

mkdirSync('release', { recursive: true });
const executable = process.platform === 'win32' ? 'gpx-motion.exe' : 'gpx-motion';
const result = spawnSync('go', [
  'build',
  '-trimpath',
  '-ldflags=-s -w',
  '-o',
  join('release', executable),
  '.'
], { stdio: 'inherit', shell: false });

if (result.error) {
  console.error(`Не удалось запустить Go: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
