import assert from 'node:assert/strict';
import { appendFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { checkPictures, contentOf } from './lib/pictures.mjs';
import { TranscriptTail } from './lib/transcript.mjs';

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString('base64');
const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9]).toString('base64');

test('nhận ảnh theo nội dung thật, từ chối tệp không phải ảnh, quá nhiều hoặc quá nặng', () => {
  assert.deepEqual(checkPictures(), []);
  assert.deepEqual(checkPictures([png, jpg]).map((p) => p.type), ['image/png', 'image/jpeg']);
  assert.throws(() => checkPictures([Buffer.from('<svg onload=x>').toString('base64')]), /không phải ảnh/);
  assert.throws(() => checkPictures([{}]), /không phải ảnh/);
  assert.throws(() => checkPictures('x'), /không đúng dạng/);
  assert.throws(() => checkPictures(Array(11).fill(png)), /tối đa 10/);
  assert.throws(() => checkPictures([Buffer.concat([Buffer.from(jpg, 'base64'), Buffer.alloc(6e6)]).toString('base64')]), /5 MB/);
});

test('tin nhắn chỉ có chữ giữ nguyên; có ảnh thì ảnh đi trước, không gửi chữ trống', () => {
  assert.equal(contentOf('chào', []), 'chào');
  assert.deepEqual(contentOf(' ', checkPictures([png])).map((b) => b.type), ['image']);
  assert.deepEqual(contentOf('xem', checkPictures([png])).map((b) => b.type), ['image', 'text']);
});

test('ảnh trong nhật ký tìm lại được đúng chỗ, kể cả khi nhật ký dài thêm; chỗ khác thì không đọc', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'office-'));
  const file = path.join(dir, 'a.jsonl');
  const line = (content) => `${JSON.stringify({ type: 'user', timestamp: '2026-01-01T00:00:00Z', message: { content } })}\n`;
  try {
    await writeFile(file, line('chữ có dấu trước ảnh'));
    const tail = new TranscriptTail(file);
    await tail.poll();
    const whole = line(contentOf('ảnh đây', checkPictures([png, jpg])));
    await appendFile(file, whole.slice(0, 40)); // Claude is still writing
    await tail.poll();
    await appendFile(file, whole.slice(40) + line(contentOf('', checkPictures([jpg]))));
    await tail.poll();
    const queued = { type: 'attachment', timestamp: '2026-01-01T00:00:01Z', attachment: { type: 'queued_command', commandMode: 'prompt', prompt: contentOf('gửi giữa chừng', checkPictures([jpg])) } };
    await appendFile(file, `${JSON.stringify(queued)}\n`);
    await tail.poll();
    const [, both, alone, late] = tail.conversation.items;
    assert.equal(late.text, 'gửi giữa chừng');
    assert.equal((await tail.picture(late.where, 0)).type, 'image/jpeg');
    assert.equal(both.pictures, 2);
    assert.equal(alone.text, '(1 ảnh)');
    assert.equal((await tail.picture(both.where, 1)).type, 'image/jpeg');
    assert.equal((await tail.picture(both.where, 0)).bytes.toString('base64'), png);
    assert.equal((await tail.picture(alone.where, 0)).type, 'image/jpeg');
    assert.equal(await tail.picture(both.where, 2), null);
    assert.equal(await tail.picture(0, 0), null);
    assert.equal(await tail.picture(both.where + 1, 0), null);
  } finally { await rm(dir, { recursive: true }); }
});
