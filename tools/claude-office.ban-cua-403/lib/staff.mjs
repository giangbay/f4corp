// The people who work here. Each one is an ordinary Claude Code agent file, so VS Code and the terminal know them too.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const LONGEST_BRIEF = 6000;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Nobody in charge sends anything out of the house without asking, whatever way of working is chosen. */
export const ASK_FIRST = [
  ...['send_message', 'reply', 'forward'].map((t) => `mcp__claude_ai_Gmail__${t}`),
  ...['slack_send_message', 'slack_schedule_message'].map((t) => `mcp__claude_ai_Slack__${t}`),
  ...['create_event', 'update_event', 'delete_event', 'respond_to_event'].map((t) => `mcp__claude_ai_Google_Calendar__${t}`),
  'mcp__claude_ai_Google_Drive__share_file',
  'mcp__claude_ai_Buffer__create_post',
];

function unquote(value) {
  if (value.startsWith('"')) { try { return String(JSON.parse(value)); } catch { /* not JSON after all */ } }
  return value.replace(/^(['"])(.*)\1$/, '$2');
}

/** Reads the simple `key: value` head of an agent file, with folded or multi-line values. Null when it is not a profile. */
export function parseProfile(text) {
  const [, head, brief] = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/.exec(text) ?? [];
  if (head === undefined) return null;
  const fields = {};
  let key = '';
  for (const line of head.split(/\r?\n/)) {
    const [, name, value] = /^([\w-]+):\s*(.*)$/.exec(line) ?? [];
    if (name) { key = name; fields[key] = /^[|>][+-]?$/.test(value) ? '' : unquote(value.trim()); }
    else if (key && /^\s+\S/.test(line)) fields[key] = `${fields[key]} ${line.trim()}`.trim();
  }
  if (!ID.test(fields.name ?? '') || !brief.trim()) return null;
  return {
    id: fields.name,
    name: fields['office-name'] || fields.name,
    title: fields['office-title'] || '',
    description: fields.description ?? '',
    model: fields.model && fields.model !== 'inherit' ? fields.model : '',
    brief: brief.trim(),
  };
}

export function writeProfile({ id, name, title, description, brief }) {
  const head = { name: id, description, 'office-name': name, 'office-title': title };
  return `---\n${Object.entries(head).map(([k, v]) => `${k}: ${k === 'name' ? v : JSON.stringify(v)}`).join('\n')}\n---\n\n${brief}\n`;
}

export async function readStaff(dir) {
  const files = (await readdir(dir).catch(() => [])).filter((n) => n.endsWith('.md')).sort();
  const people = await Promise.all(files.map((n) => readFile(path.join(dir, n), 'utf8').then(parseProfile, () => null)));
  return [...new Map(people.filter(Boolean).map((p) => [p.id, p])).values()];
}

const oneLine = (value, longest) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, longest);
const plainLetters = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Puts a candidate in order. The file name comes from the title and never collides with someone already here. */
export function tidyCandidate(raw, staff) {
  const candidate = {
    name: oneLine(raw?.name, 30),
    title: oneLine(raw?.title, 60),
    description: oneLine(raw?.description, 400),
    brief: String(raw?.brief ?? '').trim().slice(0, LONGEST_BRIEF),
  };
  if (Object.values(candidate).some((v) => !v)) throw new Error('Hồ sơ còn thiếu thông tin.');
  const base = plainLetters(candidate.title).slice(0, 40).replace(/-+$/, '') || 'nhan-vien';
  const taken = new Set(staff.map((p) => p.id));
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  return { id, ...candidate };
}

/** Never writes over a file that is already there. */
export async function hire(dir, candidate) {
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${candidate.id}.md`), writeProfile(candidate), { flag: 'wx' });
}

/** What the person in charge is told, on top of everything Claude Code already knows. */
export function introduce({ name, title, brief }) {
  return `# Người phụ trách

Trong Văn phòng Claude, bạn là ${name}${title ? `, ${title}` : ''}, người phụ trách cuộc trò chuyện này. Mọi trao đổi trước đây coi như đã được bàn giao cho bạn: đọc lại và làm tiếp, đừng bắt người dùng kể lại. Khi được hỏi bạn là ai, nói tên và công việc; bạn vẫn là Claude, đừng nhận là người thật. Việc ngoài chuyên môn thì vẫn làm nếu làm tốt được, nếu không thì nói rõ để người dùng đổi người phụ trách.

Việc nào cũng có hạn: trước khi bắt tay vào làm, nói một câu bao giờ xong, tính theo tốc độ của chính bạn, rồi làm luôn trong cùng lượt đó. Thấy sắp trễ thì báo ngay kèm hạn mới. Câu hỏi trả lời được ngay thì không cần báo hạn.

${brief}`;
}
