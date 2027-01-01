// The key to the office. The desktop shortcut hands it to the window it opens; without it a page can look but not give orders.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';

const KEY_FILE = path.join(process.env.LOCALAPPDATA ?? path.join(homedir(), '.local', 'state'), 'claude-office', 'key');

export async function officeKey(file = KEY_FILE) {
  const kept = async () => (await readFile(file, 'utf8').catch(() => '')).trim();
  const key = await kept();
  if (/^[0-9a-f]{48}$/.test(key)) return key;
  const fresh = randomBytes(24).toString('hex');
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, fresh, { mode: 0o600 });
  return kept(); // if the server and the shortcut both just made one, both read back the last
}

export function fits(key, given) {
  const [a, b] = [Buffer.from(key), Buffer.from(String(given ?? ''))];
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Orders come only from our own page: right address, right origin, right key. Returns the reason to refuse, or ''. */
export function refuse(headers, key) {
  const host = headers.host ?? '';
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) return 'sai địa chỉ';
  if (headers.origin !== `http://${host}`) return 'không phải trang của văn phòng';
  if (!/^application\/json\b/.test(headers['content-type'] ?? '')) return 'sai kiểu dữ liệu';
  if (!fits(key, headers['x-office-key'])) return 'thiếu khóa';
  return '';
}
