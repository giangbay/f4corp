// Hearing and speaking, on this computer only: no account, no key, and no sound ever leaves the machine.
// The heavy part runs in a process of its own (voice-worker.mjs), so trouble there never takes the office down.
import { fork } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VOICE_DIR = process.env.CLAUDE_OFFICE_VOICE || path.join(process.env.LOCALAPPDATA ?? path.join(homedir(), '.local', 'state'), 'claude-office', 'voice');
const WORKER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'voice-worker.mjs');
const RESTS_AFTER = 10 * 60_000;
const ANSWER_WITHIN = 45_000;
const LONGEST_PIECE = 400;
const LONGEST_SOUND = 90 * 16_000 * 2; // 90 seconds of 16-bit sound

export const isInstalled = (dir = VOICE_DIR) => existsSync(path.join(dir, 'ready.json'));

/** What Claude hears along with spoken words. The tag keeps it out of the conversation you see. */
export const SPOKEN = `<noi-mieng>Người dùng đang nói chuyện bằng micro và sẽ nghe câu trả lời đọc thành tiếng. Lời nói do máy chép thành chữ nên có thể sai, nhất là tên tệp, tên riêng và từ tiếng Anh. Chỗ nào chưa chắc mà làm sai thì khó sửa thì hỏi lại trước. Lời nói với người dùng thì ngắn và dễ nghe: điều chính nằm ở một đến ba câu đầu, không bảng, không mã. Chi tiết cần đọc bằng mắt thì viết sau đó.</noi-mieng>`;

/** Everyone here speaks with a voice of their own; whoever is hired later gets one of the rest, always the same. */
const VOICES = { director: 8, 'giao-dien-web': 0, 'kiem-thu': 2, 'thu-ky': 4, 'khong-gian-3d': 9, 'van-hanh': 6, 'may-chu-du-lieu': 5, '': 3 };
const REST = [1, 3, 7];
export const voiceOf = (who) => (Object.hasOwn(VOICES, who) ? VOICES[who] : REST[[...String(who)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % REST.length]);

/** @returns the sound as 16-bit samples */
export function soundIn(audio) {
  const bytes = typeof audio === 'string' ? Buffer.from(audio, 'base64') : Buffer.alloc(0);
  if (bytes.length % 2 || bytes.length > LONGEST_SOUND) throw new Error('Âm thanh gửi lên không đúng dạng.');
  return new Int16Array(new Uint8Array(bytes).buffer);
}

export class Voice {
  #start;
  #child = null;
  #waiting = new Map();
  #count = 0;
  #rest = null;

  constructor(start = () => fork(WORKER, [VOICE_DIR], { serialization: 'advanced', execArgv: [], stdio: ['ignore', 'ignore', 'ignore', 'ipc'], windowsHide: true })) { this.#start = start; }

  /** Opens the ears and the mouth ahead of the first word. */
  wake() { return this.#ask({ do: 'wake' }); }
  /** @returns {Promise<{speaking: boolean, said: string[]}>} */
  hear({ stream, audio, end }) { return this.#ask({ do: 'hear', stream: String(stream), samples: soundIn(audio), end: end === true }); }
  /** @returns {Promise<{rate: number, audio: string}>} */
  async read({ text, who }) {
    const words = String(text ?? '').trim().slice(0, LONGEST_PIECE);
    if (!words) throw new Error('Không có gì để đọc.');
    const { rate, bytes } = await this.#ask({ do: 'read', text: words, voice: voiceOf(who ?? '') });
    return { rate, audio: Buffer.from(bytes).toString('base64') };
  }

  close() { this.#child?.kill(); }

  #ask(order) {
    this.#child ??= this.#open();
    clearTimeout(this.#rest);
    this.#rest = setTimeout(() => this.close(), RESTS_AFTER);
    this.#rest.unref?.();
    const id = this.#count += 1;
    return new Promise((resolve, reject) => {
      const late = setTimeout(() => { this.#waiting.delete(id); reject(new Error('Phần giọng nói trả lời quá lâu.')); }, ANSWER_WITHIN);
      this.#waiting.set(id, { resolve, reject, late });
      this.#child.send({ id, ...order }, (error) => { if (error) this.#settle(id, { error: error.message }); });
    });
  }

  #open() {
    const child = this.#start();
    child.on('message', ({ id, ...answer }) => this.#settle(id, answer));
    const gone = () => {
      if (this.#child === child) this.#child = null; // the next word starts a new one
      for (const id of [...this.#waiting.keys()]) this.#settle(id, { error: 'Phần giọng nói vừa tắt, hãy thử lại.' });
    };
    child.on('error', gone);
    child.on('exit', gone);
    return child;
  }

  #settle(id, { error, ...answer }) {
    const waiting = this.#waiting.get(id);
    if (!waiting) return;
    this.#waiting.delete(id);
    clearTimeout(waiting.late);
    if (error) waiting.reject(new Error(error)); else waiting.resolve(answer);
  }
}
