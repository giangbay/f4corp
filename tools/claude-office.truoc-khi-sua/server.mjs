// Local, read-only server: watches Claude Code's session records and transcripts,
// and tells the page who is in which office. Listens on this machine only.
import { execFile } from 'node:child_process';
import { readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Building, projectFolder, projectName } from './lib/building.mjs';
import { PORTS } from './lib/ports.mjs';
import { TranscriptTail } from './lib/transcript.mjs';

const TOOL_DIR = path.dirname(fileURLToPath(import.meta.url));
const HOME_PROJECT = path.resolve(TOOL_DIR, '..', '..');
const HOME_FLOOR = 4;
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(homedir(), '.claude');
const PLAN_FILE = path.join(TOOL_DIR, 'building.json');

const TICK = 1000;
const LOOK_FOR_CLOSED_EVERY = 10_000;
const CLOSED_FOR_AT_MOST = 7 * 24 * 3600_000;
const CLOSED_PER_FLOOR = 4;
const LEAVE_WHEN_ALONE_FOR = 60_000;
const stayOpen = process.argv.includes('--stay');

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

const building = new Building(
  await readFile(PLAN_FILE, 'utf8').then(JSON.parse).catch((error) => {
    if (error.code !== 'ENOENT') warn('building.json không đọc được, xếp lại phòng từ đầu', error);
    return {};
  }),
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

const SOURCES = { 'claude-vscode': 'VS Code', 'claude-desktop': 'Ứng dụng Claude', cli: 'Terminal' };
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
      since: record.statusUpdatedAt ?? record.startedAt,
      source: SOURCES[record.entrypoint] ?? record.entrypoint ?? '',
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
    const floor = building.floorOf(talk.cwd);
    const count = closedOn.get(floor) ?? 0;
    if (count >= CLOSED_PER_FLOOR) continue;
    closedOn.set(floor, count + 1);
    people.push({
      id, cwd: talk.cwd, state: 'closed', source: '', activity: '',
      name: talk.title || talk.aiTitle || talk.request.split('\n')[0].slice(0, 80) || 'Phiên cũ',
      since: talk.lastAt, talk, revision: tail.revision,
    });
  }

  for (const person of people) person.floor = building.floorOf(person.cwd);
  const rooms = building.assignRooms(people);
  await savePlan();
  const watched = new Set([...open.keys(), ...recent.map(([id]) => id)]);
  for (const id of tails.keys()) if (!watched.has(id)) tails.delete(id);

  const floors = new Map();
  for (const p of people) {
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
    });
  }
  if (!floors.has(HOME_FLOOR)) {
    floors.set(HOME_FLOOR, { floor: HOME_FLOOR, name: projectName(HOME_PROJECT), folder: HOME_PROJECT, rooms: [] });
  }
  // Open sessions first: they are what you came to see.
  const gone = (room) => (room.state === 'closed' ? 1 : 0);
  for (const f of floors.values()) f.rooms.sort((a, b) => gone(a) - gone(b) || a.number - b.number);
  return [...floors.values()].sort((a, b) => b.floor - a.floor);
}

// ── Web page and live updates ───────────────────────────────────────────────

const PAGES = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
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
  if (!['127.0.0.1', 'localhost'].includes(host) || request.method !== 'GET') {
    response.writeHead(403).end();
    return;
  }
  response.setHeader('Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

  const { pathname } = new URL(request.url, 'http://localhost');
  if (PAGES[pathname]) {
    const [file, type] = PAGES[pathname];
    try {
      const body = await readFile(path.join(TOOL_DIR, 'public', file));
      response.writeHead(200, { 'Content-Type': type.startsWith('image/') ? type : `${type}; charset=utf-8` }).end(body);
    } catch { response.writeHead(404).end(); }
    return;
  }
  if (pathname === '/api/ping') {
    response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"app":"claude-office"}');
    return;
  }
  if (pathname === '/api/events') {
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    response.write(latest ? `data: ${latest}\n\n` : ': chào\n\n');
    viewers.add(response);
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

async function tick() {
  if (!viewers.size) {
    if (!stayOpen && Date.now() - aloneSince > LEAVE_WHEN_ALONE_FOR) process.exit(0);
  } else {
    try {
      const next = JSON.stringify({ home: HOME_FLOOR, floors: await survey() });
      const message = next === latest ? ': vẫn đây\n\n' : `data: ${next}\n\n`;
      latest = next;
      for (const viewer of viewers) viewer.write(message);
    } catch (error) { warn('Lỗi khi đi xem các phòng', error); }
  }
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
  tick();
});
listen(PORTS);
