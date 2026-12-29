import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { Building } from './lib/building.mjs';
import { HostedClaude } from './lib/claude.mjs';
import { askHr, assignAll, draftFor, pickFor } from './lib/hr.mjs';
import { Roster } from './lib/roster.mjs';
import { ASK_FIRST, hire, introduce, parseProfile, readStaff, tidyCandidate, writeProfile } from './lib/staff.mjs';

const mai = { id: 'giao-dien', name: 'Mai', title: 'giao diện web', description: 'Lo trang: "quán"', model: '', brief: 'Bạn lo giao diện.' };
const son = { ...mai, id: 'van-hanh', name: 'Sơn', title: 'vận hành' };
const inTemp = async (work) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'office-'));
  try { await work(dir); } finally { await rm(dir, { recursive: true }); }
};

test('hồ sơ ghi ra đọc lại y nguyên, kể cả dấu ngoặc và dấu hai chấm', () => {
  assert.deepEqual(parseProfile(writeProfile(mai)), mai);
});

test('hồ sơ người khác viết: mô tả nhiều dòng, thiếu tên hiển thị, tệp hỏng', () => {
  const other = parseProfile("---\r\nname: reviewer\r\ndescription: >\r\n  Reviews code\r\n  carefully\r\nmodel: 'opus'\r\ntools: Read, Grep\r\n---\r\nYou review.\r\n");
  assert.deepEqual(other, { id: 'reviewer', name: 'reviewer', title: '', description: 'Reviews code carefully', model: 'opus', brief: 'You review.' });
  for (const bad of ['', 'không có phần đầu', '---\nname: a\n---\n', '---\nname: ../x\n---\nbrief', '---\ndescription: a\n---\nbrief']) assert.equal(parseProfile(bad), null, bad);
});

test('tuyển người: không đè lên ai, không ghi ra ngoài thư mục, thiếu thông tin thì từ chối', () => inTemp(async (dir) => {
  const raw = { name: 'Lan\n', title: 'Dịch thuật Đa ngôn ngữ', description: 'Dịch', brief: 'Bạn dịch.' };
  const first = tidyCandidate(raw, []);
  assert.deepEqual([first.id, first.name], ['dich-thuat-da-ngon-ngu', 'Lan']);
  await hire(path.join(dir, 'agents'), first);
  const staff = await readStaff(path.join(dir, 'agents'));
  assert.equal(staff[0].name, 'Lan');
  assert.equal(tidyCandidate(raw, staff).id, 'dich-thuat-da-ngon-ngu-2');
  await assert.rejects(hire(path.join(dir, 'agents'), { ...first, brief: 'khác' }), { code: 'EEXIST' });
  assert.match(await readFile(path.join(dir, 'agents', `${first.id}.md`), 'utf8'), /Bạn dịch/);
  assert.equal(tidyCandidate({ ...raw, id: '../../x', title: '../../.ssh/key' }, []).id, 'ssh-key');
  assert.equal(tidyCandidate({ ...raw, title: '???' }, []).id, 'nhan-vien');
  assert.throws(() => tidyCandidate({ ...raw, brief: ' ' }, []), /thiếu/);
}));

test('thư mục nhân viên chưa có hoặc lẫn tệp lạ vẫn đọc được', () => inTemp(async (dir) => {
  assert.deepEqual(await readStaff(path.join(dir, 'chua-co')), []);
  await writeFile(path.join(dir, 'ghi-chu.md'), 'abc');
  await writeFile(path.join(dir, 'giao-dien.md'), writeProfile(mai));
  assert.deepEqual((await readStaff(dir)).map((p) => p.id), ['giao-dien']);
}));

test('sổ phân công: nhớ ai phụ trách, ai thật sự ngồi làm, người nghỉ thì trả phòng', () => {
  const roster = new Roster();
  roster.assign('a', 'giao-dien', 'hr');
  assert.deepEqual([roster.who('a'), roster.atDesk('a'), roster.who('b')], ['giao-dien', '', undefined]);
  roster.sitDown('a', 'giao-dien');
  roster.assign('a', 'van-hanh', 'you');
  assert.deepEqual([roster.who('a'), roster.atDesk('a')], ['van-hanh', 'giao-dien']);
  roster.assign('c', '', 'you');
  const again = new Roster(JSON.parse(JSON.stringify(roster)));
  again.dismissMissing([mai]);
  assert.deepEqual([again.who('a'), again.who('c')], [undefined, '']);
  for (let i = 0; i < 500; i += 1) roster.assign(`s${i}`, 'van-hanh', 'hr');
  assert.deepEqual([Object.keys(roster.sessions).length, roster.who('a'), roster.who('s499')], [400, undefined, 'van-hanh']);
});

test('HR chọn người: không ai hợp thì nói không, mã lạ không được dùng', async () => {
  const answers = (who) => async () => ({ who });
  assert.equal(await pickFor({ need: 'x', project: 'p' }, [mai, son], answers('van-hanh')), 'van-hanh');
  assert.equal(await pickFor({ need: 'x', project: 'p' }, [mai, son], answers('khong-ai-hop')), null);
  assert.equal(await pickFor({ need: 'x', project: 'p' }, [mai, son], answers('bia-ra')), null);
});

test('HR chia người cho nhiều phòng: bỏ qua phòng và người không có thật', async () => {
  const rooms = ['a', 'b'].map((id) => ({ id, name: id, project: 'p', requests: ['sửa nút', 'ok'], reply: '' }));
  let asked;
  const chosen = await assignAll(rooms, [mai, { ...son, description: 'Lo git. Chỉ dùng khi người dùng gọi đích danh.' }], async (q) => {
    asked = q;
    return { phong1: { work: 'nút', who: 'giao-dien' }, phong2: { who: 'ma' }, phong9: { who: 'van-hanh' } };
  });
  assert.deepEqual([...chosen], [['a', 'giao-dien']]);
  assert.deepEqual(asked.schema.required, ['phong1', 'phong2']); // no room can be left out
  assert.match(asked.prompt, /sửa nút/);
  assert.doesNotMatch(asked.prompt, /đích danh/);
  assert.equal((await assignAll(rooms, [mai], async () => ({}))).size, 0);
});

test('HR chạy không công cụ, không lưu phiên, đề bài đi qua đường riêng chứ không nằm trong lệnh', async () => {
  let seen;
  const play = (output) => (command, args, options) => {
    const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), pid: 5, kill() {} });
    seen = { args, options, asked: '' };
    child.stdin.on('data', (d) => { seen.asked += d; });
    child.stdin.on('end', () => { child.stdout.end(output); setImmediate(() => child.emit('close', 0)); });
    return child;
  };
  const answer = await draftFor({ need: 'dịch menu --dangerously', project: 'p' }, [mai], (q) => askHr(['claude'], q, play(JSON.stringify({ structured_output: { name: 'Lan' } }))));
  assert.deepEqual(answer, { name: 'Lan' });
  assert.match(seen.asked, /dịch menu --dangerously/);
  assert.ok(!seen.args.some((a) => a.includes('dangerously')));
  assert.equal(seen.args[seen.args.indexOf('--tools') + 1], '');
  assert.ok(seen.args.includes('--no-session-persistence') && seen.args.includes('--safe-mode'));
  await assert.rejects(askHr(['claude'], { system: 's', prompt: 'p', schema: {}, model: 'haiku' }, play('hỏng')), /không trả lời được/);
  await assert.rejects(askHr(['claude'], { system: 's', prompt: 'p', schema: {}, model: 'haiku' }, play(JSON.stringify({ is_error: true, result: 'Hết lượt dùng' }))), /Hết lượt dùng/);
});

test('phiên có người phụ trách chạy bằng hồ sơ của họ, phiên không có ai thì giữ như cũ', () => {
  const argsOf = (person) => {
    let seen;
    const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough() });
    const claude = new HostedClaude(['claude'], { id: 'moi', cwd: '.', mode: 'auto', continues: 'cu', person }, (_, args) => { seen = args; return child; });
    return { args: seen, staff: claude.staff };
  };
  const { args, staff } = argsOf({ ...mai, model: 'opus' });
  assert.equal(staff, 'giao-dien');
  assert.equal(args[args.indexOf('--system-prompt-snapshot') + 1], 'off');
  assert.ok(args.includes(`--append-system-prompt=${introduce({ ...mai })}`) && args.includes('--model=opus'));
  assert.deepEqual(JSON.parse(args[args.indexOf('--settings') + 1]).permissions.ask, ASK_FIRST);
  assert.ok(ASK_FIRST.includes('mcp__claude_ai_Gmail__send_message'));
  assert.deepEqual([argsOf(undefined).staff, argsOf(undefined).args.at(-1)], ['', 'cu']);
});

test('tầng của phòng Nhân sự không cho dự án nào thuê', () => {
  const b = new Building({ floors: { 'd:\\cu': 1 } }, 'D:\\f4corp', 4, [1]);
  assert.deepEqual(['a', 'b', 'c', 'cu'].map((n) => b.floorOf(`D:\\${n}`)), [3, 2, 5, 6]);
});
