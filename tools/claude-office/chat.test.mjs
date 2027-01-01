import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { HostedClaude, detailOf, findClaude } from './lib/claude.mjs';
import { officeKey, refuse } from './lib/key.mjs';

/** A stand-in for the real process: records what it was told, says what we tell it to. */
function fake(options) {
  const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), pid: 7 });
  const seen = { heard: [] };
  child.stdin.on('data', (data) => seen.heard.push(...String(data).trim().split('\n').map((line) => JSON.parse(line))));
  const claude = new HostedClaude(['claude'], { id: 'moi', cwd: '.', mode: 'manual', ...options }, (command, args, spawned) => Object.assign(seen, { command, args, spawned }) && child);
  const says = async (...messages) => { child.stdout.write(messages.map((m) => `${JSON.stringify(m)}\n`).join('')); await new Promise(setImmediate); };
  return { claude, child, seen, says };
}
const wants = (tool_name, input, request_id = 'r1') => ({ type: 'control_request', request_id, request: { subtype: 'can_use_tool', tool_name, input } });

test('phiên mới, nói tiếp phiên cũ, nối bản sao: mỗi kiểu mở một cách', () => {
  assert.deepEqual(fake().seen.args.slice(-2), ['--session-id', 'moi']);
  assert.deepEqual(fake({ continues: 'cu' }).seen.args.slice(-2), ['--resume', 'cu']);
  assert.deepEqual(fake({ copies: 'cu' }).seen.args.slice(-5), ['--resume', 'cu', '--fork-session', '--session-id', 'moi']);
  assert.equal(fake({ name: '--dangerously-skip-permissions' }).seen.args.at(-1), '--name=--dangerously-skip-permissions');
  for (const { seen } of [fake(), fake({ copies: 'cu' })]) assert.ok(!seen.args.some((a) => /^--(allow-)?dangerously/.test(a)));
});

test('lời nhắn gửi nguyên văn, chữ trả lời hiện dần', async () => {
  const { claude, seen, says } = fake();
  claude.say('Chào "bạn"\ndòng hai');
  await says({ type: 'system', subtype: 'init' });
  await claude.ready;
  assert.deepEqual(seen.heard, [{ type: 'user', message: { role: 'user', content: 'Chào "bạn"\ndòng hai' } }]);
  assert.equal(claude.busy, true);
  const word = (text) => ({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } });
  await says({ type: 'stream_event', event: { type: 'message_start' } }, word('Xin '), word('chào'));
  assert.equal(claude.draft, 'Xin chào');
  await says({ type: 'result', subtype: 'success', is_error: false, result: 'Xin chào' });
  assert.deepEqual([claude.busy, claude.draft, claude.error], [false, '', '']);
});

test('xin phép: chưa trả lời thì không có gì được chạy, cho phép thì chạy đúng thứ đã hiện', async () => {
  const { claude, seen, says } = fake();
  const input = { command: 'npm test', description: 'Chạy thử' };
  await says(wants('Bash', input), wants('Bash', { command: 'rm -rf x' }, 'r2'));
  assert.deepEqual(claude.asks.map((a) => [a.request, a.title, a.detail]), [['r1', 'Chạy lệnh: Chạy thử', 'npm test'], ['r2', 'Chạy lệnh: rm -rf x', 'rm -rf x']]);
  assert.deepEqual(seen.heard, []);
  assert.equal(claude.answer('r1', { allow: true }), true);
  assert.equal(claude.answer('r2', { allow: false }), true);
  assert.equal(claude.answer('r1', { allow: true }), false);
  await new Promise(setImmediate);
  assert.deepEqual(seen.heard[0].response, { subtype: 'success', request_id: 'r1', response: { behavior: 'allow', updatedInput: input } });
  assert.equal(seen.heard[1].response.response.behavior, 'deny');
  assert.deepEqual(claude.asks, []);
});

test('câu hỏi có lựa chọn: gửi lại câu trả lời theo từng câu hỏi', async () => {
  const { claude, seen, says } = fake();
  const questions = [{ question: 'Màu nào?', options: [{ label: 'Xanh' }, { label: 'Vàng' }] }];
  await says(wants('AskUserQuestion', { questions }));
  assert.deepEqual(claude.asks[0].questions, questions);
  claude.answer('r1', { allow: true, answers: { 'Màu nào?': 'Xanh' } });
  await new Promise(setImmediate);
  assert.deepEqual(seen.heard[0].response.response.updatedInput, { questions, answers: { 'Màu nào?': 'Xanh' } });
});

test('Claude rút lại câu hỏi, hoặc hỏi thứ không hỗ trợ', async () => {
  const { claude, seen, says } = fake();
  await says(wants('Bash', { command: 'x' }), { type: 'control_cancel_request', request_id: 'r1' });
  assert.deepEqual(claude.asks, []);
  await says({ type: 'control_request', request_id: 'h', request: { subtype: 'hook_callback' } });
  assert.equal(seen.heard[0].response.subtype, 'error');
});

test('đổi chế độ và dừng; tự dừng thì không báo lỗi, hỏng thật thì báo', async () => {
  const { claude, seen, says } = fake();
  claude.setMode('manual');
  claude.setMode('acceptEdits');
  claude.say('đếm đi');
  claude.stop();
  await says({ type: 'result', subtype: 'error_during_execution', is_error: true });
  assert.equal(claude.error, '');
  assert.ok(claude.stopped);
  assert.deepEqual(seen.heard.filter((m) => m.type === 'control_request').map((m) => m.request), [{ subtype: 'set_permission_mode', mode: 'acceptEdits' }, { subtype: 'interrupt' }]);
  claude.say('nữa');
  assert.ok(!claude.stopped);
  await says({ type: 'result', subtype: 'success', is_error: true, result: 'Hết lượt dùng' });
  assert.equal(claude.error, 'Hết lượt dùng');
  claude.say('lần cuối');
  assert.equal(claude.result, '');
  await says({ type: 'result', subtype: 'success', result: 'Xong, ở tệp a.js' });
  assert.equal(claude.result, 'Xong, ở tệp a.js');
});

test('Claude thoát sớm thì nói lý do, không treo', async () => {
  const { claude, child } = fake();
  child.stderr.write('No conversation found');
  await new Promise(setImmediate);
  child.emit('exit', 1);
  await assert.rejects(claude.ready, /No conversation found/);
  assert.equal(claude.error, 'No conversation found');
});

test('nội dung xin phép hiện đủ, dài quá thì nói rõ là còn', () => {
  assert.equal(detailOf('Edit', { file_path: 'a.js', old_string: '1', new_string: '2' }), 'a.js\n\nBỏ:\n1\n\nThay bằng:\n2');
  assert.match(detailOf('Bash', { command: 'x'.repeat(7000) }), /\(còn 1000 ký tự chưa hiện\)$/);
  assert.equal(detailOf('mcp__a__b', { to: 'ai', n: 2 }), 'to: ai\nn: 2');
});

test('chọn bản Claude mới nhất đi kèm VS Code', async () => {
  const home = await mkdtemp(path.join(tmpdir(), 'office-'));
  const exe = process.platform === 'win32' ? 'claude.exe' : 'claude';
  try {
    assert.equal(await findClaude(home), null);
    for (const v of ['2.1.99', '2.1.358', '2.1.36']) {
      const dir = path.join(home, '.vscode', 'extensions', `anthropic.claude-code-${v}-win32-x64`, 'resources', 'native-binary');
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, exe), '');
    }
    assert.match((await findClaude(home))[0], /2\.1\.358/);
  } finally { await rm(home, { recursive: true }); }
});

test('chỉ nhận lệnh từ đúng trang, đúng khóa', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'office-'));
  try {
    const key = await officeKey(path.join(dir, 'a', 'key'));
    assert.equal(await officeKey(path.join(dir, 'a', 'key')), key);
    const good = { host: '127.0.0.1:4404', origin: 'http://127.0.0.1:4404', 'content-type': 'application/json', 'x-office-key': key };
    assert.equal(refuse(good, key), '');
    for (const bad of [{ host: 'ke-xau.com' }, { origin: 'https://ke-xau.com' }, { origin: undefined }, { origin: 'http://127.0.0.1:5173' }, { 'content-type': 'text/plain' }, { 'x-office-key': undefined }, { 'x-office-key': 'a'.repeat(48) }]) {
      assert.notEqual(refuse({ ...good, ...bad }, key), '', JSON.stringify(bad));
    }
  } finally { await rm(dir, { recursive: true }); }
});

test('duyệt kế hoạch xong Claude tự đổi cách làm, văn phòng phải biết theo', async () => {
  const { claude, seen, says } = fake({ mode: 'plan' });
  let changes = 0;
  claude.on('change', () => { changes += 1; });
  await says({ type: 'system', subtype: 'init', permissionMode: 'plan' });
  assert.deepEqual([claude.mode, changes], ['plan', 0]);
  await says({ type: 'system', subtype: 'status', status: null, permissionMode: 'default' });
  assert.deepEqual([claude.mode, changes], ['manual', 1]);
  await says({ type: 'system', subtype: 'status', status: 'compacting' }, { type: 'system', subtype: 'status', permissionMode: 'lạ' });
  assert.deepEqual([claude.mode, changes, seen.heard], ['manual', 1, []]);
});
