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
import { DIRECTOR, Diary, briefs, divide, results } from './lib/director.mjs';
import { HR_TEAM, askHr, assignAll, draftFor, hrRuns, pickFor } from './lib/hr.mjs';
import { officeKey, refuse } from './lib/key.mjs';
import { checkPictures, picturesSaid } from './lib/pictures.mjs';
import { PORTS } from './lib/ports.mjs';
import { Roster } from './lib/roster.mjs';
import { hire, readStaff, tidyCandidate } from './lib/staff.mjs';
import { TranscriptTail } from './lib/transcript.mjs';
import { inTurn } from './lib/turns.mjs';
import { codeVersion } from './lib/version.mjs';

const TOOL_DIR = path.dirname(fileURLToPath(import.meta.url));
const HOME_PROJECT = path.resolve(TOOL_DIR, '..', '..');
const HOME_FLOOR = 4;
const HR_FLOOR = 1;
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(homedir(), '.claude');
const PLAN_FILE = path.join(TOOL_DIR, 'building.json');
const STAFFING_FILE = path.join(TOOL_DIR, 'staffing.json');
const DIRECTOR_FILE = path.join(TOOL_DIR, 'director.json');
const STAFF_DIR = path.join(CLAUDE_DIR, 'agents');

const TICK = 1000;
const SETTLE = 150;
const DISPLAY_SPAN = 15 * 60_000; // how far back the wall displays go; app.js draws the same span
const HOSTED_IDLE_FOR = 15 * 60_000; // then Claude goes home; the next message calls it back
const START_WITHIN = 60_000;
const LONGEST_MESSAGE = 50_000;
const HEAVIEST_ORDER = 24 * 1024 * 1024; // a message with all its pictures
const DRAFT_EVERY = 60;
const HR_RESTS_FOR = 10 * 60_000; // after HR could not answer, or left someone out
const ROOMS_AT_ONCE = 20;
const REQUESTS_READ = 6;
const LOOK_FOR_CLOSED_EVERY = 10_000;
const CLOSED_FOR_AT_MOST = 7 * 24 * 3600_000;
const CLOSED_PER_FLOOR = 4;
const LEAVE_WHEN_ALONE_FOR = 60_000;
const ROOMS_APPEAR_WITHIN = 4000;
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
    if (!Number.isInteger(record.pid) || !record.sessionId || !record.cwd || hrRuns.has(record.pid)) return;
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

const kept = (file, otherwise) => readFile(file, 'utf8').then(JSON.parse).catch((error) => {
  if (error.code !== 'ENOENT') warn(`${path.basename(file)} không đọc được, ${otherwise}`, error);
  return {};
});
const plan = await kept(PLAN_FILE, 'xếp lại phòng từ đầu');
// A project whose folder is gone gives its floor back.
plan.floors = Object.fromEntries(Object.entries(plan.floors ?? {}).filter(([folder]) => existsSync(folder)));
const building = new Building(
  plan,
  HOME_PROJECT,
  HOME_FLOOR,
  [HR_FLOOR],
);
function keeper(file, thing) {
  let saved = '';
  return async () => {
    const text = `${JSON.stringify(thing, null, 2)}\n`;
    if (text === saved) return;
    saved = text;
    try {
      await writeFile(`${file}.tmp`, text);
      await rename(`${file}.tmp`, file);
    } catch (error) { warn(`Không lưu được ${path.basename(file)}`, error); }
  };
}
const savePlan = keeper(PLAN_FILE, building);

// ── HR: who works here, and who looks after which room ──────────────────────

const roster = new Roster(await kept(STAFFING_FILE, 'phân công lại từ đầu'));
const saveRoster = keeper(STAFFING_FILE, roster);
const hrDoing = Object.fromEntries(HR_TEAM.map((m) => [m.id, '']));
let staff = [];
let staffMetAt = 0;
let assigning = false;
let hrRestsUntil = 0;

async function meetStaff() {
  if (Date.now() - staffMetAt < 2 * TICK) return;
  staffMetAt = Date.now();
  staff = await readStaff(STAFF_DIR);
  if (staff.length) roster.dismissMissing(staff);
}
const personFor = (session) => staff.find((p) => p.id === roster.who(session));

async function atHr(member, doing, work) {
  const command = await findClaude();
  if (!command) throw new Error('Không tìm thấy Claude Code trên máy.');
  hrDoing[member] = doing;
  look();
  try { return await work((question) => askHr(command, question)); } finally { hrDoing[member] = ''; look(); }
}

const requestsOf = (talk) => talk.items.filter((i) => i.who === 'you').slice(-REQUESTS_READ).map((i) => i.text);

/** Every session gets someone in charge, also those opened elsewhere. All in one question, once per session. */
function findSomeoneFor(people) {
  const rooms = people.filter((p) => roster.who(p.id) === undefined && p.talk?.request).slice(0, ROOMS_AT_ONCE)
    .map((p) => ({ id: p.id, name: p.name, project: projectName(p.cwd), requests: requestsOf(p.talk), reply: p.talk.reply }));
  if (!rooms.length || !staff.length || assigning || !viewers.size || Date.now() < hrRestsUntil) return;
  assigning = true;
  atHr('lead', `Đang chọn người cho ${rooms.length} phòng`, (ask) => assignAll(rooms, staff, ask)).then((chosen) => {
    for (const [id, who] of chosen) if (roster.who(id) === undefined) roster.assign(id, who, 'hr');
    if (chosen.size < rooms.length) throw new Error(`còn ${rooms.length - chosen.size} phòng chưa có câu trả lời`);
  }).catch((error) => {
    warn('Phòng Nhân sự chưa chia xong người', error);
    hrRestsUntil = Date.now() + HR_RESTS_FOR;
  }).finally(() => { assigning = false; look(); });
}

/** Nobody here can do this job: here is who we could take on. */
class NeedsHire extends Error { constructor(candidate) { super('Cần tuyển người'); this.candidate = candidate; } }

const draft = async (job) => tidyCandidate(await atHr('recruiter', 'Đang soạn hồ sơ người mới', (ask) => draftFor(job, staff, ask)), staff);

/** HR trouble never holds up the work: then the session simply starts without anyone in charge. */
async function appoint(job) {
  if (!staff.length) return undefined;
  try {
    const who = await atHr('lead', 'Đang chọn người cho việc mới', (ask) => pickFor(job, staff, ask));
    if (who) return who;
    throw new NeedsHire(await draft(job));
  } catch (error) {
    if (error instanceof NeedsHire) throw error;
    warn('Phòng Nhân sự chưa chọn được người', error);
    return undefined;
  }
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

// ── Claudes working for this office ─────────────────────────────────────────

const hosted = new Map(); // session id → HostedClaude
const known = new Map(); // session id → { cwd, name }, from the last survey
const folders = new Map(); // floor → folder
let present = []; // everyone the last survey found, as the director sees them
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

/** @returns the pictures, ready for Claude */
function checkMessage({ text, mode, pictures: given }) {
  let pictures;
  try { pictures = checkPictures(given); } catch (error) { throw new Refusal(error.message); }
  if (typeof text !== 'string' || !(text.trim() || pictures.length)) throw new Refusal('Chưa có nội dung để gửi.');
  if (text.length > LONGEST_MESSAGE) throw new Refusal(`Tin nhắn dài quá ${LONGEST_MESSAGE.toLocaleString('vi-VN')} ký tự.`);
  if (!Object.hasOwn(MODES, mode)) throw new Refusal('Không có cách làm việc này.');
  return pictures;
}

/** @returns the id of the room where the conversation goes on */
async function say({ room, floor, text, mode, pictures: given, staff: wanted = 'auto', title = text }) {
  const pictures = checkMessage({ text, mode, pictures: given });

  const present = hosted.get(room);
  if (present && !present.closed) {
    // Someone else takes over between two jobs, never in the middle of one.
    if (present.busy || present.staff === (personFor(room)?.id ?? '')) {
      present.setMode(mode);
      present.say(text, pictures);
      return room;
    }
    present.close();
  }
  if (present) await new Promise((gone) => { if (present.exited) gone(); else present.on('gone', gone); }); // on its way out: call it back after
  const place = room === undefined ? { cwd: folders.get(floor), name: '' } : known.get(room);
  if (!place?.cwd) throw new Refusal('Không tìm thấy phòng này nữa.');
  if (!existsSync(place.cwd)) throw new Refusal(`Thư mục ${place.cwd} không còn trên máy.`);
  const command = await findClaude();
  if (!command) throw new Refusal('Không tìm thấy Claude Code trên máy. Cài tiện ích Claude Code cho VS Code rồi thử lại.');

  let options;
  if (room === undefined) options = { id: randomUUID(), name: shortName(String(title)) || 'Xem ảnh' };
  else if ((await openSessions()).has(room)) options = { id: randomUUID(), copies: room, name: `${place.name.replace(/ \(tiếp\)$/, '')} (tiếp)` };
  else options = { id: room, continues: room };
  if (room === undefined) {
    const who = wanted === 'auto' ? await appoint({ need: `${text} ${picturesSaid(pictures.length)}`.trim(), project: projectName(place.cwd) }) : wanted;
    if (who !== undefined) roster.assign(options.id, who, wanted === 'auto' ? 'hr' : 'you');
  } else if (options.copies && roster.who(room) !== undefined) roster.assign(options.id, roster.who(room), 'you');
  const person = personFor(options.id);
  roster.sitDown(options.id, person?.id ?? '');
  partingWords.delete(options.id);
  const claude = host({ command, cwd: place.cwd, mode, person, ...options });
  claude.say(text, pictures);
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

// ── The director: one place to write to, everyone gets called in ────────────

const diary = new Diary(await kept(DIRECTOR_FILE, 'bắt đầu sổ giao việc mới'));
const saveDiary = keeper(DIRECTOR_FILE, diary);
let directing = Promise.resolve();
let onTheDirectorsDesk = 0;

/** One message at a time: "làm tiếp đi" has to know where the message before it went. */
async function direct({ text, mode, pictures }) {
  const count = checkMessage({ text, mode, pictures }).length;
  const entry = diary.open(randomUUID(), text.trim(), count);
  onTheDirectorsDesk += 1;
  look();
  const turn = directing.then(() => callIn(entry, { mode, pictures, count }));
  directing = turn.catch(() => {});
  try { await turn; } catch (error) { diary.drop(entry); throw error; } finally {
    onTheDirectorsDesk -= 1;
    await saveDiary();
    look();
  }
}

async function callIn(entry, { mode, pictures, count }) {
  await meetStaff();
  const command = await findClaude();
  if (!command) throw new Refusal('Không tìm thấy Claude Code trên máy. Cài tiện ích Claude Code cho VS Code rồi thử lại.');
  const before = diary.entries.slice(0, diary.entries.indexOf(entry)).filter((e) => e.doneAt);
  // A room opened a moment ago takes a moment to show up.
  const awaited = (before.at(-1)?.doneAt > Date.now() - START_WITHIN ? before.at(-1).jobs : []).filter((j) => j.room && !j.error);
  for (const until = Date.now() + ROOMS_APPEAR_WITHIN; Date.now() < until && awaited.some((j) => !present.some((r) => r.id === j.room));) {
    await look();
    await new Promise((resolve) => setTimeout(resolve, SETTLE));
  }

  const floors = [...folders].map(([floor, folder]) => ({ floor, name: projectName(folder) }));
  const said = `${entry.text} ${picturesSaid(count)}`.trim();
  let split;
  try { split = await divide({ text: said, rooms: present, floors, home: HOME_FLOOR, before }, staff, (question) => askHr(command, question)); } catch (error) {
    warn('Giám đốc chưa chia được việc', error);
    throw new Refusal(`${DIRECTOR.name} chưa chia được việc, bạn gửi lại nhé. Lý do: ${error.message.replace(/^Phòng Nhân sự (không trả lời được: )?/, '')}`);
  }
  const words = briefs(entry.text, split.jobs, staff);
  entry.reply = split.reply;
  entry.jobs = split.jobs.map((job, i) => ({
    ...job,
    // Someone already looks after an existing room, and stays there.
    who: (job.room && roster.who(job.room)) ?? job.who,
    said: (words[i].trim() || picturesSaid(count)).slice(0, 200),
    ...(job.step > 1 ? { waiting: true } : {}),
  }));
  entry.doneAt = Date.now();
  look();

  const order = { words, mode, pictures };
  await callStep(entry, 1, order);
  if (entry.jobs.length && entry.jobs.every((job) => job.step > 1 || job.error)) throw new Refusal(entry.jobs.find((job) => job.error).error);
  callTheRest(entry, order).catch((error) => warn('Lỗi khi gọi người ở bước sau', error));
}

async function callStep(entry, step, { words, mode, pictures }) {
  await Promise.all(entry.jobs.map(async (job, i) => {
    if (job.step !== step) return;
    const { room, floor, who } = job;
    delete job.waiting;
    job.calling = true;
    if (room && who && roster.who(room) === undefined) roster.assign(room, who, 'hr');
    try {
      job.room = await sayInTurn({ ...(room ? { room } : { floor, staff: who, title: job.work }), text: words[i] + resultsBefore(entry, step), mode, pictures });
    } catch (error) {
      if (!(error instanceof Refusal)) warn('Lỗi khi gọi người vào phòng giám đốc', error);
      job.error = error instanceof Refusal ? error.message : 'Văn phòng gặp lỗi, hãy giao lại việc này.';
    }
    delete job.calling;
    look();
  }));
  await saveDiary();
}

const resultsBefore = (entry, step) => results(entry.jobs.filter((job) => job.step < step).map((job) => ({
  name: staff.find((p) => p.id === job.who)?.name ?? 'Claude',
  reply: present.find((r) => r.id === job.room)?.reply,
})));

/** Each step waits until everyone before it is done. If one of them is stopped or fails, the rest are not called. */
async function callTheRest(entry, order) {
  const last = Math.max(1, ...entry.jobs.map((job) => job.step));
  for (let step = 2; step <= last; step += 1) {
    const before = entry.jobs.filter((job) => job.step < step);
    const ours = () => before.map((job) => hosted.get(job.room));
    while (ours().some((claude) => claude?.busy)) await new Promise((resolve) => setTimeout(resolve, TICK));
    await new Promise((resolve) => setTimeout(resolve, TICK)); // the last words reach the transcript a moment later
    if (before.some((job) => job.error || hosted.get(job.room)?.error || partingWords.has(job.room))) diary.callOff((e) => e === entry, 'phần trước gặp lỗi');
    if (!entry.jobs.some((job) => job.waiting)) { await saveDiary(); look(); return; }
    await look();
    await callStep(entry, step, order);
  }
}

const clipped = (text, longest) => (text.length > longest ? `${text.slice(0, longest)}…` : text);
const directorsRoom = () => ({
  ...DIRECTOR,
  busy: onTheDirectorsDesk > 0,
  diary: diary.entries.map((e) => ({ ...e, text: clipped(e.text, 4000), jobs: e.jobs.map((j) => ({ ...j, work: clipped(j.work, 400) })) })),
});

const ORDERS = {
  '/api/direct': async (order) => { await direct(order); return {}; },
  '/api/say': async (order) => {
    await meetStaff();
    if (order.staff && order.staff !== 'auto' && !staff.some((p) => p.id === order.staff)) throw new Refusal('Người này không còn làm ở đây.');
    try { return { id: await sayInTurn(order) }; } catch (error) {
      if (error instanceof NeedsHire) return { candidate: error.candidate };
      throw error;
    }
  },
  '/api/assign': async ({ room, staff: who }) => {
    if (!known.has(room)) throw new Refusal('Không tìm thấy phòng này nữa.');
    if (who !== '' && !staff.some((p) => p.id === who)) throw new Refusal('Người này không còn làm ở đây.');
    roster.assign(room, who, 'you');
    look();
    return {};
  },
  '/api/draft': async ({ need }) => {
    if (typeof need !== 'string' || !need.trim()) throw new Refusal('Hãy cho biết bạn cần người làm việc gì.');
    try { return { candidate: await draft({ need }) }; } catch (error) { throw new Refusal(error.message); }
  },
  '/api/hire': async ({ candidate }) => {
    staffMetAt = 0;
    await meetStaff();
    let person;
    try { person = tidyCandidate(candidate, staff); } catch (error) { throw new Refusal(error.message); }
    await hire(STAFF_DIR, person);
    staffMetAt = 0;
    await meetStaff();
    look();
    return { id: person.id };
  },
  '/api/answer': async ({ room, request, allow, answers }) => {
    if (!hosted.get(room)?.answer(request, { allow: allow === true, answers })) throw new Refusal('Câu hỏi này không còn chờ nữa.');
    return {};
  },
  /** One choice for every room at work here. A room busy with a plan keeps to the plan. */
  '/api/mode': async ({ mode }) => {
    if (!Object.hasOwn(MODES, mode)) throw new Refusal('Không có cách làm việc này.');
    for (const claude of hosted.values()) if (!claude.closed && claude.mode !== 'plan') claude.setMode(mode);
    look();
    return {};
  },
  '/api/stop': async ({ room, everyone }) => {
    diary.callOff((entry) => everyone === true || entry.jobs.some((job) => job.room === room), 'bạn đã dừng phần trước');
    for (const claude of everyone === true ? hosted.values() : [hosted.get(room)]) if (claude?.busy) claude.stop();
    look();
    return {};
  },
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
      if (size > HEAVIEST_ORDER) throw new Refusal('Tin nhắn và ảnh nặng quá, hãy gửi bớt ảnh.');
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
  await meetStaff();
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
  findSomeoneFor(people);
  await saveRoster();
  const watched = new Set([...open.keys(), ...recent.map(([id]) => id)]);
  for (const id of tails.keys()) if (!watched.has(id)) tails.delete(id);

  known.clear();
  for (const p of people) known.set(p.id, { cwd: p.cwd, name: p.name });
  folders.clear();
  folders.set(HOME_FLOOR, HOME_PROJECT);
  for (const p of people) folders.set(p.floor, projectFolder(p.cwd));

  present = people.map((p) => ({
    id: p.id, number: rooms[p.id], name: p.name, project: projectName(p.cwd), staff: roster.who(p.id), state: p.state,
    elsewhere: routeOf(p.id, open.has(p.id)) === 'copy', request: p.talk?.request ?? '', reply: p.talk?.reply ?? '',
  }));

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
      staff: roster.who(p.id),
      atDesk: roster.atDesk(p.id) === roster.who(p.id),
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
  return {
    home: HOME_FLOOR,
    floors: [...floors.values()].sort((a, b) => b.floor - a.floor),
    staff: staff.map(({ id, name, title, description }) => ({ id, name, title, description })),
    director: directorsRoom(),
    hr: { floor: HR_FLOOR, team: HR_TEAM.map((m) => ({ ...m, doing: hrDoing[m.id] })) },
  };
}

// ── Web page and live updates ───────────────────────────────────────────────

const PAGES = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/chat.js': ['chat.js', 'text/javascript'],
  '/scene.js': ['scene.js', 'text/javascript'],
  '/pictures.js': ['pictures.js', 'text/javascript'],
  '/staff.js': ['staff.js', 'text/javascript'],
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
  const asked = /^\/api\/picture\/([\w-]+)\/(\d{1,15})\/(\d{1,3})$/.exec(pathname);
  if (asked) {
    const picture = await tails.get(asked[1])?.picture(Number(asked[2]), Number(asked[3])).catch(() => null);
    if (!picture) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'Content-Type': picture.type, 'Cache-Control': 'private, max-age=86400' }).end(picture.bytes);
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
  const working = onTheDirectorsDesk > 0 || diary.waiting || [...hosted.values()].some((claude) => claude.busy);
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
