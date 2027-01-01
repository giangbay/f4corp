import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { planFor } from './lib/director.mjs';
import { cleanRequest } from './lib/transcript.mjs';
import { SPOKEN, Voice, isInstalled, soundIn, voiceOf } from './lib/voice.mjs';
import { askInWords, forEars, isFiller, numberInWords, pieces } from './public/speech.js';

test('số đọc thành chữ như người Việt nói', () => {
  for (const [digits, words] of [['0', 'không'], ['5', 'năm'], ['10', 'mười'], ['15', 'mười lăm'], ['21', 'hai mươi mốt'], ['24', 'hai mươi bốn'], ['105', 'một trăm lẻ năm'], ['404', 'bốn trăm lẻ bốn'],
    ['1000', 'một nghìn'], ['2026', 'hai nghìn không trăm hai mươi sáu'], ['125000', 'một trăm hai mươi lăm nghìn'], ['3000000', 'ba triệu'], ['007', 'không không bảy']]) assert.equal(numberInWords(digits), words, digits);
});

test('chữ viết đổi thành lời dễ nghe', () => {
  for (const [written, said] of [
    ['Sửa ở `tools/claude-office/server.mjs`, dòng 42', 'Sửa ở server, dòng bốn mươi hai'],
    ['Đẩy lúc 15:30 ngày 30/12/2026', 'Đẩy lúc mười lăm giờ ba mươi ngày ba mươi tháng mười hai năm hai nghìn không trăm hai mươi sáu'],
    ['Đơn 125.000đ giảm 15%', 'Đơn một trăm hai mươi lăm nghìn đồng giảm mười lăm phần trăm'],
    ['Mở http://127.0.0.1:4405/x nhé', 'Mở đường dẫn ở khung chat nhé'],
    ['Đạt 45/45 mục, và/hoặc bật on/off', 'Đạt bốn mươi lăm trên bốn mươi lăm mục, và hoặc bật on off'],
    ['Commit 02cbb4d **xong** ✅', 'Commit mã ở khung chat xong'],
  ]) assert.equal(forEars(written), said);
});

test('đọc từng hơi, câu đầu ngắn để có tiếng sớm, bỏ mã và dừng khi quá dài', () => {
  const said = (text) => pieces(text).map((p) => p.said);
  assert.deepEqual(said('Xong rồi. Mình đã sửa nút.\n- Nút **Gửi**: xanh\n1. Mở trang'), ['Xong rồi.', 'Mình đã sửa nút. Nút Gửi: xanh. một, Mở trang.']);
  assert.deepEqual(said('Thử:\n```js\nconst a = 1;\n```'), ['Thử:', 'Đoạn mã ở khung chat.']);
  assert.deepEqual(pieces('Sửa ở `src/App.jsx`, 45/45 đạt'), [{ shown: 'Sửa ở src/App.jsx, 45/45 đạt.', said: 'Sửa ở App, bốn mươi lăm trên bốn mươi lăm đạt.' }]);
  const [first] = pieces('Mình sửa xong nút đặt hàng ở trang chủ rồi, đã thử trên điện thoại và máy tính, mọi mục kiểm tra đều đạt, bạn mở lại trang để xem nhé.');
  assert.ok(first.said.length <= 80 && first.said.endsWith(','), first.said);
  assert.deepEqual(pieces('---\n'), []);
  const long = pieces('Đây là một câu vừa phải để đọc thành tiếng. '.repeat(60));
  assert.equal(long.at(-1).said.endsWith('Phần còn lại ở khung chat.'), true);
  for (const { said: piece } of pieces(`${'một hai ba bốn '.repeat(60)}.`)) assert.ok(piece.length <= 280, `${piece.length}`);
});

test('tiếng ậm ừ không phải là việc', () => {
  for (const sound of ['ừ', 'ờ ừm', 'à', '']) assert.equal(Boolean(isFiller(sound)), true, sound);
  for (const words of ['ừ làm đi', 'dừng', 'ăn gì']) assert.equal(Boolean(isFiller(words)), false, words);
});

test('xin phép thì đọc ra nhưng phải bấm nút; câu hỏi trong phòng thì trả lời bằng lời được', () => {
  assert.match(askInWords('Mai', { title: 'Chạy lệnh npm test' }, true), /^Mai xin phép: Chạy lệnh npm test\. Bạn bấm Cho phép/);
  assert.match(askInWords('Mai', { plan: true }), /Duyệt kế hoạch/);
  const ask = { questions: [{ question: 'Màu nào?', options: [{ label: 'Xanh' }, { label: 'Cam' }] }] };
  assert.match(askInWords('Mai', ask, true), /Màu nào\?\n1, Xanh\.\n2, Cam\.\nBạn nói câu trả lời/);
  assert.match(askInWords('Mai', ask, false), /Bạn chọn câu trả lời ở khung chat/);
});

test('lời dặn kèm theo giọng nói không hiện trong hội thoại', () => {
  assert.equal(cleanRequest(`Sửa giúp mình cái nút\n\n${SPOKEN}`), 'Sửa giúp mình cái nút');
});

test('Giám đốc biết khi nào tin là lời nói', async () => {
  const news = { text: 'giao cho mai', said: [], rooms: [], projects: [{ floor: 4, name: 'f4corp' }], staff: [] };
  const asked = [];
  const ask = async ({ prompt }) => { asked.push(prompt); return { reply: 'Ừ', jobs: [] }; };
  await planFor({ ...news, spoken: true }, ask);
  await planFor(news, ask);
  assert.match(asked[0], /nói bằng micro/);
  assert.doesNotMatch(asked[1], /micro/);
});

test('mỗi người một giọng, người mới giữ nguyên giọng của mình', () => {
  const known = ['director', 'giao-dien-web', 'kiem-thu', 'thu-ky', 'khong-gian-3d', 'van-hanh', 'may-chu-du-lieu', ''];
  assert.equal(new Set(known.map(voiceOf)).size, known.length);
  assert.equal(voiceOf('nguoi-moi'), voiceOf('nguoi-moi'));
  assert.ok(Number.isInteger(voiceOf('constructor')) && voiceOf('constructor') < 10);
});

test('âm thanh gửi lên phải đúng dạng', () => {
  assert.deepEqual([...soundIn(Buffer.from(Int16Array.of(1, -2, 300).buffer).toString('base64'))], [1, -2, 300]);
  assert.equal(soundIn(undefined).length, 0);
  assert.throws(() => soundIn(Buffer.from([1, 2, 3]).toString('base64')), /không đúng dạng/);
  assert.throws(() => soundIn(Buffer.alloc(3_000_000).toString('base64')), /không đúng dạng/);
});

/** Stands in for the process that listens and speaks. */
class Worker extends EventEmitter {
  orders = [];
  send(order, told) { this.orders.push(order); told(null); }
  kill() { this.emit('exit'); }
  answer(answer) { this.emit('message', { id: this.orders.at(-1).id, ...answer }); }
}

test('hỏi máy nghe, máy đọc; máy tắt giữa chừng thì báo và lần sau mở lại', async () => {
  const started = [];
  const voice = new Voice(() => { started.push(new Worker()); return started.at(-1); });
  const words = voice.hear({ stream: 'a', audio: '', end: true });
  assert.equal(started[0].orders[0].end, true);
  started[0].answer({ speaking: false, said: ['chào mai'] });
  assert.deepEqual(await words, { speaking: false, said: ['chào mai'] });

  const sound = voice.read({ text: 'Chào bạn.', who: 'director' });
  assert.equal(started[0].orders[1].voice, voiceOf('director'));
  started[0].answer({ rate: 44100, bytes: new Uint8Array([1, 0, 2, 0]) });
  assert.deepEqual(await sound, { rate: 44100, audio: 'AQACAA==' });

  const wrong = voice.read({ text: 'Chào.' });
  started[0].answer({ error: 'hỏng' });
  await assert.rejects(wrong, /hỏng/);
  await assert.rejects(voice.read({ text: '  ' }), /Không có gì để đọc/);

  const lost = voice.wake();
  started[0].kill();
  await assert.rejects(lost, /vừa tắt/);
  const again = voice.wake();
  assert.equal(started.length, 2);
  started[1].answer({});
  await again;
  voice.close();
});

test('chưa cài xong thì coi như chưa cài', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'giong-'));
  try {
    assert.equal(isInstalled(dir), false);
    await writeFile(path.join(dir, 'ready.json'), '{}');
    assert.equal(isInstalled(dir), true);
  } finally { await rm(dir, { recursive: true }); }
});
