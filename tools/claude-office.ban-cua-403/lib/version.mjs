// Fingerprint of the server code on disk and of where it lives, so a freshly opened window never lands on an office still running older code or a copy.
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LIB = path.dirname(fileURLToPath(import.meta.url));

export async function codeVersion() {
  const names = (await readdir(LIB)).filter((n) => n.endsWith('.mjs')).sort();
  const files = [path.join(LIB, '..', 'server.mjs'), ...names.map((n) => path.join(LIB, n))];
  const hash = createHash('sha256').update(LIB);
  for (const file of files) hash.update(await readFile(file));
  return hash.digest('hex').slice(0, 12);
}
