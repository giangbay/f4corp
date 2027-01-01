// A Claude that works for this office: one background process per conversation started or continued from the window.
// It speaks the line-by-line JSON of `claude -p`, the same way the VS Code extension does.
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { contentOf } from './pictures.mjs';
import { ASK_FIRST, introduce } from './staff.mjs';
import { describeTool } from './transcript.mjs';

/** What the window may choose, and what each choice is called once Claude is running. */
export const MODES = { manual: 'default', acceptEdits: 'acceptEdits', auto: 'auto', plan: 'plan' };
const modeCalled = (name) => Object.keys(MODES).find((mode) => MODES[mode] === name);

const LONGEST_DETAIL = 6000;
const DRAFT_LINGERS = 400;

const versionOf = (name) => (name.match(/claude-code-(\d+)\.(\d+)\.(\d+)/) ?? []).slice(1).map(Number);
const newer = (a, b) => { const [x, y] = [versionOf(a), versionOf(b)]; return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; };

/** The installed command line, or the one inside the newest VS Code extension. Looked up each time: updates move it. */
export async function findClaude(home = homedir()) {
  const command = process.platform === 'win32' ? 'claude.exe' : 'claude';
  const places = [process.env.CLAUDE_OFFICE_CLI, path.join(home, '.local', 'bin', command)];
  for (const editor of ['.vscode', '.vscode-insiders', '.cursor']) {
    const dir = path.join(home, editor, 'extensions');
    const names = (await readdir(dir).catch(() => [])).filter((n) => n.startsWith('anthropic.claude-code-')).sort(newer);
    places.push(...names.map((n) => path.join(dir, n, 'resources', 'native-binary', command)));
  }
  const found = places.find((p) => p && existsSync(p));
  if (!found) return null;
  return /\.m?js$/.test(found) ? [process.execPath, found] : [found];
}

/** Everything the person needs to see before saying yes. Cutting is said out loud, never silent. */
export function detailOf(tool, input = {}) {
  const i = input ?? {};
  let text;
  if (tool === 'Bash' || tool === 'PowerShell') text = i.command;
  else if (tool === 'Write') text = `${i.file_path}\n\n${i.content}`;
  else if (tool === 'Edit') text = `${i.file_path}\n\nBỏ${i.replace_all ? ' ở mọi chỗ' : ''}:\n${i.old_string}\n\nThay bằng:\n${i.new_string}`;
  else if (tool === 'ExitPlanMode') text = i.plan;
  else text = Object.entries(i).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v, null, 2)}`).join('\n');
  text = String(text ?? '');
  return text.length > LONGEST_DETAIL ? `${text.slice(0, LONGEST_DETAIL)}\n\n(còn ${text.length - LONGEST_DETAIL} ký tự chưa hiện)` : text;
}

/** Emits `change` when its state changes and `draft` as words arrive. */
export class HostedClaude extends EventEmitter {
  busy = false;
  error = '';
  draft = '';
  result = ''; // the last words of the last job
  mode;
  lastUsed = Date.now();
  closed = false;
  #child;
  #rest = '';
  #asks = new Map();
  #stopping = false;
  #complaints = '';
  #count = 0;
  #ready = Promise.withResolvers();

  /** @param options {{id: string, cwd: string, mode: string, name?: string, continues?: string, copies?: string, person?: object}} */
  constructor(command, { id, cwd, mode, name, continues, copies, person }, start = spawn) {
    super();
    this.id = id;
    this.staff = person?.id ?? '';
    this.mode = mode;
    const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
      '--permission-prompt-tool', 'stdio', '--permission-mode', mode];
    if (continues) args.push('--resume', continues);
    else if (copies) args.push('--resume', copies, '--fork-session', '--session-id', id);
    else args.push('--session-id', id);
    if (name) args.push(`--name=${name}`);
    if (person) {
      // Without the snapshot switched off, an old conversation keeps the instructions it was born with and never meets the new person.
      args.push('--system-prompt-snapshot', 'off', `--append-system-prompt=${introduce(person)}`, '--settings', JSON.stringify({ permissions: { ask: ASK_FIRST } }));
      if (person.model) args.push(`--model=${person.model}`);
    }
    // Opened from inside another Claude session, this one must not think it is that session.
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^CLAUDE(CODE$|_CODE_)/i.test(key)));
    this.#child = start(command[0], [...command.slice(1), ...args], { cwd, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    this.#child.stdout.setEncoding('utf8');
    this.#child.stdout.on('data', (chunk) => this.#read(chunk));
    this.#child.stderr.setEncoding('utf8');
    this.#child.stderr.on('data', (chunk) => { this.#complaints = (this.#complaints + chunk).slice(-600); });
    this.#child.stdin.on('error', () => {}); // the exit handler tells the story
    this.#child.on('error', (error) => { this.#complaints = error.message; this.#gone(1); });
    this.#child.on('exit', (code) => this.#gone(code));
    this.#ready.promise.catch(() => {});
  }

  get pid() { return this.#child.pid; }
  /** Settles once Claude has the conversation open; rejects if it never gets that far. */
  get ready() { return this.#ready.promise; }
  /** The last job was cut short by the person. */
  get stopped() { return this.#stopping; }
  /** Questions and permissions on the table. */
  get asks() { return [...this.#asks.values()].map(({ input, ...shown }) => shown); }

  say(text, pictures = []) {
    this.error = '';
    this.result = '';
    this.busy = true;
    this.#stopping = false;
    this.lastUsed = Date.now();
    this.#send({ type: 'user', message: { role: 'user', content: contentOf(text, pictures) } });
    this.emit('change');
  }

  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.#control({ subtype: 'set_permission_mode', mode: MODES[mode] });
  }

  stop() {
    this.#stopping = true;
    this.#control({ subtype: 'interrupt' });
  }

  /** @returns false when that question is no longer on the table. */
  answer(request, { allow, answers }) {
    const ask = this.#asks.get(request);
    if (!ask) return false;
    this.#asks.delete(request);
    this.lastUsed = Date.now();
    const response = allow
      ? { behavior: 'allow', updatedInput: ask.questions ? { ...ask.input, answers } : ask.input }
      : { behavior: 'deny', message: ask.questions ? 'Người dùng bỏ qua câu hỏi này.' : 'Người dùng không cho phép. Hãy hỏi lại hoặc làm cách khác.' };
    this.#send({ type: 'control_response', response: { subtype: 'success', request_id: request, response } });
    this.emit('change');
    return true;
  }

  /** Lets Claude finish writing its records, then it leaves by itself. */
  close() {
    this.closed = true;
    this.#child.stdin.end();
  }

  #send(message) { this.#child.stdin.write(`${JSON.stringify(message)}\n`); }
  #control(request) { this.#send({ type: 'control_request', request_id: `office-${this.#count += 1}`, request }); }

  #read(chunk) {
    const lines = (this.#rest + chunk).split('\n');
    this.#rest = lines.pop();
    for (const line of lines) {
      let message;
      try { message = JSON.parse(line); } catch { continue; }
      this.#hear(message);
    }
  }

  #hear(message) {
    if (message.type === 'stream_event') {
      if (message.parent_tool_use_id) return;
      if (message.event.type === 'message_start') this.#setDraft('');
      else if (message.event.delta?.type === 'text_delta') this.#setDraft(this.draft + message.event.delta.text);
    } else if (message.type === 'assistant') {
      // The finished message reaches the page through the transcript a moment later.
      const said = this.draft;
      if (said && !message.parent_tool_use_id) setTimeout(() => { if (this.draft === said) this.#setDraft(''); }, DRAFT_LINGERS).unref();
    } else if (message.type === 'system' && message.subtype === 'init') {
      this.#ready.resolve();
    } else if (message.type === 'system' && message.subtype === 'status') {
      // Claude changes how it works by itself too: an approved plan ends the planning.
      const mode = modeCalled(message.permissionMode);
      if (mode && mode !== this.mode) { this.mode = mode; this.emit('change'); }
    } else if (message.type === 'control_request') {
      this.#asked(message);
    } else if (message.type === 'control_cancel_request') {
      this.#asks.delete(message.request_id);
      this.emit('change');
    } else if (message.type === 'control_response' && message.response.subtype === 'error') {
      this.error = `Claude không nhận yêu cầu: ${message.response.error}`;
      this.emit('change');
    } else if (message.type === 'result') {
      this.busy = false;
      this.result = String(message.result ?? '');
      this.lastUsed = Date.now();
      this.#setDraft('');
      if (message.is_error && !this.#stopping) this.error = message.result || message.errors?.join('\n') || 'Claude gặp lỗi và dừng lại. Hãy nhắn lại.';
      this.emit('change');
    }
  }

  #asked({ request_id: id, request }) {
    if (request.subtype !== 'can_use_tool') {
      this.#send({ type: 'control_response', response: { subtype: 'error', request_id: id, error: 'Not supported here' } });
      return;
    }
    const { tool_name: tool, input } = request;
    this.#asks.set(id, {
      request: id,
      title: tool === 'ExitPlanMode' ? 'Claude đã lên xong kế hoạch' : describeTool(tool, input) ?? tool,
      detail: tool === 'AskUserQuestion' ? '' : detailOf(tool, input),
      plan: tool === 'ExitPlanMode',
      questions: tool === 'AskUserQuestion' ? input.questions : undefined,
      input,
    });
    this.emit('change');
  }

  #setDraft(text) {
    if (this.draft === text) return;
    this.draft = text;
    this.emit('draft');
  }

  #gone(code) {
    if (this.exited) return;
    this.exited = true;
    this.busy = false;
    this.#asks.clear();
    this.#setDraft('');
    const why = this.#complaints.trim() || 'Claude thoát mà không nói lý do.';
    if (code && !this.closed) this.error = why;
    this.#ready.reject(new Error(why));
    this.emit('change');
    this.emit('gone');
  }
}
