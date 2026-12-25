// Writes a backup file with made-up sessions, for the check with a real Google account (docs/architecture.md).
//   cd app && node scripts/many-sessions.mjs /tmp/many-sessions.json [300]
import { writeFileSync } from 'node:fs';
import { runnerImport } from 'vite';

const [file, count = '300'] = process.argv.slice(2);
const n = Number(count);
if (!file || !Number.isInteger(n) || n < 1) {
  console.error('Usage: node scripts/many-sessions.mjs FILE [COUNT]');
  process.exit(1);
}
const load = async (path) =>
  (await runnerImport(new URL(path, import.meta.url).pathname)).module;
const { mkSession } = await load('../src/lib/testkit.ts');
const { exportJson, parseExport } = await load('../src/lib/storage.ts');

const text = exportJson(
  Array.from({ length: n }, (_, i) =>
    mkSession(
      `made-up-${i + 1}`,
      new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
      { f0MedianHz: 150 + (i % 100) },
    ),
  ),
);
if (parseExport(text).length !== n) throw new Error('The file is not valid.');
writeFileSync(file, text);
console.log(`${n} made-up sessions in ${file}`);
