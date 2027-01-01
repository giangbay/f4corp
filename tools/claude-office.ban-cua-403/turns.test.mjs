import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inTurn } from './lib/turns.mjs';

/** Every new conversation gets the next number; a known room keeps its own. */
function office() {
  const heard = [];
  let count = 0;
  const say = async (order) => {
    await new Promise(setImmediate);
    if (order.text === 'hỏng') throw new Error('không mở được');
    const id = order.room ?? `phiên ${count += 1}`;
    heard.push(`${id}: ${order.text}`);
    return id;
  };
  return { heard, say: inTurn(say) };
}

test('hai lần bấm Phiên mới trên cùng một tầng là hai phiên, dù gửi cùng lúc', async () => {
  const { heard, say } = office();
  const ids = await Promise.all([say({ floor: 3, ticket: 'a', text: 'một' }), say({ floor: 3, ticket: 'b', text: 'hai' })]);
  assert.deepEqual([ids, heard], [['phiên 1', 'phiên 2'], ['phiên 1: một', 'phiên 2: hai']]);
});

test('hai tin liền nhau của một phiên vào cùng một phòng, kể cả tin đến muộn', async () => {
  const { heard, say } = office();
  await Promise.all([say({ floor: 3, ticket: 'a', text: 'một' }), say({ floor: 3, ticket: 'a', text: 'hai' })]);
  await say({ floor: 3, ticket: 'a', text: 'ba' });
  assert.deepEqual(heard, ['phiên 1: một', 'phiên 1: hai', 'phiên 1: ba']);
});

test('tin đầu hỏng thì tin sau mở phiên mới', async () => {
  const { heard, say } = office();
  const [first] = await Promise.allSettled([say({ ticket: 'a', text: 'hỏng' }), say({ ticket: 'a', text: 'hai' })]);
  assert.deepEqual([first.status, heard], ['rejected', ['phiên 1: hai']]);
});

test('không có mã thì không bao giờ bị gộp', async () => {
  const { say } = office();
  assert.deepEqual(await Promise.all([say({ floor: 3, text: 'một' }), say({ floor: 3, text: 'hai' })]), ['phiên 1', 'phiên 2']);
});
