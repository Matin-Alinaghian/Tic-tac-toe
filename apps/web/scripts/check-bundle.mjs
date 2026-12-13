/**
 * Asset budget check. Reads `dist`, gzips every JS/CSS file and fails when a
 * file or the whole bundle grows past its limit. Run after `bun run build`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = new URL('../dist/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

// Per-file and whole-bundle budgets, in gzip bytes. The entry chunk carries
// React, the router and the data library; every page is split out of it.
const LIMITS = {
  entry: 135 * 1024,
  chunk: 25 * 1024,
  css: 40 * 1024,
  total: 230 * 1024,
};

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(js|css)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function human(bytes) {
  return `${(bytes / 1024).toFixed(1)} kB`;
}

let files;
try {
  statSync(DIST);
  files = walk(DIST);
} catch {
  console.error('No dist folder. Run `bun run build` first.');
  process.exit(1);
}

let total = 0;
let failed = false;
const rows = [];

for (const file of files) {
  const gzip = gzipSync(readFileSync(file)).length;
  total += gzip;
  const isCss = file.endsWith('.css');
  const isEntry = /[\\/]index-[^\\/]+\.js$/.test(file);
  const limit = isCss ? LIMITS.css : isEntry ? LIMITS.entry : LIMITS.chunk;
  const label = file.slice(DIST.length);
  const over = gzip > limit;
  if (over) failed = true;
  rows.push(`${over ? 'FAIL' : ' ok '}  ${label.padEnd(38)} ${human(gzip).padStart(9)}  (limit ${human(limit)})`);
}

rows.sort();
for (const row of rows) console.log(row);

const totalOver = total > LIMITS.total;
if (totalOver) failed = true;
console.log(`\nTotal gzip: ${human(total)} (limit ${human(LIMITS.total)})`);

if (failed) {
  console.error('Asset budget exceeded.');
  process.exit(1);
}
