import assert from 'node:assert/strict';
import { appendFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { Building, projectKey, projectName } from './lib/building.mjs';
import { Conversation, TranscriptTail, cleanRequest, describeTool } from './lib/transcript.mjs';

const user = (content, extra = {}) => ({ type: 'user', timestamp: '2026-12-25T00:00:00Z', message: { role: 'user', content }, ...extra });
const claude = (...content) => ({ type: 'assistant', timestamp: '2026-12-25T00:00:05Z', message: { model: 'claude-opus-5-6', content } });
const call = (id, name, input) => ({ type: 'tool_use', id, name, input });
const result = (id, is_error = false) => user([{ type: 'tool_result', tool_use_id: id, is_error, content: 'x' }]);

test('dự án này luôn ở tầng 4, dự án khác không chiếm tầng 4', () => {
  const b = new Building({}, 'D:\\code\\f4corp', 4);
  assert.equal(b.floorOf('d:\\code\\F4CORP\\'), 4);
  assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map((n) => b.floorOf(`D:\\code\\${n}`)), [3, 2, 1, 5, 6]);
  assert.equal(b.floorOf('D:\\code\\a'), 3);
});

test('worktree thuộc về dự án chính', () => {
  assert.equal(projectKey('D:\\code\\f4corp\\.claude\\worktrees\\abc'), projectKey('d:/code/f4corp'));
  assert.equal(projectName('D:\\code\\f4corp\\.claude\\worktrees\\abc'), 'f4corp');
});

test('mỗi phiên một phòng, giữ nguyên số phòng, phòng trống được dùng lại', () => {
  const b = new Building({}, 'D:\\f4corp', 4);
  const s = (id, floor = 4) => ({ id, floor });
  assert.deepEqual(b.assignRooms([s('x'), s('y'), s('z', 3)]), { x: 401, y: 402, z: 301 });
  assert.deepEqual(b.assignRooms([s('y')]), { y: 402 });
  assert.deepEqual(b.assignRooms([s('n'), s('y')]), { y: 402, n: 401 });
  const again = new Building(JSON.parse(JSON.stringify(b)), 'D:\\f4corp', 4);
  assert.equal(again.assignRooms([s('y'), s('n')]).y, 402);
});

test('chỉ giữ lời người dùng gõ', () => {
  assert.equal(cleanRequest('<system-reminder>\nabc\n</system-reminder>\nsửa menu'), 'sửa menu');
  assert.equal(cleanRequest('<ide_opened_file>a.js</ide_opened_file>chào'), 'chào');
  assert.equal(cleanRequest('<command-message>x</command-message><command-name>/ship</command-name><command-args>nhanh</command-args>'), '/ship nhanh');
});

test('hoạt động hiện tại đi theo công cụ đang chạy', () => {
  const c = new Conversation();
  c.push(user('sửa lỗi', { origin: { kind: 'human' } }));
  assert.equal(c.activity, 'Đọc yêu cầu của bạn');
  c.push(claude({ type: 'text', text: 'Mình **xem** `App.jsx`' }, call('1', 'Read', { file_path: 'D:\\a\\App.jsx' })));
  assert.equal(c.activity, 'Đọc App.jsx');
  assert.equal(c.reply, 'Mình xem App.jsx');
  c.push(result('1', true));
  assert.equal(c.activity, 'Suy nghĩ bước tiếp theo');
  assert.equal(c.items.at(-1).failed, true);
  assert.equal(c.request, 'sửa lỗi');
});

test('câu hỏi đang chờ báo cần người dùng, trả lời xong thì thôi', () => {
  const c = new Conversation();
  c.push(claude(call('q', 'AskUserQuestion', { questions: [{ question: 'Màu nào?' }] })));
  assert.equal(c.asking, true);
  assert.equal(c.activity, 'Hỏi bạn: Màu nào?');
  c.push(result('q'));
  assert.equal(c.asking, false);
});

test('thông báo hệ thống và trợ lý phụ không bị coi là lời người dùng', () => {
  const c = new Conversation();
  c.push(user('thật'));
  c.push(user('ngầm', { isMeta: true }));
  c.push(user('xong việc nền', { origin: { kind: 'task-notification' } }));
  c.push(user('trợ lý phụ', { isSidechain: true }));
  assert.equal(c.request, 'thật');
  assert.equal(c.items.length, 1);
});

test('việc ghi sổ nội bộ không hiện ra', () => {
  assert.equal(describeTool('mcp__ccd_turn__update_plan', {}), null);
  assert.equal(describeTool('mcp__x__list_files', {}), 'Dùng công cụ list files');
});

test('đọc tiếp phần mới, kể cả khi một dòng được ghi làm hai lần', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'office-'));
  try {
    const file = path.join(dir, 's.jsonl');
    await writeFile(file, `${JSON.stringify(user('một'))}\n`);
    const tail = new TranscriptTail(file);
    assert.equal(await tail.poll(), true);
    assert.equal(await tail.poll(), false);
    const bytes = Buffer.from(`${JSON.stringify(user('hai: tiếng Việt'))}\n`);
    const middle = bytes.indexOf(Buffer.from('ế')) + 1;
    await appendFile(file, bytes.subarray(0, middle));
    await tail.poll();
    assert.equal(tail.conversation.request, 'một');
    await appendFile(file, bytes.subarray(middle));
    await tail.poll();
    assert.equal(tail.conversation.request, 'hai: tiếng Việt');
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('tệp lớn: chỉ đọc phần cuối nhưng vẫn tìm được yêu cầu nằm xa hơn', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'office-'));
  try {
    const file = path.join(dir, 's.jsonl');
    const filler = `${JSON.stringify({ type: 'attachment', pad: 'x'.repeat(1024 * 1024) })}\n`;
    await writeFile(file, `${JSON.stringify(user('yêu cầu cũ'))}\n${filler.repeat(4)}`);
    const tail = new TranscriptTail(file);
    await tail.poll();
    assert.equal(tail.conversation.request, 'yêu cầu cũ');
  } finally {
    await rm(dir, { recursive: true });
  }
});
