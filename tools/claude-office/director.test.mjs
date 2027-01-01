import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { Minutes, callOff, planFor, unfinished, wordsFor } from './lib/director.mjs';
import { askHr } from './lib/hr.mjs';

const staff = [
  { id: 'giao-dien', name: 'Mai', title: 'giao diện web', description: 'Lo giao diện. Chỉ dùng khi người dùng gọi đích danh.' },
  { id: 'may-chu', name: 'Bình', title: 'máy chủ', description: 'Lo API.' },
];
const rooms = [{ id: 'a', number: 401, name: 'Trang quán', project: 'f4corp', state: 'idle', staff: 'giao-dien', request: 'sửa nút', reply: 'xong nút', activity: '', route: 'here' }];
const news = (more) => ({ text: 'làm menu và API', said: [], rooms, projects: [{ floor: 4, name: 'f4corp' }], staff, ...more });
const png = { type: 'image/png', data: 'iVBORw0KGgo=' };

test('giám đốc chia việc: phòng cũ, phòng mới, bỏ nơi không có thật, hai việc một phòng cùng lúc gộp làm một, bước đánh số liền nhau', async () => {
  let asked;
  const plan = await planFor(news({ said: [{ who: 'you', text: 'chào' }, { who: 'director', text: 'Đã giao', jobs: [{ name: 'Mai', task: 'sửa nút' }] }] }), async (q) => {
    asked = q;
    return { reply: 'Mai làm menu, Bình làm API.', jobs: [
      { place: 'phong-401', who: 'giao-dien', buoc: 2, task: 'làm menu' },
      { place: 'phong-999', who: 'giao-dien', task: 'phòng ma' },
      { place: 'moi-4', who: 'nguoi-la', task: 'làm API' },
      { place: 'phong-401', who: 'giao-dien', buoc: 2, task: 'đổi màu' },
      { place: 'phong-401', who: 'giao-dien', buoc: 4, task: 'xem lại' },
      { place: 'moi-4', who: 'may-chu', task: ' ' },
    ] };
  });
  assert.deepEqual(plan.jobs, [
    { room: 'a', who: 'giao-dien', name: 'Mai', step: 2, task: 'làm menu\n\nđổi màu' },
    { floor: 4, who: '', name: 'Claude', step: 1, task: 'làm API' },
    { room: 'a', who: 'giao-dien', name: 'Mai', step: 3, task: 'xem lại' },
  ]);
  assert.match(asked.prompt, /<tin>\nlàm menu và API\n<\/tin>/);
  assert.match(asked.prompt, /xong nút/);
  assert.match(asked.prompt, /đã giao: Mai: sửa nút/);
  assert.doesNotMatch(asked.prompt, /đích danh/);
  assert.deepEqual(asked.schema.properties.jobs.items.properties.place.enum, ['phong-401', 'moi-4']);
});

test('hỏi tình hình thì chỉ trả lời; không nói gì cả thì coi là hỏng', async () => {
  assert.deepEqual(await planFor(news(), async () => ({ reply: 'Mai đã xong nút.', jobs: [] })), { reply: 'Mai đã xong nút.', jobs: [] });
  await assert.rejects(planFor(news(), async () => ({ reply: ' ' })), /không trả lời/);
});

test('làm một mình thì nhận đúng lời giao; làm cùng lúc thì biết người khác lo gì', () => {
  const jobs = [{ name: 'Mai', step: 1, task: 'làm menu' }, { name: 'Bình', step: 1, task: 'làm API' }];
  assert.equal(wordsFor(jobs[0], [jobs[0]]), 'làm menu');
  assert.ok(wordsFor(jobs[0], jobs).startsWith('làm menu\n'));
  assert.match(wordsFor(jobs[0], jobs), /- Bình: làm API/);
});

test('sổ giám đốc: nhớ ai được gọi vào phòng nào, ảnh không ghi xuống đĩa, tin hỏng thì xóa', () => {
  const minutes = new Minutes();
  const mine = minutes.note({ who: 'you', text: 'xem ảnh' }, [png]);
  const answer = minutes.note({ who: 'director', text: 'Đã giao', jobs: [{ name: 'Mai', task: 't' }, { name: 'Bình', task: 'u', room: 'b' }] });
  assert.deepEqual([...minutes.called], ['b']);
  assert.deepEqual(minutes.before(answer), [mine]);
  assert.equal(minutes.picture(mine.where, 0).type, 'image/png');
  assert.equal(minutes.picture(mine.where, 1), null);
  assert.equal(minutes.picture(1, 0), null);
  const saved = JSON.parse(JSON.stringify(minutes));
  assert.ok(!('pictures' in saved.items[0]) && !JSON.stringify(saved).includes(png.data));
  assert.deepEqual([...new Minutes(saved).called], ['b']);
  minutes.strike(mine);
  assert.equal(minutes.items.length, 1);
  assert.deepEqual(new Minutes({ items: 'hỏng' }).items, []);
});

test('giám đốc xem được ảnh: ảnh đi kèm đề bài, câu trả lời lấy từ dòng kết quả', async () => {
  let seen;
  const answer = await askHr(['claude'], { by: 'Giám đốc', system: 's', prompt: 'p', schema: {}, model: 'sonnet', pictures: [png] }, (_, args) => {
    const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), pid: 6, kill() {} });
    seen = { args, asked: '' };
    child.stdin.on('data', (d) => { seen.asked += d; });
    child.stdin.on('end', () => { child.stdout.end('{"type":"system"}\n{"type":"result","structured_output":{"reply":"ok"}}\n'); setImmediate(() => child.emit('close', 0)); });
    return child;
  });
  assert.deepEqual(answer, { reply: 'ok' });
  assert.equal(seen.args[seen.args.indexOf('--input-format') + 1], 'stream-json');
  assert.deepEqual(JSON.parse(seen.asked).message.content.map((b) => b.type), ['image', 'text']);
});

test('làm nối tiếp: người trước biết ai chờ mình, người sau nhận lời báo lại', () => {
  const jobs = [{ name: 'Bình', step: 1, task: 'làm API' }, { name: 'Mai', step: 2, task: 'làm form' }];
  const first = wordsFor(jobs[0], jobs);
  assert.ok(first.startsWith('làm API\n'));
  assert.match(first, /mới tới lượt[^]*- Mai: làm form[^]*CHƯA XONG/);
  assert.doesNotMatch(first, /Cùng lúc này/);
  const second = wordsFor(jobs[1], jobs, [{ name: 'Bình', reply: 'POST /api/don, tệp server.js' }]);
  assert.ok(second.startsWith('làm form\n'));
  assert.match(second, /- Bình: POST \/api\/don, tệp server\.js/);
  assert.doesNotMatch(second, /CHƯA XONG|Cùng lúc này/);
  assert.ok(wordsFor(jobs[1], jobs, [{ name: 'Bình', reply: 'x'.repeat(9000) }]).length < 2500);
});

test('chỉ coi là chưa làm xong khi người làm báo đúng dấu hiệu ở đầu dòng', () => {
  assert.ok(unfinished('Đã xem.\n\nCHƯA XONG: thiếu khóa API'));
  assert.ok(unfinished('**CHƯA XONG:** thiếu khóa'));
  assert.ok(!unfinished('Đã xong. Phần trang trí chưa xong thì để sau.'));
  assert.ok(!unfinished('Không còn gì CHƯA XONG.'));
  assert.ok(!unfinished(''));
});

test('không gọi người sau khi phần trước hỏng; văn phòng đóng giữa chừng cũng vậy', () => {
  const jobs = [{ name: 'Bình', step: 1, task: 'a', room: 'b' }, { name: 'Mai', step: 2, task: 'c', waiting: true }];
  const saved = JSON.parse(JSON.stringify({ items: [{ who: 'director', text: 'ok', jobs }] }));
  assert.deepEqual(callOff(jobs, 'phần của Bình đã bị dừng'), ['Mai']);
  assert.ok(!('waiting' in jobs[1]) && !jobs[0].error);
  assert.match(jobs[1].error, /phần của Bình đã bị dừng/);
  assert.deepEqual(callOff(jobs, 'lần nữa'), []);
  const [, late] = new Minutes(saved).items[0].jobs;
  assert.match(late.error, /đã đóng trước khi tới lượt/);
  assert.ok(!late.waiting);
});

test('giám đốc biết việc nào còn đợi lượt, việc nào chưa gọi được', async () => {
  let asked;
  const said = [{ who: 'director', text: 'Đã giao', jobs: [{ name: 'Mai', task: 'làm form', waiting: true }, { name: 'Vy', task: 'chạy thử', error: 'Chưa gọi vì Bình bị dừng.' }] }];
  await planFor(news({ said }), async (q) => { asked = q; return { reply: 'Mai đang đợi.', jobs: [] }; });
  assert.match(asked.prompt, /Mai: làm form \[đang đợi lượt\]; Vy: chạy thử \[chưa gọi được: Chưa gọi vì Bình bị dừng\.\]/);
});
