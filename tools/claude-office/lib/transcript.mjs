// Turns Claude Code transcript lines (.jsonl) into a short, readable conversation.
import { open, stat } from 'node:fs/promises';
import path from 'node:path';
import { contentIn, isLateWord, pictureIn, picturesSaid } from './pictures.mjs';

const MAX_ITEMS = 60; // of what was said, and as many of what was done: a long job must not push the conversation out
const MAX_STEPS = 400;
const FIRST_READ = 2 * 1024 * 1024;
const WIDER_READ = 16 * 1024 * 1024;

const clip = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
const baseName = (file) => String(file ?? '').split(/[\\/]/).filter(Boolean).pop() ?? '';

/** Markdown to plain text: enough for a speech bubble. */
export function plain(markdown) {
  return String(markdown ?? '')
    .replace(/^```[^\n]*$/gm, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** What the person actually typed, without the context blocks that apps attach. */
export function cleanRequest(raw) {
  const text = String(raw ?? '');
  const command = text.match(/<command-name>([\s\S]*?)<\/command-name>/);
  if (command) {
    const args = text.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1] ?? '';
    return `${command[1].trim()} ${args.trim()}`.trim();
  }
  return text
    .replace(/<(system-reminder|ide_[a-z_]+|local-command-[a-z]+|command-message|task-notification|noi-mieng)\b[^>]*>[\s\S]*?<\/\1>/g, '')
    .replace(/<\/?pasted_content\b[^>]*>/g, '')
    .trim();
}

/** One tool call, said the way a colleague would say it. Null means bookkeeping: do not show it. */
export function describeTool(name, input = {}) {
  const i = input ?? {};
  switch (name) {
    case 'Bash':
    case 'PowerShell':
      return `Chạy lệnh: ${clip(String(i.description || i.command || ''), 140)}`;
    case 'Read':
      return `Đọc ${baseName(i.file_path)}`;
    case 'Write':
      if (/[\\/]\.claude[\\/]plans[\\/]/.test(i.file_path)) return 'Viết bản kế hoạch';
      return `Viết ${baseName(i.file_path)}`;
    case 'Edit':
    case 'MultiEdit':
      return `Sửa ${baseName(i.file_path)}`;
    case 'NotebookEdit':
      return `Sửa ${baseName(i.notebook_path)}`;
    case 'Grep':
    case 'Glob':
      return `Tìm “${clip(String(i.pattern ?? ''), 80)}” trong mã nguồn`;
    case 'WebSearch':
      return `Tra cứu web: ${clip(String(i.query ?? ''), 100)}`;
    case 'WebFetch': {
      let host = 'web';
      try { host = new URL(i.url).hostname; } catch { /* keep the generic word */ }
      return `Đọc trang ${host}`;
    }
    case 'Agent':
    case 'Task':
      return `Giao việc cho trợ lý: ${clip(String(i.description ?? ''), 100)}`;
    case 'SendMessage':
      return `Nhắn cho phiên khác: ${clip(String(i.to ?? ''), 60)}`;
    case 'Skill':
      return `Mở kỹ năng ${String(i.skill ?? '').split(':').pop()}`;
    case 'AskUserQuestion':
      return `Hỏi bạn: ${clip(String(i.questions?.[0]?.question ?? ''), 200)}`;
    case 'ExitPlanMode':
      return 'Chờ bạn duyệt kế hoạch';
    case 'ToolSearch':
    case 'TodoWrite':
      return null;
  }
  if (name.startsWith('mcp__ccd_turn__')) return null;
  if (/^mcp__(Claude_Browser|claude-in-chrome)__/.test(name)) return 'Dùng trình duyệt';
  if (name.startsWith('mcp__computer-use__')) return 'Thao tác trên màn hình';
  return `Dùng công cụ ${name.split('__').pop().replaceAll(/[_-]+/g, ' ')}`;
}

const ASKS_YOU = new Set(['AskUserQuestion', 'ExitPlanMode']);
const KINDS = {
  Read: 'read', Grep: 'read', Glob: 'read',
  Write: 'edit', Edit: 'edit', MultiEdit: 'edit', NotebookEdit: 'edit',
  Bash: 'run', PowerShell: 'run',
};

/** Which lane of the wall display a tool call belongs to. */
export const kindOf = (name) => (ASKS_YOU.has(name) ? 'ask' : KINDS[name] ?? 'other');

export class Conversation {
  title = '';
  aiTitle = '';
  cwd = '';
  branch = '';
  model = '';
  request = '';
  reply = '';
  lastAt = 0;
  items = [];
  #steps = [];
  #files = new Set();
  #count = { steps: 0, failed: 0 };
  #pending = new Map();

  /** @param where {number} the byte where the record starts, to find its pictures again */
  push(record, where = 0) {
    if (!record || typeof record !== 'object') return;
    if (record.type === 'custom-title') { this.title = record.customTitle || this.title; return; }
    if (record.type === 'ai-title') { this.aiTitle = record.aiTitle || this.aiTitle; return; }
    if (record.type !== 'user' && record.type !== 'assistant' && !isLateWord(record)) return;
    if (record.isSidechain) return;

    if (record.cwd) this.cwd = record.cwd;
    if (record.gitBranch) this.branch = record.gitBranch;
    const at = Date.parse(record.timestamp) || this.lastAt;
    this.lastAt = Math.max(this.lastAt, at);

    const content = contentIn(record);
    const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : content ?? [];
    if (record.type === 'assistant') this.#fromClaude(record, blocks, at);
    else this.#fromUser(record, blocks, at, where);
  }

  #fromUser(record, blocks, at, where) {
    for (const block of blocks) {
      if (block.type !== 'tool_result') continue;
      const item = this.#pending.get(block.tool_use_id)?.item;
      if (item) item.end = at;
      if (item && block.is_error) {
        item.failed = true;
        this.#count.failed += 1;
      }
      this.#pending.delete(block.tool_use_id);
    }
    if (record.isMeta || record.isCompactSummary) return;
    const origin = record.origin ?? record.attachment?.origin;
    if (origin && origin.kind !== 'human') return;

    const text = cleanRequest(blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n'));
    if (text.startsWith('[Request interrupted')) {
      this.#dropPending(at);
      this.#add({ who: 'note', text: 'Bạn đã dừng Claude giữa chừng', at });
      return;
    }
    const pictures = blocks.filter((b) => b.type === 'image').length;
    const shown = text || picturesSaid(pictures);
    if (!shown) return;
    if (!isLateWord(record)) { // a word in the middle of a job adds to it; the job and its running steps go on
      this.#dropPending(at);
      this.#files.clear();
      this.#count = { steps: 0, failed: 0 };
      this.request = clip(shown, 600);
      this.reply = '';
    }
    this.#add({ who: 'you', text: clip(shown, 4000), at, ...(pictures ? { pictures, where } : {}) });
  }

  #fromClaude(record, blocks, at) {
    const model = record.message?.model;
    if (model && model !== '<synthetic>') this.model = model;
    for (const block of blocks) {
      if (block.type === 'text' && block.text?.trim()) {
        const text = plain(block.text);
        this.reply = clip(text, 600);
        this.#add({ who: 'claude', text: clip(text, 6000), at });
      } else if (block.type === 'tool_use') {
        const text = describeTool(block.name, block.input);
        const item = text ? { who: 'tool', kind: kindOf(block.name), text, at } : null;
        if (item) {
          this.#add(item);
          this.#steps.push(item);
          if (this.#steps.length > MAX_STEPS) this.#steps.shift();
          this.#count.steps += 1;
          const file = item.kind === 'edit' && (block.input?.file_path ?? block.input?.notebook_path);
          if (file) this.#files.add(String(file).replaceAll('/', '\\').toLowerCase());
        }
        this.#pending.set(block.id, { name: block.name, item });
      }
    }
  }

  #add(item) {
    this.items.push(item);
    const alike = this.items.filter((i) => (i.who === 'tool') === (item.who === 'tool'));
    if (alike.length > MAX_ITEMS) this.items.splice(this.items.indexOf(alike[0]), 1);
  }

  /** Steps whose result never came: the person stopped Claude or moved on. */
  #dropPending(at) {
    for (const { item } of this.#pending.values()) if (item) item.end = at;
    this.#pending.clear();
  }

  /** True while a question or a plan is on the table, waiting for the person. */
  get asking() {
    return [...this.#pending.values()].some((p) => ASKS_YOU.has(p.name));
  }

  /** Everything running right now, oldest first, assuming the session is busy. */
  get doing() {
    const open = [...this.#pending.values()].filter((p) => p.item);
    if (open.length) return open.map(({ item: { text, kind, at } }) => ({ text, kind, at }));
    const text = this.items.at(-1)?.who === 'you' ? 'Đọc yêu cầu của bạn' : 'Suy nghĩ bước tiếp theo';
    return [{ text, kind: 'think', at: this.lastAt }];
  }

  /** What Claude is doing right now, in one line. */
  get activity() { return this.doing.at(-1).text; }

  /** Progress on the current request. */
  get tally() { return { ...this.#count, files: this.#files.size }; }

  /** Steps that were still running at some point after this moment. A step without `end` is running. */
  stepsSince(moment) {
    return this.#steps
      .filter((s) => !s.end || s.end >= moment)
      .map(({ kind, text, at, end, failed }) => ({ kind, text: clip(text, 90), at, end, failed }));
  }
}

/** Follows one transcript. Reads only the tail at first, then only what was appended. */
export class TranscriptTail {
  conversation = new Conversation();
  revision = 0;
  #file;
  #offset = -1;
  #rest = Buffer.alloc(0);

  constructor(file) { this.#file = path.resolve(file); }

  async poll() {
    const { size } = await stat(this.#file);
    if (size === this.#offset) return false;
    if (this.#offset < 0 || size < this.#offset) {
      await this.#restart(size, FIRST_READ);
      if (!this.conversation.request && size > FIRST_READ) await this.#restart(size, WIDER_READ);
    } else {
      await this.#read(this.#offset, size, false);
    }
    this.revision += 1;
    return true;
  }

  async #restart(size, window) {
    this.conversation = new Conversation();
    this.#rest = Buffer.alloc(0);
    const start = Math.max(0, size - window);
    await this.#read(start, size, start > 0);
  }

  async #read(from, to, dropFirstLine) {
    const chunk = Buffer.alloc(to - from);
    const handle = await open(this.#file, 'r');
    let got = 0;
    try {
      while (got < chunk.length) {
        const { bytesRead } = await handle.read(chunk, got, chunk.length - got, from + got);
        if (!bytesRead) break;
        got += bytesRead;
      }
    } finally {
      await handle.close();
    }
    this.#offset = from + got;

    const data = Buffer.concat([this.#rest, chunk.subarray(0, got)]);
    const origin = from - this.#rest.length;
    let start = dropFirstLine ? data.indexOf(10) + 1 : 0;
    for (let end = data.indexOf(10, start); end !== -1; end = data.indexOf(10, start)) {
      this.#line(data.subarray(start, end), origin + start);
      start = end + 1;
    }
    this.#rest = Buffer.from(data.subarray(start));
  }

  /** Pictures stay on disk until someone looks at them. Only messages in the conversation can be asked for. */
  async picture(where, index) {
    if (!this.conversation.items.some((i) => i.where === where && index < i.pictures)) return null;
    const handle = await open(this.#file, 'r');
    try {
      const chunks = [];
      for (let at = where; ;) {
        const { bytesRead, buffer } = await handle.read(Buffer.alloc(1 << 20), 0, 1 << 20, at);
        const end = buffer.subarray(0, bytesRead).indexOf(10);
        chunks.push(buffer.subarray(0, end < 0 ? bytesRead : end));
        if (end >= 0 || !bytesRead) break;
        at += bytesRead;
      }
      return pictureIn(JSON.parse(Buffer.concat(chunks).toString('utf8')), index);
    } finally { await handle.close(); }
  }

  #line(bytes, where) {
    // API request dumps are huge and carry nothing we show.
    if (!bytes.length || bytes.subarray(0, 32).includes('"api-request')) return;
    let record;
    try { record = JSON.parse(bytes.toString('utf8')); } catch { return; }
    this.conversation.push(record, where);
  }
}
