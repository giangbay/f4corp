// Local server: watches Claude Code's session records and transcripts (read only), tells the page who is in which office,
// and passes on what you type to a Claude running for this office. Listens on this machine only.
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, watch } from 'node:fs';
import { readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Building, projectFolder, projectName, startFolder } from './lib/building.mjs';
import { HostedClaude, MODES, findClaude } from './lib/claude.mjs';
import { DIRECTOR, Minutes, callOff, planFor, unfinished, wordsFor } from './lib/director.mjs';
import { HR_TEAM, askHr, assignAll, draftFor, hrRuns, pickFor } from './lib/hr.mjs';
import { officeKey, refuse } from './lib/key.mjs';
import { checkPictures, picturesSaid } from './lib/pictures.mjs';
import { PORTS } from './lib/ports.mjs';
import { Roster } from './lib/roster.mjs';
import { hire, readStaff, tidyCandidate } from './lib/staff.mjs';
import { TranscriptTail } from './lib/transcript.mjs';
import { inTurn } from './lib/turns.mjs';
import { codeVersion } from './lib/version.mjs';
import { SPOKEN, Voice, isInstalled } from './lib/voice.mjs';

const TOOL_DIR = path.dirname(fileURLToPath(import.meta.url));
const HOME_PROJECT = path.resolve(TOOL_DIR, '..', '..');
const HOME_FLOOR = 4;
const HR_FLOOR = 1;
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(homedir(), '.claude');
const PLAN_FILE = path.join(TOOL_DIR, 'building.json');
const STAFFING_FILE = path.join(TOOL_DIR, 'staffing.json');
const MINUTES_FILE = path.join(TOOL_DIR, 'director.json');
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

// ── The director: one place to send a message to ────────────────────────────

const minutes = new Minutes(await kept(MINUTES_FILE, 'giám đốc bắt đầu sổ mới'));
const saveMinutes = keeper(MINUTES_FILE, minutes);
const ROOMS_KNOWN_TO_DIRECTOR = 16;
const AFTERTHOUGHT = 1500;
let directorDoing = '';
let atDirector = Promise.resolve();
const underway = new Set(); // plans with people still waiting for their turn

function directorSays(doing) { directorDoing = doing; look(); }

/** One message after another, so the second already knows who the first one called in. */
function direct({ text, mode, pictures: given, spoken }) {
  const pictures = checkOrder({ text, mode, pictures: given });
  const note = minutes.note({ who: 'you', text: text.trim() || picturesSaid(pictures.length) }, pictures);
  look();
  const turn = atDirector.then(async () => {
    let answer;
    try {
      directorSays('Đang đọc và chia việc');
      await meetStaff();
      const command = await findClaude();
      if (!command) throw new Error('Không tìm thấy Claude Code trên máy.');
      const view = await survey();
      const everyone = view.floors.flatMap((f) => f.rooms.map((r) => ({ ...r, project: f.name })));
      const plan = await planFor({
        text, pictures, staff, spoken: spoken === true, said: minutes.before(note),
        rooms: everyone.sort((a, b) => (a.state === 'closed') - (b.state === 'closed') || b.since - a.since).slice(0, ROOMS_KNOWN_TO_DIRECTOR),
        projects: view.floors.map(({ floor, name }) => ({ floor, name })),
      }, (question) => askHr(command, question));
      answer = minutes.note({ who: 'director', text: plan.reply, jobs: plan.jobs.map(({ who, name, task, step }) => ({ who, name, task, step, ...(step > 1 ? { waiting: true } : {}) })) });
      if (!plan.jobs.length) return;
      const work = { plan: plan.jobs, jobs: answer.jobs, step: 1, mode, pictures: given, spoken, claudes: new Map(), moved: new Map(), before: [] };
      directorSays(`Đang gọi ${namesAt(work, 1)} vào làm`);
      await callIn(work);
      if (work.jobs.some((j) => j.waiting)) callTheRest(work);
    } catch (error) {
      if (!answer) minutes.strike(note); // your words go back to the box
      throw error instanceof Refusal ? error : new Refusal(error.message);
    } finally { directorSays(''); await saveMinutes(); }
  });
  atDirector = turn.catch(() => {});
  return turn;
}

const namesAt = ({ plan }, step) => plan.filter((j) => j.step === step).map((j) => j.name).join(', ');

/** Everyone whose turn it is comes in at the same time. */
async function callIn(work) {
  await Promise.all(work.plan.map(async (job, i) => {
    if (job.step !== work.step) return;
    const shown = work.jobs[i];
    const place = job.room ?? (job.who ? `${job.floor} ${job.who}` : job); // whoever opened a room in an earlier step goes back to it
    delete shown.waiting;
    minutes.revision += 1;
    try {
      const room = work.moved.get(place) ?? job.room;
      if (room && job.who) roster.assign(room, job.who, 'director');
      shown.room = await sayInTurn({ ...(room ? { room } : { floor: job.floor, ticket: randomUUID(), staff: job.who }), text: wordsFor(job, work.plan, work.before), mode: work.mode, pictures: work.pictures, spoken: work.spoken });
      work.claudes.set(job, hosted.get(shown.room));
      work.moved.set(place, shown.room); // a session open elsewhere goes on in a room of its own
    } catch (error) {
      if (!(error instanceof Refusal)) warn('Không giao được việc', error);
      shown.error = error instanceof Refusal ? error.message : 'Không gọi được người này, hãy nhắn lại.';
    }
    minutes.revision += 1;
    look();
  }));
}

/** Each step waits for everyone before it. When one of them is stopped or gets stuck, the rest are not called: they would build on nothing. */
async function callTheRest(work) {
  underway.add(work);
  look();
  try {
    while (work.jobs.some((j) => j.waiting)) {
      const done = work.plan.map((job, i) => ({ job, shown: work.jobs[i] })).filter(({ job }) => job.step === work.step);
      work.before.push(...await Promise.all(done.map(reportOf(work))));
      work.step += 1;
      await callIn(work);
      await saveMinutes();
    }
  } catch (error) {
    if (!(error instanceof Refusal)) warn('Lỗi khi gọi người ở bước sau', error);
    const why = error instanceof Refusal ? error.message : 'văn phòng gặp lỗi';
    minutes.note({ who: 'director', text: `Mình chưa gọi ${callOff(work.jobs, why).join(', ')} vì ${why}. Muốn làm tiếp thì nhắn mình.` });
  } finally {
    underway.delete(work);
    await saveMinutes();
    look();
  }
}

/** Waits for one person. @returns what they came to; throws the reason when nobody can go on from there */
const reportOf = (work) => async ({ job, shown }) => {
  if (shown.error) throw new Refusal(`${job.name} chưa nhận được việc`);
  const claude = work.claudes.get(job);
  while (claude && !claude.exited && claude.busy) {
    await once(claude, 'change');
    if (!claude.busy) await new Promise((resolve) => setTimeout(resolve, AFTERTHOUGHT)); // a message sent meanwhile is still the same job
  }
  if (claude?.stopped) throw new Refusal(`phần của ${job.name} đã bị dừng`);
  if (!claude || claude.error || (claude.exited && !claude.result)) throw new Refusal(`phần của ${job.name} gặp lỗi`);
  if (unfinished(claude.result)) throw new Refusal(`${job.name} chưa làm xong phần trước`);
  return { name: job.name, reply: claude.result };
};

const whoIsNext = () => [...underway].filter((work) => work.jobs.some((j) => j.waiting)).map((work) => `Đợi ${namesAt(work, work.step)} xong sẽ gọi ${namesAt(work, work.step + 1)}`).join('. ');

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

/** @returns the pictures, checked */
function checkOrder({ text, mode, pictures: given }) {
  let pictures;
  try { pictures = checkPictures(given); } catch (error) { throw new Refusal(error.message); }
  if (typeof text !== 'string' || !(text.trim() || pictures.length)) throw new Refusal('Chưa có nội dung để gửi.');
  if (text.length > LONGEST_MESSAGE) throw new Refusal(`Tin nhắn dài quá ${LONGEST_MESSAGE.toLocaleString('vi-VN')} ký tự.`);
  if (!Object.hasOwn(MODES, mode)) throw new Refusal('Không có cách làm việc này.');
  return pictures;
}

/** @returns the id of the room where the conversation goes on */
async function say({ room, floor, text, mode, pictures: given, staff: wanted = 'auto', spoken }) {
  const pictures = checkOrder({ text, mode, pictures: given });
  const words = spoken === true ? `${text}\n\n${SPOKEN}` : text;

  const present = hosted.get(room);
  if (present && !present.closed) {
    // Someone else takes over between two jobs, never in the middle of one.
    if (present.busy || present.staff === (personFor(room)?.id ?? '')) {
      present.setMode(mode);
      present.say(words, pictures);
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
  if (room === undefined) options = { id: randomUUID(), name: shortName(text) || 'Xem ảnh' };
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
  claude.say(words, pictures);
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

/** Your voice in, their voices out. All of it stays on this computer. */
const voice = new Voice();
const withVoice = (use) => async (order) => {
  if (!isInstalled()) throw new Refusal('Chưa cài giọng nói. Chạy lệnh node voice-setup.mjs trong thư mục tools/claude-office một lần.');
  try { return await use(order); } catch (error) { throw new Refusal(error.message); }
};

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
    for (const work of underway) if (work.mode !== 'plan') work.mode = mode; // those still to be called too
    look();
    return {};
  },
  '/api/stop': async ({ room }) => { hosted.get(room)?.stop(); return {}; },
  '/api/voice/wake': withVoice(async () => { await voice.wake(); return {}; }),
  '/api/voice/hear': withVoice((order) => voice.hear(order)),
  '/api/voice/read': withVoice((order) => voice.read(order)),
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

  const displayFrom = Date.now() - DISPLAY_SPAN;
  const { called } = minutes;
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
      called: called.has(p.id),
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
    director: { ...DIRECTOR, doing: directorDoing, next: whoIsNext(), revision: minutes.revision },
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
  '/director.js': ['director.js', 'text/javascript'],
  '/world.js': ['world.js', 'text/javascript'],
  '/plan.js': ['plan.js', 'text/javascript'],
  '/kit.js': ['kit.js', 'text/javascript'],
  '/three.js': ['vendor/three.js', 'text/javascript'],
  '/voice.js': ['voice.js', 'text/javascript'],
  '/speech.js': ['speech.js', 'text/javascript'],
  '/mic.js': ['mic.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
  '/world.css': ['world.css', 'text/css'],
  '/voice.css': ['voice.css', 'text/css'],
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
    const id = pathname.slice('/api/talk/'.length);
    const items = id === DIRECTOR.id ? minutes.items : tails.get(id)?.conversation.items;
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
      .end(JSON.stringify({ items: items ?? [] }));
    return;
  }
  const asked = /^\/api\/picture\/([\w-]+)\/(\d{1,15})\/(\d{1,3})$/.exec(pathname);
  if (asked) {
    const picture = asked[1] === DIRECTOR.id ? minutes.picture(Number(asked[2]), Number(asked[3])) : await tails.get(asked[1])?.picture(Number(asked[2]), Number(asked[3])).catch(() => null);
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
  voice.close();
  const leaving = [...hosted.values()].map((claude) => new Promise((done) => { claude.on('gone', done); claude.close(); }));
  await Promise.race([Promise.all(leaving), new Promise((done) => setTimeout(done, 5000))]);
  process.exit(0);
}

async function tick() {
  const working = directorDoing || underway.size > 0 || [...hosted.values()].some((claude) => claude.busy);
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
