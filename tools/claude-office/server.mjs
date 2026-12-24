// Local server: watches Claude Code's session records and transcripts (read only), tells the page who is in which office,
// and passes on what you type to a Claude running for this office. Listens on this machine only.
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, watch } from 'node:fs';
import { readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Building, projectFolder, projectName, startFolder } from './lib/building.mjs';
import { HostedClaude, MODES, findClaude } from './lib/claude.mjs';
import { officeKey, refuse } from './lib/key.mjs';
import { PORTS } from './lib/ports.mjs';
import { TranscriptTail } from './lib/transcript.mjs';
import { inTurn } from './lib/turns.mjs';
import { codeVersion } from './lib/version.mjs';

const TOOL_DIR = path.dirname(fileURLToPath(import.meta.url));
const HOME_PROJECT = path.resolve(TOOL_DIR, '..', '..');
const HOME_FLOOR = 4;
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(homedir(), '.claude');
const PLAN_FILE = path.join(TOOL_DIR, 'building.json');

const TICK = 1000;
const SETTLE = 150;
const DISPLAY_SPAN = 15 * 60_000; // how far back the wall displays go; app.js draws the same span
const FEED_LENGTH = 40;
const HOSTED_IDLE_FOR = 15 * 60_000; // then Claude goes home; the next message calls it back
const START_WITHIN = 60_000;
const LONGEST_MESSAGE = 50_000;
const DRAFT_EVERY = 60;
const LOOK_FOR_CLOSED_EVERY = 10_000;
const CLOSED_FOR_AT_MOST = 7 * 24 * 3600_000;
const CLOSED_PER_FLOOR = 4;
const LEAVE_WHEN_ALONE_FOR = 60_000;
const stayOpen = process.argv.includes('--stay');
const VERSION = await codeVersion();
const KEY = await officeKey();

const warn = (what, error) => console.error(`${what}: ${error.message}`);

// ── Sessions that are open right now ────────────────────────────────────────

/** Process ids get reused, so check once that the process is the one that wrote the record. */
const identity = new Map();
function isSameProcess(pid, procStart) {
  if (process.platform !== 'win32' || !/^\d+$/.test(procStart ?? '')) return true;
  const key = `${pid}:${procStart}`;
  if (!identity.has(key)) {
    identity.set(key, new Promise((resolve) => execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', `(Get-Process -Id ${pid}).StartTime.ToFileTimeUtc()`],
      { windowsHide: true, timeout: 15_000 },
      (error, stdout) => {
        const started = stdout?.trim();
        const oneSecond = 10_000_000n;
        const gap = /^\d+$/.test(started ?? '') ? BigInt(started) - BigInt(procStart) : null;
        // If Windows will not say, believe the record.
        resolve(gap === null || (gap < oneSecond && gap > -oneSecond));
      },
    )));
  }
  return identity.get(key);
}

function isAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; }
}

async function openSessions() {
  const dir = path.join(CLAUDE_DIR, 'sessions');
  const names = await readdir(dir).catch(() => []);
  const found = new Map();
  await Promise.all(names.filter((n) => /^\d+\.json$/.test(n)).map(async (name) => {
    let record;
    try { record = JSON.parse(await readFile(path.join(dir, name), 'utf8')); } catch { return; }
    if (!Number.isInteger(record.pid) || !record.sessionId || !record.cwd) return;
    if (!isAlive(record.pid) || !(await isSameProcess(record.pid, record.procStart))) return;
    const other = found.get(record.sessionId);
    if (!other || other.updatedAt < record.updatedAt) found.set(record.sessionId, record);
  }));
  return found;
}

// ── Transcripts ─────────────────────────────────────────────────────────────

let transcripts = new Map(); // session id → { file, mtime }
async function findTranscripts() {
  const root = path.join(CLAUDE_DIR, 'projects');
  const found = new Map();
  for (const project of await readdir(root, { withFileTypes: true }).catch(() => [])) {
    if (!project.isDirectory()) continue;
    const dir = path.join(root, project.name);
    for (const name of await readdir(dir).catch(() => [])) {
      if (!name.endsWith('.jsonl')) continue;
      const file = path.join(dir, name);
      const info = await stat(file).catch(() => null);
      if (info?.isFile()) found.set(name.slice(0, -6), { file, mtime: info.mtimeMs });
    }
  }
  transcripts = found;
}

const tails = new Map();
async function follow(id) {
  const file = transcripts.get(id)?.file;
  if (!file) return null;
  if (!tails.has(id)) tails.set(id, new TranscriptTail(file));
  const tail = tails.get(id);
  try { await tail.poll(); } catch (error) { warn(`Không đọc được nhật ký ${id}`, error); }
  return tail;
}

// ── The building ────────────────────────────────────────────────────────────

const plan = await readFile(PLAN_FILE, 'utf8').then(JSON.parse).catch((error) => {
  if (error.code !== 'ENOENT') warn('building.json không đọc được, xếp lại phòng từ đầu', error);
  return {};
});
// A project whose folder is gone gives its floor back.
plan.floors = Object.fromEntries(Object.entries(plan.floors ?? {}).filter(([folder]) => existsSync(folder)));
const building = new Building(
  plan,
  HOME_PROJECT,
  HOME_FLOOR,
);
let savedPlan = '';
async function savePlan() {
  const plan = `${JSON.stringify(building, null, 2)}\n`;
  if (plan === savedPlan) return;
  savedPlan = plan;
  try {
    await writeFile(`${PLAN_FILE}.tmp`, plan);
    await rename(`${PLAN_FILE}.tmp`, PLAN_FILE);
  } catch (error) { warn('Không lưu được sơ đồ phòng', error); }
}

const SOURCES = { 'sdk-cli': 'Chương trình khác', 'claude-vscode': 'VS Code', 'claude-desktop': 'Ứng dụng Claude', cli: 'Terminal' };
function modelName(id) {
  const match = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-|$)/.exec(id);
  if (!match) return id;
  return `${match[1][0].toUpperCase()}${match[1].slice(1)} ${match[2]}${match[3] ? `.${match[3]}` : ''}`;
}

function stateOf(record, conversation) {
  if (record.status === 'waiting' || conversation?.asking) return 'waiting';
  return record.status === 'busy' ? 'busy' : 'idle';
}

function activityOf(state, conversation) {
  if (state === 'idle' || !conversation) return '';
  // Waiting without a question on the table means a permission prompt.
  if (state === 'waiting' && !conversation.asking) return `Xin phép: ${conversation.activity}`;
  return conversation.activity;
}

/** The last things said and done in the open offices, newest first. */
function feedOf(people, rooms) {
  return people
    .filter((p) => p.state !== 'closed' && p.talk)
    .flatMap((p) => p.talk.items.slice(-FEED_LENGTH).map(({ who, kind, text, at, end, failed }) =>
      ({ id: p.id, number: rooms[p.id], who, kind, text: text.length > 200 ? `${text.slice(0, 199)}…` : text, at, end, failed })))
    .sort((a, b) => b.at - a.at)
    .slice(0, FEED_LENGTH);
}

// ── Claudes working for this office ─────────────────────────────────────────

const hosted = new Map(); // session id → HostedClaude
const known = new Map(); // session id → { cwd, name }, from the last survey
const folders = new Map(); // floor → folder
const partingWords = new Map(); // session id → why its Claude stopped

/** How a message typed in this room will travel: to our own Claude, by reopening the session, or to a copy of it. */
const routeOf = (id, isOpen) => (hosted.has(id) ? 'here' : isOpen ? 'copy' : 'resume');

function host(options) {
  const claude = new HostedClaude(options.command, options);
  hosted.set(claude.id, claude);
  claude.on('change', () => look());
  let drafting = null;
  claude.on('draft', () => {
    drafting ??= setTimeout(() => {
      drafting = null;
      const message = `event: draft\ndata: ${JSON.stringify({ id: claude.id, text: claude.draft })}\n\n`;
      for (const viewer of viewers) viewer.write(message);
    }, DRAFT_EVERY);
  });
  claude.on('gone', () => {
    if (hosted.get(claude.id) === claude) hosted.delete(claude.id);
    if (claude.error) partingWords.set(claude.id, claude.error);
    look();
  });
  return claude;
}

function shortName(text) {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length <= 60 ? line : `${line.slice(0, 60).replace(/ [^ ]*$/, '')}…`;
}
class Refusal extends Error {}

/** @returns the id of the room where the conversation goes on */
async function say({ room, floor, text, mode }) {
  if (typeof text !== 'string' || !text.trim()) throw new Refusal('Chưa có nội dung để gửi.');
  if (text.length > LONGEST_MESSAGE) throw new Refusal(`Tin nhắn dài quá ${LONGEST_MESSAGE.toLocaleString('vi-VN')} ký tự.`);
  if (!Object.hasOwn(MODES, mode)) throw new Refusal('Không có cách làm việc này.');

  const present = hosted.get(room);
  if (present && !present.closed) {
    present.setMode(mode);
    present.say(text);
    return room;
  }
  if (present) await new Promise((gone) => { if (present.exited) gone(); else present.on('gone', gone); }); // on its way out: call it back after
  const place = room === undefined ? { cwd: folders.get(floor), name: '' } : known.get(room);
  if (!place?.cwd) throw new Refusal('Không tìm thấy phòng này nữa.');
  if (!existsSync(place.cwd)) throw new Refusal(`Thư mục ${place.cwd} không còn trên máy.`);
  const command = await findClaude();
  if (!command) throw new Refusal('Không tìm thấy Claude Code trên máy. Cài tiện ích Claude Code cho VS Code rồi thử lại.');

  let options;
  if (room === undefined) options = { id: randomUUID(), name: shortName(text) };
  else if ((await openSessions()).has(room)) options = { id: randomUUID(), copies: room, name: `${place.name.replace(/ \(tiếp\)$/, '')} (tiếp)` };
  else options = { id: room, continues: room };
  partingWords.delete(options.id);
  const claude = host({ command, cwd: place.cwd, mode, ...options });
  claude.say(text);
  let late;
  try {
    await Promise.race([claude.ready, new Promise((_, no) => { late = setTimeout(() => no(new Error('Claude mở quá lâu.')), START_WITHIN); })]);
  } catch (error) {
    claude.close();
    throw new Refusal(`Không mở được Claude: ${error.message}`);
  } finally { clearTimeout(late); }
  lastSearch = 0; // a new transcript is about to appear
  return claude.id;
}

const sayInTurn = inTurn(say);

const ORDERS = {
  '/api/say': async (order) => ({ id: await sayInTurn(order) }),
  '/api/answer': async ({ room, request, allow, answers }) => {
    if (!hosted.get(room)?.answer(request, { allow: allow === true, answers })) throw new Refusal('Câu hỏi này không còn chờ nữa.');
    return {};
  },
  '/api/stop': async ({ room }) => { hosted.get(room)?.stop(); return {}; },
};

async function takeOrder(request, response, handle) {
  const reply = (status, body) => response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(body));
  const reason = refuse(request.headers, KEY);
  if (reason) { reply(403, { error: `Không nhận lệnh: ${reason}. Hãy mở Văn phòng Claude từ desktop.` }); return; }
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 4 * LONGEST_MESSAGE) throw new Refusal('Tin nhắn quá dài.');
      chunks.push(chunk);
    }
    reply(200, await handle(JSON.parse(Buffer.concat(chunks).toString('utf8'))));
  } catch (error) {
    if (!(error instanceof Refusal)) warn('Lỗi khi nhận lệnh', error);
    reply(error instanceof Refusal ? 409 : 500, { error: error instanceof Refusal ? error.message : 'Văn phòng gặp lỗi, hãy thử lại.' });
  }
}

let lastSearch = 0;
async function survey() {
  const open = await openSessions();
  const unknown = [...open.keys()].some((id) => !transcripts.has(id));
  const sinceSearch = Date.now() - lastSearch;
  if (sinceSearch > LOOK_FOR_CLOSED_EVERY || (unknown && sinceSearch > 2 * TICK)) {
    lastSearch = Date.now();
    await findTranscripts();
  }

  const people = [];
  for (const [id, record] of open) {
    const tail = await follow(id);
    const talk = tail?.conversation;
    const state = stateOf(record, talk);
    const named = record.nameSource && record.nameSource !== 'derived';
    people.push({
      id,
      cwd: record.cwd,
      state,
      name: (named && record.name) || talk?.title || talk?.aiTitle || (talk?.request ? record.name : 'Phiên mới'),
      // A question starts the wait, even while the session still counts as busy.
      since: (talk?.asking && talk.doing.findLast((d) => d.kind === 'ask')?.at) || (record.statusUpdatedAt ?? record.startedAt),
      source: hosted.has(id) ? 'Văn phòng Claude' : SOURCES[record.entrypoint] ?? record.entrypoint ?? '',
      activity: activityOf(state, talk),
      talk,
      revision: tail?.revision ?? 0,
    });
  }

  const recent = [...transcripts]
    .filter(([id, t]) => !open.has(id) && Date.now() - t.mtime < CLOSED_FOR_AT_MOST)
    .sort((a, b) => b[1].mtime - a[1].mtime);
  const closedOn = new Map();
  for (const [id] of recent) {
    const tail = await follow(id);
    const talk = tail?.conversation;
    if (!talk?.cwd || !talk.items.length || Date.now() - talk.lastAt > CLOSED_FOR_AT_MOST) continue;
    const cwd = startFolder(talk.cwd, transcripts.get(id).file);
    const floor = building.floorOf(cwd);
    const count = closedOn.get(floor) ?? 0;
    if (count >= CLOSED_PER_FLOOR) continue;
    closedOn.set(floor, count + 1);
    people.push({
      id, cwd, state: 'closed', source: '', activity: '',
      name: talk.title || talk.aiTitle || talk.request.split('\n')[0].slice(0, 80) || 'Phiên cũ',
      since: talk.lastAt, talk, revision: tail.revision,
    });
  }

  for (const person of people) person.floor = building.floorOf(person.cwd);
  const rooms = building.assignRooms(people);
  await savePlan();
  const watched = new Set([...open.keys(), ...recent.map(([id]) => id)]);
  for (const id of tails.keys()) if (!watched.has(id)) tails.delete(id);

  known.clear();
  for (const p of people) known.set(p.id, { cwd: p.cwd, name: p.name });
  folders.clear();
  folders.set(HOME_FLOOR, HOME_PROJECT);
  for (const p of people) folders.set(p.floor, projectFolder(p.cwd));

  const displayFrom = Date.now() - DISPLAY_SPAN;
  const floors = new Map();
  for (const p of people) {
    const working = p.state === 'busy' || p.state === 'waiting';
    if (!floors.has(p.floor)) {
      floors.set(p.floor, { floor: p.floor, name: projectName(p.cwd), folder: projectFolder(p.cwd), rooms: [] });
    }
    floors.get(p.floor).rooms.push({
      id: p.id, number: rooms[p.id], name: p.name, state: p.state, since: p.since, source: p.source,
      activity: p.activity, revision: p.revision,
      branch: p.talk?.branch && p.talk.branch !== 'HEAD' ? p.talk.branch : '',
      model: p.talk?.model ? modelName(p.talk.model) : '',
      request: p.talk?.request ?? '',
      reply: p.talk?.reply ?? '',
      route: routeOf(p.id, open.has(p.id)),
      mode: hosted.get(p.id)?.mode,
      asks: hosted.get(p.id)?.asks ?? [],
      error: hosted.get(p.id)?.error || partingWords.get(p.id) || '',
      doing: working ? p.talk?.doing ?? [] : [],
      tally: p.state === 'closed' ? null : p.talk?.tally ?? null,
      // Nothing keeps running in an office whose session has stopped.
      steps: p.state === 'closed' ? [] : (p.talk?.stepsSince(displayFrom) ?? []).map((s) => (working || s.end ? s : { ...s, end: p.talk.lastAt })),
    });
  }
  if (!floors.has(HOME_FLOOR)) {
    floors.set(HOME_FLOOR, { floor: HOME_FLOOR, name: projectName(HOME_PROJECT), folder: HOME_PROJECT, rooms: [] });
  }
  // Open sessions first: they are what you came to see.
  const gone = (room) => (room.state === 'closed' ? 1 : 0);
  for (const f of floors.values()) f.rooms.sort((a, b) => gone(a) - gone(b) || a.number - b.number);
  return { home: HOME_FLOOR, floors: [...floors.values()].sort((a, b) => b.floor - a.floor), feed: feedOf(people, rooms) };
}

// ── Web page and live updates ───────────────────────────────────────────────

const PAGES = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/chat.js': ['chat.js', 'text/javascript'],
  '/scene.js': ['scene.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
  '/office.ico': ['office.ico', 'image/x-icon'],
};
const viewers = new Set();
let latest = '';
let aloneSince = Date.now();

const server = http.createServer(async (request, response) => {
  // A web page elsewhere must not be able to read these conversations by pointing its own name here.
  const host = (request.headers.host ?? '').replace(/:\d+$/, '');
  if (!['127.0.0.1', 'localhost'].includes(host) || !['GET', 'POST'].includes(request.method)) {
    response.writeHead(403).end();
    return;
  }
  response.setHeader('Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

  const { pathname } = new URL(request.url, 'http://localhost');
  if (request.method === 'POST') {
    if (Object.hasOwn(ORDERS, pathname)) await takeOrder(request, response, ORDERS[pathname]);
    else response.writeHead(404).end();
    return;
  }
  if (PAGES[pathname]) {
    const [file, type] = PAGES[pathname];
    try {
      const body = await readFile(path.join(TOOL_DIR, 'public', file));
      response.writeHead(200, { 'Content-Type': type.startsWith('image/') ? type : `${type}; charset=utf-8` }).end(body);
    } catch { response.writeHead(404).end(); }
    return;
  }
  if (pathname === '/api/ping') {
    response.writeHead(200, { 'Content-Type': 'application/json' })
      .end(JSON.stringify({ app: 'claude-office', version: VERSION }));
    return;
  }
  if (pathname === '/api/events') {
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    response.write(latest ? `data: ${latest}\n\n` : ': chào\n\n');
    viewers.add(response);
    look();
    request.on('close', () => { viewers.delete(response); aloneSince = Date.now(); });
    return;
  }
  if (pathname.startsWith('/api/talk/')) {
    // Only sessions that already have an office can be opened, so the id never becomes a file path.
    const tail = tails.get(pathname.slice('/api/talk/'.length));
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
      .end(JSON.stringify({ items: tail?.conversation.items ?? [] }));
    return;
  }
  response.writeHead(404).end();
});

/** Goes round the building and tells every open window, but only if something changed. */
let looking = false;
let lookAgain = false;
async function look() {
  if (looking) { lookAgain = true; return; }
  looking = true;
  do {
    lookAgain = false;
    try {
      const next = JSON.stringify(await survey());
      if (next !== latest) {
        latest = next;
        for (const viewer of viewers) viewer.write(`data: ${next}\n\n`);
      }
    } catch (error) { warn('Lỗi khi đi xem các phòng', error); }
  } while (lookAgain);
  looking = false;
}

/** Look as soon as Claude writes something. The tick below still catches whatever Windows does not report. */
let settling = null;
function watchForChanges() {
  const soon = () => {
    if (!viewers.size) return;
    settling ??= setTimeout(() => { settling = null; look(); }, SETTLE);
  };
  for (const [name, recursive] of [['sessions', false], ['projects', true]]) {
    try {
      watch(path.join(CLAUDE_DIR, name), { recursive }, soon).on('error', (error) => warn(`Không theo dõi được ${name}`, error));
    } catch (error) { warn(`Không theo dõi được ${name}`, error); }
  }
}

/** Work in progress keeps the office open after the window closes. Otherwise everyone goes home, then the lights go out. */
async function closeUp() {
  const leaving = [...hosted.values()].map((claude) => new Promise((done) => { claude.on('gone', done); claude.close(); }));
  await Promise.race([Promise.all(leaving), new Promise((done) => setTimeout(done, 5000))]);
  process.exit(0);
}

async function tick() {
  const working = [...hosted.values()].some((claude) => claude.busy);
  for (const claude of hosted.values()) if (!claude.busy && !claude.closed && Date.now() - claude.lastUsed > HOSTED_IDLE_FOR) claude.close();
  if (viewers.size) {
    await look();
    for (const viewer of viewers) viewer.write(': vẫn đây\n\n');
  } else if (!stayOpen && !working && Date.now() - aloneSince > LEAVE_WHEN_ALONE_FOR) { await closeUp(); }
  setTimeout(tick, TICK);
}

function listen(ports) {
  if (!ports.length) { console.error('Không còn cổng trống từ 4404 đến 4413.'); process.exit(1); }
  server.once('error', (error) => {
    if (error.code !== 'EADDRINUSE') throw error;
    listen(ports.slice(1));
  });
  server.listen(ports[0], '127.0.0.1');
}
server.on('listening', () => {
  console.log(`Văn phòng Claude: http://127.0.0.1:${server.address().port}`);
  watchForChanges();
  tick();
});
listen(PORTS);
