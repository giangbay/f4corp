// The 3D office on paper: which rooms a floor has, what stands where, who sits where, and the way from one place to another.
// Nothing here draws anything, so all of it can be tested without a screen.
// Metres, chosen to feel right: there is no drawing of a real office behind them.
// x runs from the lift (0) to the far wall, z from the back windows (-DEEP) to the front ones (DEEP). A turn is a quarter; 0 faces +z.

export const DEEP = 10;
const ROOM = { wide: 7, deep: 6 };
const LOBBY = 8.5;
const FEWEST_COLUMNS = 4;
const STATION = 5; // width of one work place in the director's office
const PER_TABLE = 3;

/** What takes up space on the floor, before turning. Anything not listed can be walked over. */
const FOOTPRINT = {
  desk: [1.9, 0.85], bossdesk: [3.2, 1.1], sofa: [2.2, 0.9], table: [1.1, 0.6], plant: [0.55, 0.55], shelf: [1.8, 0.4], counter: [3.2, 0.7],
  fridge: [0.8, 0.7], pingpong: [2.7, 1.5], hightable: [0.7, 0.7], kiosk: [0.8, 0.4], crate: [1, 1], lamp: [0.35, 0.35], planter: [2.4, 0.5],
};

const LIFT = { x: 2, z: -8, yaw: 0 };
const LANDING = { x: 4.4, z: 0, yaw: Math.PI / 2 };

function sketch(w) {
  const plan = { w, items: [], solids: [], posts: [], waiting: [], lift: LIFT, landing: LANDING };
  /** A corner of the floor with its own middle and direction. */
  plan.frame = (cx, cz, turn = 0) => {
    const [s, c] = [[0, 1], [1, 0], [0, -1], [-1, 0]][turn];
    const spot = (x, z, more = 0) => ({ x: cx + x * c + z * s, z: cz - x * s + z * c, yaw: (((turn + more) % 4) * Math.PI) / 2 });
    const put = (type, x, z, more = 0, extra = {}) => {
      const at = spot(x, z, more);
      plan.items.push({ type, ...at, ...extra });
      const size = extra.size ?? FOOTPRINT[type];
      if (!size) return;
      const [a, b] = (turn + more) % 2 ? [size[1], size[0]] : size;
      plan.solids.push({ x0: at.x - a / 2, x1: at.x + a / 2, z0: at.z - b / 2, z1: at.z + b / 2 });
    };
    const glass = (x, z, length, more = 0) => put('glass', x, z, more, { size: [length, 0.1] });
    return { spot, put, glass };
  };
  const hall = plan.frame(0, 0);
  hall.put('lift', LIFT.x, LIFT.z);
  hall.glass(LIFT.x - 1.5, LIFT.z, 2.4, 1);
  hall.glass(LIFT.x + 1.5, LIFT.z, 2.4, 1);
  hall.glass(LIFT.x, LIFT.z - 1.25, 3);
  for (const [x, z] of [[0.9, -5.6], [0.9, 9.2]]) hall.put('plant', x, z, 0, { big: true });
  return { plan, hall };
}

/** The desk, the chair and the display that go with one session. */
function workplace(plan, f, id, { screenAt, wide, area, strip }) {
  f.put('desk', 0, -0.2);
  f.put('chair', 0, -1.05);
  plan.posts.push({ id, seat: f.spot(0, -1.05), visitor: f.spot(0.95, 1.35, 2), screen: { ...f.spot(0, screenAt), wide }, middle: f.spot(0, 0), area, strip: strip === undefined ? null : f.spot(0, strip) });
}

function office(plan, f, id, paint) {
  f.glass(-2.2, 3, 2.6);
  f.glass(2.2, 3, 2.6);
  f.put('wall', 0, -2.98, 0, { paint, wide: 6.9 });
  f.put('rug', 0, 0, 0, { paint, wide: 4, deep: 3.4 });
  f.put('plant', 2.9, -2.4);
  f.put('shelf', -2.4, -2.72);
  f.put('sofa', -2.95, 0.9, 1, { paint });
  f.put('lamp', 2.95, 2.2);
  workplace(plan, f, id, { screenAt: -2.8, wide: 3.4, area: [6.8, 5.8], strip: 3 });
}

const COMMONS = [
  (f) => { f.put('rug', 0, -0.4, 0, { paint: 4, wide: 5, deep: 3.6 }); f.put('sofa', 0, -2.2, 0, { paint: 1 }); f.put('sofa', -2.4, -0.4, 1, { paint: 2 }); f.put('table', 0, -0.6); f.put('plant', 2.4, -2.4, 0, { big: true }); f.put('lamp', -2.5, -2.4); },
  (f) => { f.put('counter', -0.5, -2.5); f.put('fridge', 1.7, -2.5); f.put('hightable', -1.6, 0.2); f.put('hightable', 1.4, 0.2); f.put('plant', 2.9, -2.4); },
  (f) => { f.put('pingpong', 0, -0.6); f.put('planter', 0, -2.65); },
  (f) => { f.put('planter', -1.6, -2.6); f.put('planter', 1.6, -2.6); f.put('planter', 0, 0.4); f.put('sofa', 0, -1.1, 0, { paint: 3 }); },
];

/** @param rooms {{id: string, number: number}[]} a room keeps its place on the floor for as long as it keeps its number */
export function projectPlan(rooms) {
  const bySlot = new Map(rooms.map((r) => [(r.number % 100) - 1, r]));
  const columns = Math.max(FEWEST_COLUMNS, ...[...bySlot.keys()].map((slot) => (slot >> 1) + 1));
  const { plan, hall } = sketch(LOBBY + columns * ROOM.wide + 0.4);
  hall.put('kiosk', 5.6, -4.4);
  plan.kiosk = hall.spot(5.6, -3.3, 2);
  hall.put('sofa', 5, 8.9, 2, { paint: 0 });
  hall.put('table', 5, 7.4);
  hall.put('runner', (plan.w + 3) / 2, 0, 0, { wide: plan.w - 4, deep: 3 });
  for (let slot = 0; slot < columns * 2; slot += 1) {
    const front = slot % 2;
    const f = plan.frame(LOBBY + ((slot >> 1) + 0.5) * ROOM.wide, front ? 7 : -7, front ? 2 : 0);
    const room = bySlot.get(slot);
    if (room) office(plan, f, room.id, room.number % 6); else COMMONS[((slot * 3) >> 1) % COMMONS.length](f);
  }
  // One glass wall between two neighbours, not two.
  for (let column = 0; column <= columns; column += 1) {
    for (const front of [0, 1]) {
      if (bySlot.has((column - 1) * 2 + front) || bySlot.has(column * 2 + front)) hall.glass(LOBBY + column * ROOM.wide, front ? 7 : -7, ROOM.deep, 1);
    }
  }
  return plan;
}

/** @param seats {Map<string, number>} session → its place at the director's */
export function bossPlan(seats) {
  const columns = Math.max(3, ...[...seats.values()].map((seat) => (seat >> 1) + 1));
  const { plan, hall } = sketch(LOBBY + columns * STATION + 9);
  const bySeat = new Map([...seats].map(([id, seat]) => [seat, id]));
  hall.put('runner', (plan.w - 3) / 2, 0, 0, { wide: plan.w - 10, deep: 2.6 });
  for (let seat = 0; seat < columns * 2; seat += 1) {
    const front = seat % 2;
    const f = plan.frame(LOBBY + ((seat >> 1) + 0.5) * STATION, front ? 6.6 : -6.6, front ? 2 : 0);
    f.put('rug', 0, 0, 0, { paint: seat % 6, wide: 4.4, deep: 3.8 });
    if (bySeat.has(seat)) {
      f.put('stand', 0, -2.3, 0, { size: [2.8, 0.2] });
      workplace(plan, f, bySeat.get(seat), { screenAt: -2.18, wide: 2.7, area: [4.4, 3.8] });
    } else { f.put('desk', 0, -0.2, 0, { shut: true }); f.put('chair', 0, -1.05); }
  }
  const end = plan.frame(plan.w - 4.6, 0, 3);
  end.put('rug', 0, 0.6, 0, { paint: 4, wide: 9, deep: 6.4 });
  end.put('bossdesk', 0, 0);
  end.put('chair', 0, -1.15, 0, { boss: true });
  end.put('sign', 0, -4.5);
  end.put('planter', -6.4, -3.6);
  end.put('planter', 6.4, -3.6);
  end.put('shelf', -4, -4.2, 0, { wide: 1.8 });
  end.put('shelf', 4, -4.2, 0, { wide: 1.8 });
  end.put('lamp', 2.6, -1);
  plan.boss = { seat: end.spot(0, -1.15), visitor: end.spot(1, 1.9, 2) };
  hall.put('sofa', 5, 8.9, 2, { paint: 1 });
  hall.put('table', 5, 7.4);
  hall.put('sofa', 5, -8.9, 0, { paint: 1 });
  hall.put('table', 5, -7.4);
  return plan;
}

export function hrPlan(team, waiting) {
  const tables = Math.max(3, Math.ceil(waiting / PER_TABLE));
  const { plan, hall } = sketch(Math.max(30, LOBBY + tables * 4.6 + 3));
  hall.put('runner', (plan.w + 3) / 2, 0, 0, { wide: plan.w - 4, deep: 3 });
  plan.team = new Map(team.map((member, i) => {
    const f = plan.frame(LOBBY + 4 + i * 7.5, -6.4);
    f.put('rug', 0, 0, 0, { paint: 5 - i, wide: 5, deep: 4 });
    f.put('desk', 0, -0.2);
    f.put('chair', 0, -1.05);
    f.put('shelf', -2, -3);
    f.put('plant', 2.2, -2.9);
    return [member.id, { seat: f.spot(0, -1.05), visitor: f.spot(0.95, 1.35, 2) }];
  }));
  for (let i = 0; i < tables; i += 1) hall.put('hightable', LOBBY + 2.5 + i * 4.6, 6.2);
  for (let i = 0; i < waiting; i += 1) {
    const angle = ((i % PER_TABLE) / PER_TABLE) * Math.PI * 2 + 0.6;
    const x = LOBBY + 2.5 + Math.floor(i / PER_TABLE) * 4.6 + Math.sin(angle) * 1.1;
    const z = 6.2 + Math.cos(angle) * 1.1;
    plan.waiting.push({ x, z, yaw: angle + Math.PI });
  }
  hall.put('sofa', 5, 8.9, 2, { paint: 2 });
  hall.put('sofa', 5, -8.9, 0, { paint: 3 });
  hall.put('counter', plan.w - 3, -8.6);
  hall.put('pingpong', plan.w - 3.2, -4.6);
  hall.put('planter', LOBBY + 2, 9.3);
  hall.put('planter', LOBBY + 8, 9.3);
  hall.put('plant', plan.w - 1, 9, 0, { big: true });
  return plan;
}

export function vacantPlan() {
  const { plan, hall } = sketch(LOBBY + FEWEST_COLUMNS * ROOM.wide + 0.4);
  for (const [x, z] of [[12, -7], [13.2, -7.2], [12.5, -5.6], [24, 6], [25.3, 6.4], [30, -8]]) hall.put('crate', x, z);
  return plan;
}

// ── The whole building ──────────────────────────────────────────────────────

/** Whoever has a seat keeps it; newcomers take the first free one. */
export function takeSeats(seats, ids) {
  for (const id of [...seats.keys()]) if (!ids.includes(id)) seats.delete(id);
  for (const id of ids) {
    if (seats.has(id)) continue;
    let seat = 0;
    while ([...seats.values()].includes(seat)) seat += 1;
    seats.set(id, seat);
  }
  return seats;
}

const URGENCY = ['waiting', 'busy', 'idle'];
const isOpen = (room) => room.state !== 'closed';

/** A room stays in sight this long after its session has closed. */
export const TIDY_AFTER = 5 * 60_000;
/** The floors as you see them: rooms closed for longer are out of sight, except the one you are in. Their conversations are kept. */
export const tidy = (floors, now, visiting) => floors.map((f) => ({ ...f, rooms: f.rooms.filter((r) => isOpen(r) || r.id === visiting || now - r.since < TIDY_AFTER) }));
const lightOf = (rooms) => URGENCY.find((state) => rooms.some((r) => r.state === state)) ?? 'off';

/**
 * Every floor from the top down, and where everybody belongs right now.
 * @param news what the server sends @param seats kept between calls @param seedOf one face per person, as on the flat page
 */
export function survey({ home, floors, staff, hr, director }, seats, seedOf) {
  const byNumber = new Map(floors.map((f) => [f.floor, f]));
  const everyone = floors.flatMap((f) => f.rooms);
  const open = everyone.filter(isOpen);
  const called = director ? open.filter((r) => r.called) : [];
  takeSeats(seats, called.map((r) => r.id));
  const top = Math.max(home, ...byNumber.keys());
  const free = (staff ?? []).filter((p) => !open.some((r) => r.staff === p.id));
  const storeys = [];
  const people = [];

  if (director) {
    const plan = bossPlan(seats);
    storeys.push({ level: top + 1, sign: 'GĐ', kind: 'boss', name: 'Phòng Giám đốc', rooms: called, light: director.doing ? 'busy' : lightOf(called), plan });
    people.push({ key: 'director', level: top + 1, ...plan.boss, seated: true, name: director.name, seed: seedOf(director.id), paint: seedOf(director.id) % 6, state: director.doing ? 'busy' : 'idle', line: director.doing || director.next || director.title });
  }
  for (let level = top; level >= 1; level -= 1) {
    const floor = byNumber.get(level);
    if (level === hr?.floor) {
      const plan = hrPlan(hr.team, free.length);
      storeys.push({ level, sign: String(level), kind: 'hr', name: 'Phòng Nhân sự', rooms: [], light: hr.team.some((m) => m.doing) ? 'busy' : 'off', plan });
      for (const m of hr.team) people.push({ key: `hr-${m.id}`, level, ...plan.team.get(m.id), seated: true, name: m.name, seed: seedOf(`hr-${m.id}`), paint: seedOf(`hr-${m.id}`) % 6, state: m.doing ? 'busy' : 'idle', line: m.doing || m.title });
      free.forEach((p, i) => people.push({ key: `staff-${p.id}`, level, seat: plan.waiting[i], visitor: null, seated: false, name: p.name, seed: seedOf(p.id), paint: seedOf(p.id) % 6, state: 'free', line: p.title, staff: p.id }));
      continue;
    }
    const rooms = floor?.rooms ?? [];
    storeys.push({ level, sign: String(level), kind: floor ? 'project' : 'vacant', name: floor?.name ?? 'Còn trống', rooms, light: lightOf(rooms.filter(isOpen)), plan: floor ? projectPlan(rooms) : vacantPlan() });
  }

  const planAt = new Map(storeys.map((s) => [s.level, s.plan]));
  for (const room of open) {
    const level = called.includes(room) ? top + 1 : Math.floor(room.number / 100);
    const post = planAt.get(level)?.posts.find((p) => p.id === room.id);
    if (!post) continue;
    const person = staff?.find((p) => p.id === room.staff);
    const seed = room.staff ? seedOf(room.staff) : Math.floor(room.number / 100) + (room.number % 100);
    people.push({ key: room.id, level, seat: post.seat, visitor: post.visitor, seated: room.state !== 'waiting', name: person?.name ?? 'Claude', seed, paint: room.staff ? seed % 6 : room.number % 6, state: room.state, room, staff: room.staff, called: room.called });
  }
  return { storeys, people };
}

// ── Walking ─────────────────────────────────────────────────────────────────

const CELL = 0.4;
const GIRTH = 0.27;

/** Is there room for somebody to stand here? */
export function fits({ w, solids }, x, z, girth = GIRTH) {
  if (x < girth || x > w - girth || Math.abs(z) > DEEP - girth) return false;
  return solids.every((s) => Math.hypot(Math.max(s.x0 - x, 0, x - s.x1), Math.max(s.z0 - z, 0, z - s.z1)) >= girth);
}

const grids = new WeakMap();
function gridOf(plan) {
  if (!grids.has(plan)) {
    const across = Math.ceil(plan.w / CELL);
    const down = Math.ceil((DEEP * 2) / CELL);
    const open = new Uint8Array(across * down);
    for (let i = 0; i < open.length; i += 1) open[i] = fits(plan, ((i % across) + 0.5) * CELL, (Math.floor(i / across) + 0.5) * CELL - DEEP) ? 1 : 0;
    grids.set(plan, { across, down, open });
  }
  return grids.get(plan);
}

/** The free spot closest to a place, which may be behind a desk. */
export function nearest(plan, { x, z }) {
  const { across, open } = gridOf(plan);
  let best = -1;
  let least = Infinity;
  for (let i = 0; i < open.length; i += 1) {
    if (!open[i]) continue;
    const far = Math.hypot(((i % across) + 0.5) * CELL - x, (Math.floor(i / across) + 0.5) * CELL - DEEP - z);
    if (far < least) { least = far; best = i; }
  }
  return best;
}
const placeOf = (plan, i) => { const { across } = gridOf(plan); return { x: ((i % across) + 0.5) * CELL, z: (Math.floor(i / across) + 0.5) * CELL - DEEP }; };
export const freeSpot = (plan, at) => (fits(plan, at.x, at.z) ? { x: at.x, z: at.z } : placeOf(plan, nearest(plan, at)));

function clear(plan, a, b) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.15);
  for (let i = 0; i <= steps; i += 1) if (!fits(plan, a.x + ((b.x - a.x) * i) / (steps || 1), a.z + ((b.z - a.z) * i) / (steps || 1), GIRTH - 0.02)) return false;
  return true;
}

/** @returns the points to walk along, ending exactly at `to`; null when there is no way */
export function route(plan, from, to) {
  const { across, down, open } = gridOf(plan);
  const [start, goal] = [nearest(plan, from), nearest(plan, to)];
  const cost = new Float32Array(open.length).fill(Infinity);
  const came = new Int32Array(open.length).fill(-1);
  const guess = (i) => Math.hypot((i % across) - (goal % across), Math.floor(i / across) - Math.floor(goal / across));
  const heap = [[guess(start), start]];
  cost[start] = 0;
  const push = (entry) => {
    let i = heap.push(entry) - 1;
    while (i > 0 && heap[(i - 1) >> 1][0] > heap[i][0]) { [heap[(i - 1) >> 1], heap[i]] = [heap[i], heap[(i - 1) >> 1]]; i = (i - 1) >> 1; }
  };
  const pop = () => {
    const first = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        let least = i;
        for (const child of [2 * i + 1, 2 * i + 2]) if (child < heap.length && heap[child][0] < heap[least][0]) least = child;
        if (least === i) break;
        [heap[least], heap[i]] = [heap[i], heap[least]];
        i = least;
      }
    }
    return first;
  };
  while (heap.length) {
    const [, here] = pop();
    if (here === goal) break;
    const [hx, hz] = [here % across, Math.floor(here / across)];
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const [nx, nz] = [hx + dx, hz + dz];
        if ((!dx && !dz) || nx < 0 || nz < 0 || nx >= across || nz >= down) continue;
        const next = nz * across + nx;
        if (!open[next] || (dx && dz && !(open[hz * across + nx] && open[nz * across + hx]))) continue; // never cut a corner
        const price = cost[here] + (dx && dz ? Math.SQRT2 : 1);
        if (price >= cost[next]) continue;
        cost[next] = price;
        came[next] = here;
        push([price + guess(next), next]);
      }
    }
  }
  if (cost[goal] === Infinity) return null;
  const cells = [];
  for (let i = goal; i !== -1; i = came[i]) cells.unshift(placeOf(plan, i));
  // Straight lines wherever nothing stands in the way.
  const points = [];
  let at = 0;
  while (at < cells.length - 1) {
    let next = cells.length - 1;
    while (next > at + 1 && !clear(plan, cells[at], cells[next])) next -= 1;
    points.push(cells[next]);
    at = next;
  }
  const last = points.at(-1) ?? cells[0];
  if (fits(plan, to.x, to.z) && points.length && clear(plan, points.at(-2) ?? cells[0], to)) points.pop();
  if (Math.hypot(last.x - to.x, last.z - to.z) > 0.01 || !points.length) points.push({ x: to.x, z: to.z });
  return points;
}
