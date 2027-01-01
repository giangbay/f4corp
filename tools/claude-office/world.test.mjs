import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { DEEP, fits, freeSpot, route, survey, takeSeats, tidy, TIDY_AFTER } from './public/plan.js';

const seedOf = (id) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 36;
const room = (id, number, state = 'busy', more = {}) => ({ id, number, state, name: id, staff: '', ...more });
const team = [{ id: 'lead', name: 'Hà', title: 'Trưởng phòng nhân sự', doing: '' }, { id: 'recruiter', name: 'Thảo', title: 'Tuyển dụng', doing: '' }];
const staff = ['mai', 'binh', 'khoa', 'vy', 'nam', 'an', 'duc'].map((id) => ({ id, name: id, title: 'thợ' }));
const news = (rooms, more = {}) => ({
  home: 4, floors: [{ floor: 4, name: 'f4corp', rooms }], staff,
  hr: { floor: 1, team }, director: { id: 'director', name: 'Minh', title: 'Giám đốc', doing: '', next: '' }, ...more,
});

/** Every step of a walk stays clear of the furniture, apart from the last one onto a chair. */
function walks(plan, from, to, what) {
  const points = route(plan, from, to);
  assert.ok(points?.length, `không có đường tới ${what}`);
  assert.deepEqual([points.at(-1).x, points.at(-1).z], [to.x, to.z]);
  let at = freeSpot(plan, from);
  for (const next of points.slice(0, -1)) {
    for (let i = 0; i <= 20; i += 1) assert.ok(fits(plan, at.x + ((next.x - at.x) * i) / 20, at.z + ((next.z - at.z) * i) / 20, 0.2), `đi xuyên đồ đạc khi tới ${what}`);
    at = next;
  }
}

test('từ thang máy đi được tới mọi chỗ, dù tầng có ít hay nhiều phòng', () => {
  for (const count of [0, 1, 2, 5, 9, 14]) {
    const rooms = Array.from({ length: count }, (_, i) => room(`r${i}`, 401 + i, i % 4 === 3 ? 'closed' : 'busy', { called: i % 5 === 4 }));
    const { storeys, people } = survey(news(rooms), new Map(), seedOf);
    for (const { plan, name } of storeys) {
      assert.ok(fits(plan, plan.landing.x, plan.landing.z), `cửa thang máy ở ${name} bị chặn`);
      for (const post of plan.posts) { walks(plan, plan.lift, post.visitor, `phòng ${post.id}`); assert.ok(fits(plan, post.visitor.x, post.visitor.z)); }
      if (plan.kiosk) walks(plan, plan.lift, plan.kiosk, 'bảng mở phiên mới');
      if (plan.boss) walks(plan, plan.lift, plan.boss.visitor, 'bàn Giám đốc');
      for (const { visitor } of plan.team?.values() ?? []) walks(plan, plan.lift, visitor, 'phòng Nhân sự');
    }
    for (const person of people) { const { plan } = storeys.find((s) => s.level === person.level); walks(plan, plan.lift, person.seat, person.name); }
  }
});

test('phòng Giám đốc ở trên cùng, ai được gọi thì ngồi ở đó', () => {
  const { storeys, people } = survey(news([room('a', 401), room('b', 402, 'idle', { called: true }), room('c', 403, 'closed', { called: true })]), new Map(), seedOf);
  assert.deepEqual(storeys.map((s) => [s.level, s.kind]), [[5, 'boss'], [4, 'project'], [3, 'vacant'], [2, 'vacant'], [1, 'hr']]);
  const at = (key) => people.find((p) => p.key === key)?.level;
  assert.deepEqual([at('director'), at('a'), at('b'), at('c'), at('hr-lead')], [5, 4, 5, undefined, 1]);
  assert.ok(storeys[1].plan.posts.some((p) => p.id === 'b'), 'phòng cũ vẫn để dành cho người được gọi đi');
});

test('nhân viên chưa có việc đợi ở tầng 1, có việc thì không còn ở đó', () => {
  const waiting = (rooms) => survey(news(rooms), new Map(), seedOf).people.filter((p) => p.state === 'free').map((p) => p.staff);
  assert.equal(waiting([]).length, staff.length);
  assert.ok(!waiting([room('a', 401, 'busy', { staff: 'mai' })]).includes('mai'));
  assert.ok(waiting([room('a', 401, 'closed', { staff: 'mai' })]).includes('mai'));
});

test('người chờ bạn thì đứng dậy, chỗ ngồi không đổi khi có người mới', () => {
  const one = (state) => survey(news([room('a', 401, state)]), new Map(), seedOf).people.find((p) => p.key === 'a');
  assert.deepEqual([one('busy').seated, one('waiting').seated], [true, false]);
  const few = survey(news([room('a', 401)]), new Map(), seedOf).people.find((p) => p.key === 'a');
  const many = survey(news(Array.from({ length: 12 }, (_, i) => room(i ? `r${i}` : 'a', 401 + i))), new Map(), seedOf).people.find((p) => p.key === 'a');
  assert.deepEqual(few.seat, many.seat);
  const seats = takeSeats(new Map(), ['a', 'b', 'c']);
  assert.deepEqual([...takeSeats(seats, ['b', 'c', 'd'])], [['b', 1], ['c', 2], ['d', 0]]);
});

test('không ai đứng ngoài tòa nhà, không đi xuyên tường', () => {
  const { storeys } = survey(news([room('a', 401)]), new Map(), seedOf);
  const { plan } = storeys.find((s) => s.kind === 'project');
  assert.ok(!fits(plan, -1, 0) && !fits(plan, 5, DEEP + 1) && !fits(plan, plan.w + 1, 0));
  const [glass] = plan.items.filter((item) => item.type === 'glass' && item.z === -4);
  assert.ok(!fits(plan, glass.x, glass.z));
});

test('mọi tệp của trang đều được máy chủ đưa ra', async () => {
  const server = await readFile(new URL('./server.mjs', import.meta.url), 'utf8');
  const folder = new URL('./public/', import.meta.url);
  for (const name of (await readdir(folder)).filter((n) => /\.(js|css|html)$/.test(n))) {
    assert.ok(server.includes(`['${name}'`), `server.mjs chưa đưa ra ${name}`);
    for (const [, asked] of (await readFile(new URL(name, folder), 'utf8')).matchAll(/(?:from |import\()'(\/[\w.-]+)'/g)) assert.ok(server.includes(`'${asked}'`), `${name} cần ${asked}`);
  }
});

test('phòng đóng quá 5 phút thì khuất đi, trừ phòng bạn đang ở', () => {
  const now = 10 * TIDY_AFTER;
  const floors = [{ floor: 4, name: 'f4corp', rooms: [
    room('dang-ranh', 401, 'idle', { since: 0 }),
    room('cho-ban', 402, 'waiting', { since: 0 }),
    room('vua-dong', 403, 'closed', { since: now - TIDY_AFTER + 1 }),
    room('dong-lau', 404, 'closed', { since: now - TIDY_AFTER }),
  ] }, { floor: 3, name: 'khac', rooms: [room('cu', 301, 'closed', { since: 0 })] }];
  const seen = (visiting) => tidy(floors, now, visiting).map((f) => f.rooms.map((r) => r.id));
  assert.deepEqual(seen(null), [['dang-ranh', 'cho-ban', 'vua-dong'], []]);
  assert.deepEqual(seen('cu'), [['dang-ranh', 'cho-ban', 'vua-dong'], ['cu']]);
  assert.equal(floors[0].rooms.length, 4, 'danh sách gốc vẫn đủ phòng');
});
