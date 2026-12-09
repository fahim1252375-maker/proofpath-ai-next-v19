import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const packageRoot = path.join(process.cwd(), 'catalogue/research/global/execution-slice-6.6-disposable-rehearsal-20261207');
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const files = [];
async function collect(dir, prefix = '') { for (const entry of await readdir(dir, { withFileTypes: true })) { if (entry.name === 'SHA256SUMS.txt') continue; const relative = path.join(prefix, entry.name); if (entry.isDirectory()) await collect(path.join(dir, entry.name), relative); else files.push(`${sha256(await readFile(path.join(dir, entry.name)))}  ${relative}`); } }
await collect(packageRoot); await writeFile(path.join(packageRoot, 'SHA256SUMS.txt'), `${files.sort().join('\n')}\n`); console.log(JSON.stringify({ packageRoot, files: files.length, hashes_written: true }));
