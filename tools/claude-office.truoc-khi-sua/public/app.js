import { drawScene } from '/scene.js';

const STATES = {
  busy: 'Đang làm việc',
  waiting: 'Cần bạn trả lời',
  idle: 'Đang rảnh',
  closed: 'Đã về',
};
const PAINTS = 6;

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
function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function ago(time) {
  const minutes = Math.floor((Date.now() - time) / 60_000);
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ`;
  return `${Math.floor(hours / 24)} ngày`;
}
function stateLine(room) {
  const time = ago(room.since);
  if (room.state === 'closed') return time === 'vừa xong' ? 'Vừa về' : `Đã về ${time} trước`;
  return time === 'vừa xong' ? STATES[room.state] : `${STATES[room.state]}, ${time}`;
}

// ── One office ──────────────────────────────────────────────────────────────

const offices = new Map(); // session id → { node, parts, room }

function buildOffice(id) {
  const open = el('button.door');
  open.type = 'button';
  open.addEventListener('click', () => enter(id));
  const parts = {
    plate: el('span.plate'),
    open,
    state: el('p.state'),
    board: el('p.board'),
    bubble: el('div.bubble'),
    activity: el('p.activity'),
    reply: el('p.reply'),
    scene: el('div.scene'),
  };
  parts.bubble.append(parts.activity, parts.reply);
  const node = el('li.office',
    el('div.wall-top', parts.plate, el('div.who', el('h3', open), parts.state)),
    parts.board,
    el('div.stage', parts.scene, parts.bubble));
  return { node, parts, room: {} };
}

function updateOffice(office, room) {
  const { node, parts, room: before } = office;
  node.dataset.state = room.state;
  node.dataset.paint = room.number % PAINTS;
  setText(parts.plate, String(room.number));
  setText(parts.open, room.name);
  setText(parts.state, stateLine(room));

  parts.board.hidden = room.state === 'closed';
  parts.board.classList.toggle('blank', !room.request);
  setText(parts.board, room.request || 'Chưa được giao việc');

  setText(parts.activity, room.activity);
  parts.activity.hidden = !room.activity;
  // While a question is on the table the question itself is what matters.
  const reply = room.state === 'waiting' && room.activity ? '' : room.reply;
  setText(parts.reply, reply);
  parts.reply.hidden = !reply;
  parts.bubble.hidden = room.state === 'closed' || !(room.activity || reply);

  if (before.state !== room.state || before.number !== room.number) {
    parts.scene.innerHTML = drawScene(room.state, Math.floor(room.number / 100) + (room.number % 100));
  }
  office.room = room;
}

// ── The tower ───────────────────────────────────────────────────────────────

const storeys = new Map(); // floor number → { node, parts }

function buildStorey(number) {
  const parts = { name: el('h2'), folder: el('p.folder'), rooms: el('ul.rooms'), empty: el('p.empty') };
  const node = el('section.storey',
    el('div.stairs', el('span.level', String(number)), el('div.tenant', parts.name, parts.folder)),
    parts.rooms, parts.empty);
  return { node, parts };
}

function arrange(parent, nodes) {
  nodes.forEach((node, i) => {
    if (parent.children[i] !== node) parent.insertBefore(node, parent.children[i] ?? null);
  });
  while (parent.children.length > nodes.length) parent.lastElementChild.remove();
}

let current = null;
function render({ home, floors }) {
  current = { home, floors };
  const byNumber = new Map(floors.map((f) => [f.floor, f]));
  const top = Math.max(home, ...byNumber.keys());
  const seen = new Set();
  const order = [];

  for (let number = top; number >= 1; number -= 1) {
    if (!storeys.has(number)) storeys.set(number, buildStorey(number));
    const { node, parts } = storeys.get(number);
    const floor = byNumber.get(number);
    const rooms = floor?.rooms ?? [];
    node.classList.toggle('vacant', !floor);
    node.setAttribute('aria-label', `Tầng ${number}${floor ? `, ${floor.name}` : ', còn trống'}`);
    setText(parts.name, floor?.name ?? 'Còn trống');
    setText(parts.folder, floor?.folder ?? '');
    setText(parts.empty, floor ? 'Chưa có phiên nào trong 7 ngày qua. Mở Claude trong thư mục này, đèn sẽ sáng.' : '');
    parts.empty.hidden = !floor || rooms.length > 0;
    parts.rooms.hidden = rooms.length === 0;

    arrange(parts.rooms, rooms.map((room) => {
      seen.add(room.id);
      if (!offices.has(room.id)) offices.set(room.id, buildOffice(room.id));
      const office = offices.get(room.id);
      updateOffice(office, room);
      return office.node;
    }));
    order.push(node);
  }
  arrange(tower, order);
  for (const id of offices.keys()) if (!seen.has(id)) offices.delete(id);

  const everyone = floors.flatMap((f) => f.rooms);
  const count = (state) => everyone.filter((r) => r.state === state).length;
  const [busy, waiting, idle] = [count('busy'), count('waiting'), count('idle')];
  const words = [
    waiting && `${waiting} phòng cần bạn trả lời`,
    busy && `${busy} phòng đang làm việc`,
    idle && `${idle} phòng đang rảnh`,
  ].filter(Boolean);
  setText($('summary'), words.join(', ') || 'Không có phiên nào đang mở');
  $('summary').classList.toggle('call', waiting > 0);
  document.title = waiting ? `(${waiting}) Văn phòng Claude` : 'Văn phòng Claude';

  if (visiting) refreshVisit();
}

// ── Visiting an office ──────────────────────────────────────────────────────

let visiting = null;
let shownRevision = -1;
const WHO = { you: 'Bạn', claude: 'Claude' };

function enter(id) {
  visiting = id;
  shownRevision = -1;
  $('talk').replaceChildren();
  visit.hidden = false;
  document.body.classList.add('visiting');
  for (const [other, { node }] of offices) node.classList.toggle('open', other === id);
  refreshVisit();
  $('visit-name').focus();
}
function leave() {
  if (!visiting) return;
  const office = offices.get(visiting);
  visiting = null;
  visit.hidden = true;
  document.body.classList.remove('visiting');
  office?.node.classList.remove('open');
  office?.parts.open.focus();
}

async function refreshVisit() {
  const id = visiting;
  const room = offices.get(id)?.room;
  if (!room) { leave(); return; }
  const floor = current.floors.find((f) => f.rooms.includes(room));
  visit.dataset.paint = room.number % PAINTS;
  visit.dataset.state = room.state;
  setText($('visit-number'), String(room.number));
  setText($('visit-name'), room.name);
  setText($('visit-state'), stateLine(room) + (room.activity ? `: ${room.activity}` : ''));
  const facts = [['Thư mục', floor?.folder], ['Nhánh', room.branch], ['Mô hình', room.model], ['Mở từ', room.source]];
  $('visit-facts').replaceChildren(...facts.filter(([, v]) => v).map(([k, v]) => el('div', el('dt', k), el('dd', v))));

  if (shownRevision === room.revision) return;
  shownRevision = room.revision;
  let items;
  try {
    items = (await (await fetch(`/api/talk/${encodeURIComponent(id)}`)).json()).items;
  } catch { shownRevision = -1; return; }
  if (visiting !== id) return;

  const talk = $('talk');
  const atEnd = talk.scrollHeight - talk.scrollTop - talk.clientHeight < 60;
  const first = !talk.childElementCount;
  talk.replaceChildren(...items.map((item) => {
    const line = el(`li.${item.who}`);
    if (WHO[item.who]) line.append(el('strong', WHO[item.who]));
    line.append(el('p', item.text));
    if (item.failed) line.append(el('em', 'không thành công'));
    return line;
  }));
  if (!items.length) talk.append(el('li.note', el('p', 'Phòng này chưa có cuộc trò chuyện nào.')));
  if (first || atEnd) talk.scrollTop = talk.scrollHeight;
}

$('visit-close').addEventListener('click', leave);
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') leave(); });

// ── Live updates ────────────────────────────────────────────────────────────

const events = new EventSource('/api/events');
events.onmessage = (event) => {
  document.body.classList.remove('offline');
  render(JSON.parse(event.data));
};
events.onerror = () => {
  document.body.classList.add('offline');
  setText($('summary'), 'Mất kết nối. Đóng cửa sổ này rồi mở lại Văn phòng Claude từ desktop.');
};
events.onopen = () => {
  if (!document.body.classList.contains('offline')) return;
  document.body.classList.remove('offline');
  if (current) render(current);
};
setInterval(() => { if (current && !document.body.classList.contains('offline')) render(current); }, 20_000);
