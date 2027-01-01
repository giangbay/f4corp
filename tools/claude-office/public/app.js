import { openChat } from '/chat.js';
import { drawRoof, drawScene, drawSign } from '/scene.js';
import { showPictures } from '/pictures.js';
import { openDirector } from '/director.js';
import { openStaff, seedOf } from '/staff.js';
import { tidy } from '/plan.js';

const STATES = {
  busy: 'Đang làm việc',
  waiting: 'Cần bạn trả lời',
  idle: 'Đang rảnh',
  closed: 'Đã về',
};
const LANES = { read: 'Đọc', edit: 'Sửa', run: 'Chạy', other: 'Khác' };
const PAINTS = 6;
const SHOWN_AT_ONCE = 2;
const SPAN = 15 * 60_000; // the server sends steps for the same span
const LANE = 14;
const BAR = 8;

const $ = (id) => document.getElementById(id);
const tower = $('tower');
const visit = $('visit');

/** el('p.note', 'text') or el('div.row', child, child). Text is always set as text, never as HTML. */
function el(spec, ...children) {
  const [tag, ...classes] = spec.split('.');
  const node = document.createElement(tag);
  if (classes.length) node.className = classes.join(' ');
  node.append(...children);
  return node;
}
function svg(tag, attributes = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}
function button(spec, action) {
  const node = el(spec);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}
function setSign(node, kind) {
  if (node.dataset.kind === kind) return;
  node.dataset.kind = kind;
  node.innerHTML = drawSign(kind);
}
function arrange(parent, nodes) {
  nodes.forEach((node, i) => {
    if (parent.children[i] !== node) parent.insertBefore(node, parent.children[i] ?? null);
  });
  while (parent.children.length > nodes.length) parent.lastElementChild.remove();
}

// ── Time ────────────────────────────────────────────────────────────────────

const two = (n) => String(n).padStart(2, '0');
function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60];
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}
const timeOfDay = (at) => new Date(at).toLocaleTimeString('vi-VN', { hour12: false });
function ago(time) {
  const minutes = Math.floor((Date.now() - time) / 60_000);
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ`;
  return `${Math.floor(hours / 24)} ngày`;
}
function stateLine(room) {
  if (room.state === 'busy' || room.state === 'waiting') return `${STATES[room.state]} ${clock(Date.now() - room.since)}`;
  const time = ago(room.since);
  if (room.state === 'closed') return time === 'vừa xong' ? 'Vừa về' : `Đã về ${time} trước`;
  return time === 'vừa xong' ? STATES[room.state] : `${STATES[room.state]} ${time}`;
}

// ── The wall display: what is running, and the last 15 minutes ──────────────

function buildDisplay() {
  const parts = { doing: el('ul.doing'), chart: svg('svg', { role: 'img' }), names: el('div.lane-names'), lanes: el('div.lanes') };
  parts.names.append(...Object.values(LANES).map((name) => el('span', name)));
  parts.names.setAttribute('aria-hidden', 'true');
  parts.failures = el('span.failures', 'không thành công');
  parts.lanes.append(parts.names, parts.chart, el('p.axis', el('span', '15 phút trước'), parts.failures, el('span', 'bây giờ')));
  return { node: el('div.display', parts.doing, parts.lanes), parts };
}

/** What to put on the display, whatever the state. */
function linesOf(room) {
  if (room.state === 'waiting') return [{ kind: 'ask', text: room.activity || 'Đang chờ bạn', at: room.since }];
  if (room.state === 'busy') return room.doing?.length ? room.doing : [{ kind: 'think', text: room.activity || STATES.busy }];
  return [room.request ? { kind: 'done', text: 'Đã trả lời xong' } : { kind: 'think', text: 'Chưa được giao việc' }];
}

function updateDisplay({ parts }, room) {
  const lines = linesOf(room);
  const extra = lines.length - SHOWN_AT_ONCE;
  const shown = lines.slice(-SHOWN_AT_ONCE);
  while (parts.doing.children.length < shown.length) parts.doing.append(el('li', el('span.sign'), el('p'), el('time')));
  while (parts.doing.children.length > shown.length) parts.doing.lastElementChild.remove();
  shown.forEach((line, i) => {
    const [sign, text, timer] = parts.doing.children[i].children;
    setSign(sign, line.kind);
    setText(text, i === 0 && extra > 0 ? `${line.text} (và ${extra} việc khác)` : line.text);
    timer.hidden = !line.at;
    timer.dataset.since = line.at ?? '';
    if (line.at) setText(timer, clock(Date.now() - line.at));
  });

  const steps = room.steps ?? [];
  parts.lanes.hidden = !steps.length;
  parts.failures.hidden = !steps.some((s) => s.failed);
  parts.chart.steps = steps;
  const count = (kind) => steps.filter((s) => s.kind === kind).length;
  parts.chart.setAttribute('aria-label',
    `15 phút qua: ${count('read')} lần đọc, ${count('edit')} lần sửa, ${count('run')} lần chạy lệnh, ${count('other')} việc khác`);
  drawSteps(parts.chart);
}

const laneOf = (kind) => Object.keys(LANES).indexOf(kind);
function drawSteps(chart) {
  const steps = chart.steps ?? [];
  const width = chart.clientWidth;
  if (!steps.length || !width) return;
  const now = Date.now();
  const from = now - SPAN;
  const x = (at) => ((Math.max(at, from) - from) / SPAN) * width;
  const height = LANE * laneOf('other') + LANE;
  if (chart.dataset.width !== String(width)) {
    chart.dataset.width = width;
    chart.setAttribute('viewBox', `0 0 ${width} ${height}`);
    chart.replaceChildren(svg('g', { class: 'grid' }), svg('g', { class: 'bars' }), svg('g', { class: 'fails' }));
    for (const part of [1 / 3, 2 / 3]) chart.firstChild.append(svg('path', { d: `M${width * part} 0V${height}` }));
  }
  const [, bars, fails] = chart.children;
  const need = (group, count, shape) => {
    while (group.children.length > count) group.lastElementChild.remove();
    while (group.children.length < count) group.append(svg('rect', shape));
  };
  need(bars, steps.length, { rx: 2 });
  steps.forEach((step, i) => {
    const bar = bars.children[i];
    const lane = laneOf(step.kind);
    const left = x(step.at);
    const asking = lane < 0;
    bar.setAttribute('class', step.kind);
    bar.setAttribute('x', Math.min(left, width - 3).toFixed(1));
    bar.setAttribute('width', Math.max(3, x(step.end ?? now) - left).toFixed(1));
    bar.setAttribute('y', asking ? 0 : lane * LANE + (LANE - BAR) / 2);
    bar.setAttribute('height', asking ? height : BAR);
  });
  // A white stop at the end of every step that failed.
  const failed = steps.filter((s) => s.failed && s.end >= from);
  need(fails, failed.length, { width: 2, height: LANE - 2 });
  failed.forEach((step, i) => {
    fails.children[i].setAttribute('x', Math.min(x(step.end) + 1, width - 2).toFixed(1));
    fails.children[i].setAttribute('y', laneOf(step.kind) * LANE + 1);
  });
}

function pointAt(chart, event) {
  const box = chart.getBoundingClientRect();
  const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
  if (!inside) { $('tip').hidden = true; return; }
  const at = Date.now() - SPAN + ((event.clientX - box.left) / box.width) * SPAN;
  const lane = Math.floor((event.clientY - box.top) / LANE);
  const slack = (4 / box.width) * SPAN;
  const distance = (s) => Math.max(s.at - at, at - (s.end ?? Date.now()), 0) + (laneOf(s.kind) < 0 ? 0 : Math.abs(laneOf(s.kind) - lane) * SPAN);
  const step = (chart.steps ?? []).filter((s) => distance(s) <= slack).sort((a, b) => distance(a) - distance(b))[0];
  const tip = $('tip');
  tip.hidden = !step;
  if (!step) return;
  const end = step.end ? (step.failed ? 'không thành công sau' : 'xong sau') : 'đang chạy';
  tip.replaceChildren(el('strong', step.text), el('span', `${timeOfDay(step.at)}, ${end} ${clock((step.end ?? Date.now()) - step.at)}`));
  tip.style.left = `${Math.min(event.clientX, innerWidth - tip.offsetWidth - 12)}px`;
  tip.style.top = `${box.top - tip.offsetHeight - 8}px`;
}

// ── One office ──────────────────────────────────────────────────────────────

const offices = new Map(); // session id → { node, parts, display, room }, for open sessions
const darkRooms = new Map(); // session id → { node, parts }, for closed ones
const roomById = new Map();

function buildOffice(id) {
  const parts = {
    plate: el('span.plate'),
    open: button('button.door', () => enter(id)),
    keeper: el('p.keeper'),
    state: el('p.state'),
    scene: el('div.scene'),
    reply: el('p'),
    request: el('p.request'),
    tally: el('p.tally'),
  };
  parts.bubble = el('div.bubble', parts.reply);
  const display = buildDisplay();
  const node = el('li.office',
    el('div.glass', parts.plate, el('div.who', el('h3', parts.open), parts.keeper), parts.state),
    el('div.room', display.node, el('div.stage', parts.scene, parts.bubble)),
    el('div.brief', parts.request, parts.tally));
  // The whole pod is one door, so it is the pod that hears the pointer.
  node.addEventListener('pointermove', (event) => pointAt(display.parts.chart, event));
  node.addEventListener('pointerleave', () => { $('tip').hidden = true; });
  return { node, parts, display, room: {} };
}

function updateOffice(office, room) {
  const { node, parts, room: before } = office;
  node.dataset.state = room.state;
  node.dataset.paint = room.number % PAINTS;
  setText(parts.plate, String(room.number));
  setText(parts.open, room.name);
  setText(parts.state, stateLine(room));
  setText(parts.keeper, people.inCharge(room));
  parts.keeper.hidden = !parts.keeper.textContent;

  updateDisplay(office.display, room);
  setText(parts.reply, room.reply ?? '');
  parts.bubble.hidden = !room.reply;

  parts.request.classList.toggle('blank', !room.request);
  setText(parts.request, room.request || 'Chưa có việc nào');
  const { steps, files, failed } = room.tally ?? {};
  parts.tally.hidden = !steps;
  const counts = [steps && ['', `${steps} bước`], files && ['', `sửa ${files} tệp`], failed && ['.failed', `${failed} lần không thành công`]];
  const wanted = counts.filter(Boolean).map(([, text]) => text).join('|');
  if (parts.tally.dataset.shown !== wanted) {
    parts.tally.dataset.shown = wanted;
    parts.tally.replaceChildren(...counts.filter(Boolean).map(([kind, text]) => el(`span${kind}`, text)));
  }

  if (before.state !== room.state || before.number !== room.number || before.staff !== room.staff) {
    // The same face and shirt as on the staff wall downstairs.
    const seed = room.staff ? seedOf(room.staff) : Math.floor(room.number / 100) + (room.number % 100);
    parts.scene.dataset.paint = room.staff ? seed % PAINTS : room.number % PAINTS;
    parts.scene.innerHTML = drawScene(room.state, seed);
  }
  // The light strip runs once along the ceiling for every new thing Claude does.
  if (before.revision !== undefined && before.revision !== room.revision && room.state === 'busy') {
    node.classList.remove('pulse');
    requestAnimationFrame(() => node.classList.add('pulse'));
  }
  office.room = room;
}

function buildDarkRoom(id) {
  const parts = { number: el('span.plate'), name: el('span.name'), time: el('span.time') };
  const open = button('button.dark-door', () => enter(id));
  open.append(parts.number, parts.name, parts.time);
  return { node: el('li', open), parts: { ...parts, open } };
}
function updateDarkRoom({ parts }, room) {
  setText(parts.number, String(room.number));
  setText(parts.name, room.name);
  setText(parts.time, darkLine(room));
}
function darkLine(room) {
  const person = people.get(room.staff);
  return person ? `${stateLine(room)}, ${person.name} phụ trách` : stateLine(room);
}

// ── The tower ───────────────────────────────────────────────────────────────

const storeys = new Map(); // floor number → { node, parts }

function buildStorey(number) {
  const parts = { name: el('h2'), folder: el('p.folder'), lights: el('ul.lights'), call: button('button.call-claude', () => startAt(number)), rooms: el('ul.rooms'), dark: el('ul.dark-rooms'), empty: el('p.empty') };
  const node = el('section.storey',
    el('div.core', el('span.level', String(number)), el('div.tenant', parts.name, parts.folder), parts.lights, parts.call),
    el('div.floor', parts.rooms, parts.empty, parts.dark));
  parts.call.textContent = 'Phiên mới';
  return { node, parts };
}

function keep(map, room, build, update) {
  if (!map.has(room.id)) map.set(room.id, build(room.id));
  update(map.get(room.id), room);
  return map.get(room.id).node;
}

const URGENCY = ['waiting', 'busy', 'idle'];
let current = null; // everything the office knows, also the rooms that are out of sight
let drawn = '';
const inSight = () => ({ ...current, floors: tidy(current.floors, Date.now(), visiting) });
const roomsOf = ({ floors }) => floors.flatMap((f) => f.rooms.map((r) => r.id)).join();
function render({ home, floors, staff, hr, director }) {
  current = { home, floors, staff, hr, director };
  people.update(staff, hr, floors);
  const seen = inSight();
  drawn = roomsOf(seen);
  const byNumber = new Map(seen.floors.map((f) => [f.floor, f]));
  const everyone = floors.flatMap((f) => f.rooms);
  roomById.clear();
  for (const room of everyone) roomById.set(room.id, room);
  const order = [];

  for (let number = Math.max(home, ...byNumber.keys()); number >= 1; number -= 1) {
    if (number === hr?.floor) { order.push(people.storey); continue; }
    if (!storeys.has(number)) storeys.set(number, buildStorey(number));
    const { node, parts } = storeys.get(number);
    const floor = byNumber.get(number);
    const rooms = floor?.rooms ?? [];
    const open = rooms.filter((r) => r.state !== 'closed');
    const dark = rooms.filter((r) => r.state === 'closed');
    const here = open.filter((r) => !r.called); // the others are at work in the director's office
    node.classList.toggle('vacant', !floor);
    node.dataset.light = URGENCY.find((state) => open.some((r) => r.state === state)) ?? 'off';
    node.setAttribute('aria-label', `Tầng ${number}${floor ? `, ${floor.name}` : ', còn trống'}`);
    setText(parts.name, floor?.name ?? 'Còn trống');
    setText(parts.folder, floor?.folder ?? '');
    setText(parts.empty, !floor ? '' : open.length ? 'Mọi người đang làm ở phòng Giám đốc.' : 'Không có ai đang làm ở đây. Bấm Phiên mới để giao việc cho Claude ở dự án này.');
    const lights = URGENCY.map((state) => [state, open.filter((r) => r.state === state).length]).filter(([, count]) => count);
    if (parts.lights.dataset.shown !== String(lights)) {
      parts.lights.dataset.shown = lights;
      parts.lights.replaceChildren(...lights.map(([state, count]) => el(`li.${state}`, `${count} ${STATES[state].toLowerCase()}`)));
    }
    parts.empty.hidden = !floor || here.length > 0 || (!open.length && dark.length > 0);
    parts.call.hidden = !floor || !chat.allowed;
    parts.call.setAttribute('aria-label', `Phiên mới ở ${floor?.name ?? ''}`);
    parts.rooms.hidden = !here.length;
    parts.dark.hidden = !dark.length;
    arrange(parts.dark, dark.map((room) => keep(darkRooms, room, buildDarkRoom, updateDarkRoom)));
    order.push(node);
    if (!node.isConnected) tower.append(node); // so the displays can be measured
    arrange(parts.rooms, here.map((room) => keep(offices, room, buildOffice, updateOffice)));
  }
  if (director) {
    const called = everyone.filter((r) => r.called && r.state !== 'closed').sort((a, b) => URGENCY.indexOf(a.state) - URGENCY.indexOf(b.state) || a.number - b.number);
    boss.update(director, called);
    if (!boss.storey.isConnected) tower.prepend(boss.storey);
    arrange(boss.rooms, called.map((room) => keep(offices, room, buildOffice, updateOffice)));
    order.unshift(boss.storey);
  }
  arrange(tower, order);
  for (const id of offices.keys()) if (!roomById.has(id) || roomById.get(id).state === 'closed') offices.delete(id);
  for (const [id, { node }] of darkRooms) if (roomById.get(id)?.state !== 'closed' || !node.isConnected) darkRooms.delete(id);
  drawAllSteps();

  greet(everyone);
  refresh();
  voice?.refresh();
  world?.update(seen);
}

function greet(everyone) {
  const inState = (state) => everyone.filter((r) => r.state === state);
  const [waiting, busy, idle] = URGENCY.map(inState);
  const words = [
    waiting.length && `${waiting.length} phòng cần bạn trả lời`,
    busy.length && `${busy.length} phòng đang làm việc`,
    idle.length && `${idle.length} phòng đang rảnh`,
  ].filter(Boolean);
  setText($('summary'), words.join(', ') || 'Không có phiên nào đang mở');
  document.title = waiting.length ? `(${waiting.length}) Văn phòng Claude` : 'Văn phòng Claude';

  const calls = $('calls');
  const wanted = waiting.map((r) => r.id).join();
  if (calls.dataset.shown === wanted) return;
  calls.dataset.shown = wanted;
  calls.replaceChildren(...waiting.map((room) => {
    const go = button('button.call', () => enter(room.id));
    go.append(`Tới phòng ${room.number}`);
    return go;
  }));
}

// ── The chat panel: every conversation together, or the one in the office you visit ──

const LINES_TOGETHER = 200;
const LONG = 600;
const DIRECTOR = 'director';
let visiting = null; // null: the shared chat with the director. Otherwise a session id, or { floor, ticket } before the first message is sent
let arriving = null; // a session just started: its room appears a moment later
const talks = new Map(); // session id → { revision, items }
const WHO = { you: 'Bạn', claude: 'Claude' };

const isWorking = (room) => room?.state === 'busy' || room?.state === 'waiting';
const isArriving = (id) => arriving?.id === id && Date.now() < arriving.until;
const refresh = () => (visiting ? refreshVisit() : refreshShared());

function markVisited() {
  for (const [id, { node }] of offices) node.classList.toggle('open', id === visiting);
  for (const [id, { node }] of darkRooms) node.classList.toggle('open', id === visiting);
}
function moveTo(where) {
  const goesOn = Boolean(where) && arriving?.id === where;
  visiting = where;
  lines.clear();
  $('talk').replaceChildren();
  document.body.classList.toggle('visiting', Boolean(where));
  $('visit-close').hidden = !where;
  $('steps-too').hidden = $('now').hidden = Boolean(where);
  chat.at(where ?? DIRECTOR, !where);
  voice?.moved(goesOn);
  if (current && roomsOf(inSight()) !== drawn) render(current); // a room out of sight opens up again while you are in it
  else if (current) refresh();
  markVisited();
  drawAllSteps();
}
function enter(id) {
  moveTo(id);
  showChat(true);
  if (typeof id === 'string') world?.visit(id);
  if (chat.allowed) readyToTalk();
  else $('visit-name').focus({ preventScroll: true });
}
/** Hands go to the box, unless you are talking instead of typing. */
function readyToTalk() {
  if (!voice?.on) chat.focus();
  else if (world?.shown) world.focus(); else $('visit-name').focus({ preventScroll: true });
}
const startAt = (floor) => enter({ floor, ticket: crypto.randomUUID() });

/** The first message has a room now, or a copy of the session has. Go there and wait for the door to open. */
function follow(id) {
  if (visiting === id) return;
  arriving = { id, until: Date.now() + 15_000 };
  enter(id);
}
function leave() {
  if (!visiting) return;
  const door = visiting.floor ? storeys.get(visiting.floor)?.parts.call : (offices.get(visiting) ?? darkRooms.get(visiting))?.parts.open;
  moveTo(null);
  if (world?.shown) world.focus(); else door?.focus();
}

/** What was said in a room, asked for again only when something new was written there. */
async function listen(room) {
  const before = talks.get(room.id);
  if (before?.revision === room.revision) return false;
  const now = { revision: room.revision, items: before?.items ?? [] };
  talks.set(room.id, now);
  try {
    now.items = (await (await fetch(`/api/talk/${encodeURIComponent(room.id)}`)).json()).items;
    return true;
  } catch { now.revision = -1; return false; }
}

async function refreshVisit() {
  const id = visiting;
  const room = roomById.get(id);
  if (room && arriving?.id === id) arriving = null;
  if (!room) {
    const floor = id.floor && current.floors.find((f) => f.floor === id.floor);
    if (!floor && !isArriving(id)) { leave(); return; }
    visit.dataset.state = 'idle';
    setText($('visit-number'), floor ? `Tầng ${floor.floor}` : 'Mới');
    setText($('visit-name'), 'Phiên mới');
    setText($('visit-state'), (floor && people.hrDoing()) || (floor ? `Ở dự án ${floor.name}` : 'Đang tới phòng'));
    $('visit-more').hidden = true;
    chat.update(null);
    drawTalk();
    return;
  }
  $('visit-more').hidden = false;
  markVisited();
  const floor = current.floors.find((f) => f.rooms.includes(room));
  visit.dataset.state = room.state;
  setText($('visit-number'), String(room.number));
  setText($('visit-name'), room.name);
  setText($('visit-state'), stateLine(room));
  const facts = [['Thư mục', floor?.folder], ['Nhánh', room.branch], ['Mô hình', room.model], ['Mở từ', room.source]];
  chat.update(room);
  $('visit-facts').replaceChildren(...facts.filter(([, v]) => v).map(([k, v]) => el('div', el('dt', k), el('dd', v))));
  drawTalk();
  if (await listen(room) && visiting === id) drawTalk();
}

// ── The shared chat ─────────────────────────────────────────────────────────

async function refreshShared() {
  const rooms = [...roomById.values()];
  const working = rooms.filter(isWorking);
  visit.dataset.state = current.director?.doing ? 'busy' : URGENCY.find((state) => working.some((r) => r.state === state)) ?? 'idle';
  setText($('visit-number'), 'GĐ');
  setText($('visit-name'), 'Phòng Giám đốc');
  setText($('visit-state'), current.director?.doing || (working.length ? `${working.length} người đang làm` : 'Đang chờ việc'));
  $('visit-more').hidden = true;
  chat.update(null, rooms);
  showNow();
  drawTalk();
  const news = await Promise.all([...rooms, ...(current.director ? [{ id: DIRECTOR, revision: current.director.revision }] : [])].map(listen));
  if (news.some(Boolean) && !visiting) drawTalk();
}

const nowLines = new Map(); // session id → { node, sign, plate, text, time }
/** One line per room at work, and per room that waits for you somewhere this window cannot answer. */
function showNow() {
  const rooms = [...roomById.values()].filter((r) => r.error || r.state === 'busy' || (r.state === 'waiting' && !r.asks?.length));
  for (const id of nowLines.keys()) if (!rooms.some((r) => r.id === id)) nowLines.delete(id);
  arrange($('now'), rooms.map((room) => {
    if (!nowLines.has(room.id)) {
      const parts = { plate: el('span.plate'), sign: el('span.sign'), text: el('span.what'), time: el('time') };
      const go = button('button', () => enter(room.id));
      go.append(parts.plate, parts.sign, parts.text, parts.time);
      nowLines.set(room.id, { ...parts, node: el('li', go) });
    }
    const { node, plate, sign, text, time } = nowLines.get(room.id);
    const line = linesOf(room).at(-1);
    node.className = room.error ? 'wrong' : room.state;
    setText(plate, String(room.number));
    setSign(sign, room.error ? 'ask' : line.kind);
    setText(text, room.error || (room.state === 'waiting' ? `Cần bạn trả lời ở ${room.source || 'nơi đang mở'}: ${line.text}` : line.text));
    setText(time, isWorking(room) ? clock(Date.now() - (line.at ?? room.since)) : '');
    return node;
  }));
}

function allTalks() {
  const book = talks.get(DIRECTOR)?.items ?? [];
  const jobs = book.flatMap((entry) => entry.jobs ?? []);
  const handedOver = (id, item) => item.who === 'you' && jobs.some((job) => job.room === id && item.text.startsWith(job.task.slice(0, 120)));
  const seen = new Set(); // a session continued elsewhere brings its whole past along
  const said = [...roomById.keys()].flatMap((id) => (talks.get(id)?.items ?? []).map((item) => ({ id, item })))
    .filter(({ item }) => item.who !== 'tool' || $('steps').checked)
    .filter(({ id, item }) => !handedOver(id, item)) // the director's own line already says who got what
    .filter(({ item: { who, at, text } }) => { const key = `${who} ${at} ${text}`; return !seen.has(key) && seen.add(key); })
    .concat(book.map((item) => ({ id: DIRECTOR, item })))
    .sort((a, b) => a.item.at - b.item.at)
    .slice(-LINES_TOGETHER);
  return [...said, ...[...chat.places()].flatMap(onTheWay)];
}
const onTheWay = (id) => chat.onTheWay(id, talks.get(id)?.items ?? []).map((item) => ({ id, item, coming: true }));

// ── Lines of conversation ───────────────────────────────────────────────────

function dayAndTime(at) {
  const date = new Date(at);
  const time = `${two(date.getHours())}:${two(date.getMinutes())}`;
  return date.toDateString() === new Date().toDateString() ? time : `${date.getDate()}/${date.getMonth() + 1} ${time}`;
}
function markOf(item, room) {
  if (item.failed) return 'không thành công';
  if (item.who !== 'tool') return '';
  if (item.end) return item.end - item.at >= 1000 ? clock(item.end - item.at) : '';
  if (!item.kind || !isWorking(room)) return '';
  return item.kind === 'ask' || room.state === 'waiting' ? 'chờ bạn' : 'đang chạy';
}

const JOB_STATES = { busy: 'đang làm', waiting: 'cần bạn trả lời', idle: 'đã trả lời', closed: 'đã về' };
function jobLine({ name, task, room, number, state, error, after }) {
  const go = button('button', () => enter(room));
  go.disabled = !state;
  go.append(el('span.plate', String(number ?? '…')), el('strong', name), el('span.stand', error ? 'chưa gọi được' : after ? `đợi ${after} xong` : JOB_STATES[state] ?? 'đang vào phòng'), el('span.what', task));
  if (error) go.append(el('span.why', error));
  const node = el('li', go);
  node.dataset.state = error ? 'wrong' : after ? 'later' : state ?? '';
  return node;
}

const lines = new Map(); // key → { node, shown }: a line is only made again when something in it changes, so clicks and selections survive
const unfolded = new Set();
function talkLine({ id, item, coming }, key) {
  const room = roomById.get(id);
  const mark = markOf(item, room);
  const long = !visiting && item.who === 'claude' && !coming && (item.text.length > LONG || item.text.split('\n').length > 10);
  const jobs = item.jobs?.map((job) => ({ ...job, after: job.waiting && item.jobs.filter((j) => j.step === job.step - 1).map((j) => j.name).join(', '), state: roomById.get(job.room)?.state, number: roomById.get(job.room)?.number }));
  const speaker = item.who === 'claude' ? (!visiting && people.get(room?.staff)?.name) || WHO.claude : item.who === DIRECTOR ? current.director.title : WHO[item.who];
  const shown = JSON.stringify([item.text, mark, room?.number, speaker, jobs, unfolded.has(key), Boolean(coming)]);
  const before = lines.get(key);
  if (before?.shown === shown) return before.node;

  const line = el(`li.${item.who}${coming ? '.on-the-way' : ''}`);
  if (visiting) { if (speaker) line.append(el('strong', speaker)); } else {
    const plate = button('button.plate', () => enter(id));
    plate.textContent = room?.number ?? 'Mới';
    plate.disabled = !room;
    plate.title = room ? `Vào phòng ${room.number}, ${room.name}` : '';
    const from = id === DIRECTOR ? [] : [plate];
    if (speaker) line.append(el('div.from', ...from, el('strong', speaker), el('time', item.at ? dayAndTime(item.at) : '')));
    else line.append(...from);
  }
  if (item.who === 'tool') {
    const sign = el('span.sign');
    setSign(sign, item.kind ?? 'other');
    line.append(sign);
  }
  const shots = item.shots ?? Array.from({ length: item.pictures ?? 0 }, (_, i) => `/api/picture/${encodeURIComponent(id)}/${item.where}/${i}`);
  if (shots.length) line.append(showPictures({ el, button }, shots));
  if (!shots.length || item.text !== `(${shots.length} ảnh)`) line.append(el(long && !unfolded.has(key) ? 'p.folded' : 'p', item.text));
  if (long) {
    const more = button('button.more', () => { if (!unfolded.delete(key)) unfolded.add(key); drawTalk(); });
    more.textContent = unfolded.has(key) ? 'Thu gọn' : 'Xem hết';
    line.append(more);
  }
  if (jobs?.length) line.append(el('ul.jobs', ...jobs.map(jobLine)));
  if (mark) line.append(el(item.failed ? 'em' : 'span.took', mark));
  lines.set(key, { node: line, shown });
  return line;
}

/** The recorded conversation, then what is still on its way: your message being sent, Claude's words as they arrive. */
function drawTalk() {
  const talk = $('talk');
  const atEnd = talk.scrollHeight - talk.scrollTop - talk.clientHeight < 60;
  const first = !talk.childElementCount;
  const here = visiting?.ticket ?? visiting;
  const wanted = here ? [...(talks.get(here)?.items ?? []).map((item) => ({ id: here, item })), ...onTheWay(here)] : allTalks();
  const count = new Map();
  const keys = new Set();
  const nodes = wanted.map((entry) => {
    const base = `${entry.id} ${entry.item.who} ${entry.item.at ?? 'đang nói'} ${entry.coming ? 'coming' : ''}`;
    count.set(base, (count.get(base) ?? 0) + 1);
    const key = `${base} ${count.get(base)}`;
    keys.add(key);
    return talkLine(entry, key);
  });
  for (const key of lines.keys()) if (!keys.has(key)) lines.delete(key);
  if (!nodes.length) nodes.push(el('li.note', el('p', !visiting ? 'Nhắn việc ở khung bên dưới. Giám đốc sẽ chia việc và gọi từng người vào làm.' : roomById.has(here) ? 'Phòng này chưa có cuộc trò chuyện nào.' : 'Nhắn việc đầu tiên ở khung bên dưới.')));
  arrange(talk, nodes);
  if (first || atEnd || chat.justSent()) talk.scrollTop = talk.scrollHeight;
  voice?.hear();
}

// ── Voices ──────────────────────────────────────────────────────────────────

const callerOf = (room) => people.get(room?.staff)?.name ?? WHO.claude;
/** Who hears you when you talk now. */
function partner() {
  if (!visiting) return current?.director?.name ?? 'Giám đốc';
  const room = roomById.get(visiting);
  return room ? `${callerOf(room)}, phòng ${room.number}` : 'phiên mới';
}
/** What may be read aloud: in a room all that Claude says there, in the shared chat the director and the last word of everyone who is done. */
function toHear() {
  const rooms = visiting ? [roomById.get(visiting)].filter(Boolean) : [...roomById.values()];
  const by = (room) => ({ room: room.id, who: room.staff ?? '', name: callerOf(room) });
  const said = (id) => (talks.get(id)?.items ?? []).filter((item) => item.who === 'claude' || item.who === DIRECTOR);
  const line = (id, item) => ({ key: `${id} ${item.at} ${item.text.length}`, at: item.at, text: item.text });
  const lines = visiting ? rooms.flatMap((room) => said(room.id).map((item) => ({ ...by(room), ...line(room.id, item) }))) : [
    ...said(DIRECTOR).map((item) => ({ room: DIRECTOR, who: DIRECTOR, name: partner(), ...line(DIRECTOR, item) })),
    ...rooms.filter((room) => room.route === 'here' && room.state === 'idle').flatMap((room) => said(room.id).slice(-1).map((item) => ({ ...by(room), ...line(room.id, item), text: `${callerOf(room)} báo: ${item.text}` }))),
  ];
  const asks = rooms.flatMap((room) => (room.asks ?? []).map((ask) => ({ ...by(room), key: ask.request, text: askInWords(callerOf(room), ask, Boolean(visiting)) })));
  return [...lines.sort((a, b) => a.at - b.at), ...asks];
}

let voice = null; // stays null without its files: typing works all the same
let askInWords = null;
const placeVoice = () => { if (voice) (world?.shown ? $('world') : $('voice-home')).append(voice.node); };
async function loadVoice() {
  try {
    const [{ openVoice }, speech] = await Promise.all([import('/voice.js'), import('/speech.js')]);
    askInWords = speech.askInWords;
    voice = openVoice({
      el, button, setText, partner,
      order: chat.order, speak: chat.speak, put: chat.put,
      lines: toHear,
      speaking: (who) => world?.speaking(who),
      done: () => { if (world?.shown) world.focus(); },
    });
    placeVoice();
  } catch (error) {
    // A window that was open before the last update still talks to the old office, which does not have these files.
    console.error(error);
    if ($('view-note').hidden) note('Để nói chuyện bằng giọng nói, đóng cửa sổ này rồi mở lại Văn phòng Claude từ desktop.');
  }
}

const boss = openDirector({ el, setText });
const people = openStaff({ el, button, setText, arrange, enter: (id) => enter(id), order: (...args) => chat.order(...args), allowed: () => chat.allowed });
const chat = openChat({
  el, button, setText, people,
  follow,
  redraw: () => drawTalk(),
});

$('visit-close').addEventListener('click', leave);
$('steps').checked = localStorage.getItem('office-steps') === 'yes';
$('steps').addEventListener('change', () => { localStorage.setItem('office-steps', $('steps').checked ? 'yes' : 'no'); drawTalk(); });
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  if (world?.shown && world.typing) world.focus(); // first back to walking, then out of the room
  else leave();
});

// ── The same office as a 3D game ────────────────────────────────────────────

let world = null; // stays null when this computer cannot show it: the flat page has everything too
let opening = null;
function note(text) { setText($('view-note'), text); $('view-note').hidden = !text; }
function showChat(is) {
  document.body.classList.toggle('chat-away', !is);
  setText($('chat-switch'), is ? 'Ẩn khung chat' : 'Hiện khung chat');
}
function showWorld(is) {
  document.body.classList.toggle('in-world', is);
  $('chat-switch').hidden = !is;
  setText($('view-switch'), is ? 'Xem dạng phẳng' : 'Vào văn phòng 3D');
  $('view-switch').hidden = false;
  if (is) world.show(); else { world?.hide(); showChat(true); drawAllSteps(); }
  placeVoice();
}
async function loadWorld() {
  const { openWorld } = await import('/world.js');
  world = openWorld({
    root: $('world'), el, button, setText,
    go: {
      enter, startAt, seedOf,
      allowed: () => chat.allowed,
      recruit: () => people.recruit(),
      director: () => { if (visiting) moveTo(null); showChat(true); readyToTalk(); },
      write: () => { showChat(true); chat.focus(); },
      flat: (why) => { showWorld(false); if (why) note(`${why} Đang xem dạng phẳng, mọi việc vẫn chạy.`); },
    },
    say: { linesOf, stateLine, clock },
  });
  if (current) world.update(inSight());
}
async function enterWorld() {
  note('');
  try {
    if (!world) await (opening ??= loadWorld());
    showWorld(true);
  } catch (error) {
    console.error(error);
    opening = null;
    showWorld(false);
    // A window that was open before the last update still talks to the old office, which does not have the 3D files.
    const missing = !(await fetch('/world.js', { method: 'GET' }).catch(() => null))?.ok;
    note(missing ? 'Để vào văn phòng 3D, đóng cửa sổ này rồi mở lại Văn phòng Claude từ desktop.' : 'Máy này chưa mở được 3D nên đang xem dạng phẳng. Mọi việc vẫn chạy như thường.');
  } finally { document.body.classList.remove('opening-world'); }
}
$('view-switch').addEventListener('click', () => {
  const to = world?.shown ? 'flat' : '3d';
  localStorage.setItem('office-view', to);
  if (to === '3d') enterWorld(); else showWorld(false);
});
$('chat-switch').addEventListener('click', () => { showChat(document.body.classList.contains('chat-away')); world.focus(); });

// ── Every second: clocks tick and the displays move on ──────────────────────

const offline = () => document.body.classList.contains('offline');
function drawAllSteps() {
  for (const { display } of offices.values()) drawSteps(display.parts.chart);
}
function skyAt(hour) {
  if (hour >= 5 && hour < 7) return 'dawn';
  if (hour >= 7 && hour < 17) return 'day';
  return hour >= 17 && hour < 19 ? 'dusk' : 'night';
}
function everySecond() {
  const now = new Date();
  document.body.dataset.sky = skyAt(now.getHours());
  setText($('clock'), timeOfDay(now));
  if (!current || offline()) return;
  if (roomsOf(inSight()) !== drawn) render(current);
  for (const { parts, display, room } of offices.values()) {
    setText(parts.state, stateLine(room));
    for (const { lastChild: timer } of display.parts.doing.children) {
      if (timer.dataset.since) setText(timer, clock(now - Number(timer.dataset.since)));
    }
    drawSteps(display.parts.chart);
  }
  for (const [id, { parts }] of darkRooms) setText(parts.time, darkLine(roomById.get(id)));
  const room = visiting && roomById.get(visiting);
  if (room) setText($('visit-state'), stateLine(room));
  else if (visiting) refreshVisit();
  else showNow();
}
$('roof').innerHTML = drawRoof();
everySecond();
setInterval(everySecond, 1000);
addEventListener('resize', drawAllSteps);

chat.at(DIRECTOR, true);
if (chat.allowed) loadVoice();
if (localStorage.getItem('office-view') === 'flat') showWorld(false);
else { document.body.classList.add('opening-world'); enterWorld(); }

// ── Live updates ────────────────────────────────────────────────────────────

const events = new EventSource('/api/events');
function online() {
  document.body.classList.remove('offline');
  setText($('live'), 'Trực tiếp');
}
events.onmessage = (event) => {
  online();
  render(JSON.parse(event.data));
};
events.addEventListener('draft', (event) => chat.draft(JSON.parse(event.data)));
events.onerror = () => {
  document.body.classList.add('offline');
  setText($('live'), 'Mất kết nối');
  setText($('summary'), 'Đóng cửa sổ này rồi mở lại Văn phòng Claude từ desktop.');
};
events.onopen = () => {
  if (!offline()) return;
  online();
  talks.clear(); // it may be a new office that counts from the start
  if (current) render(current);
};
