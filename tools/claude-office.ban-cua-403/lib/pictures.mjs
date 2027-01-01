// Pictures sent along with a message, and pictures found again in a transcript.
export const MOST_PICTURES = 10;
const HEAVIEST = 5 * 1024 * 1024;

const STARTS = {
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/gif': (b) => /^GIF8[79]a/.test(b.toString('latin1', 0, 6)),
  'image/webp': (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP',
};

/** @returns [{type, data}] ready for Claude. Goes by what the file is, not by what it is called. */
export function checkPictures(given = []) {
  if (!Array.isArray(given)) throw new Error('Ảnh gửi lên không đúng dạng.');
  if (given.length > MOST_PICTURES) throw new Error(`Mỗi tin nhắn gửi được tối đa ${MOST_PICTURES} ảnh.`);
  return given.map((data) => {
    const bytes = typeof data === 'string' ? Buffer.from(data, 'base64') : Buffer.alloc(0);
    if (bytes.length > HEAVIEST) throw new Error('Có ảnh nặng quá 5 MB.');
    const type = Object.keys(STARTS).find((t) => STARTS[t](bytes));
    if (!type) throw new Error('Có tệp không phải ảnh PNG, JPG, GIF hay WebP.');
    return { type, data: bytes.toString('base64') };
  });
}

/** What Claude receives: pictures first, then the words about them. */
export const contentOf = (text, pictures) => (pictures.length
  ? [...pictures.map(({ type, data }) => ({ type: 'image', source: { type: 'base64', media_type: type, data } })), ...(text.trim() ? [{ type: 'text', text }] : [])]
  : text);

export const picturesSaid = (count) => (count ? `(${count} ảnh)` : '');

/** A message sent while Claude was in the middle of a job is filed as an attachment, not as a turn of its own. */
export const isLateWord = (record) => record?.type === 'attachment' && record.attachment?.type === 'queued_command' && record.attachment.commandMode === 'prompt';
export const contentIn = (record) => (isLateWord(record) ? record.attachment.prompt : record?.message?.content);

/** One picture out of a transcript record. */
export function pictureIn(record, index) {
  const content = contentIn(record);
  const source = Array.isArray(content) ? content.filter((b) => b.type === 'image')[index]?.source : null;
  if (source?.type !== 'base64') return null;
  const bytes = Buffer.from(source.data, 'base64');
  const type = Object.keys(STARTS).find((t) => STARTS[t](bytes));
  return type ? { type, bytes } : null;
}
