// Fetches what the office needs to hear and speak Vietnamese: about 200 MB, once. Free and open source; nothing is sent anywhere.
// Run again to repair. To remove it, delete the folder this prints.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { VOICE_DIR, isInstalled } from './lib/voice.mjs';

const RELEASES = 'https://github.com/k2-fsa/sherpa-onnx/releases/download';
const PARTS = [
  { // Apache 2.0
    url: 'https://registry.npmjs.org/sherpa-onnx-node/-/sherpa-onnx-node-2.0.4.tgz', sha256: '0e843137db4beaf61519041dbb3e319055e1c5e6f89f89f47fe69f8f3a806c8a',
    take: { package: 'sherpa-onnx-node' },
  },
  { // Apache 2.0
    url: 'https://registry.npmjs.org/sherpa-onnx-win-x64/-/sherpa-onnx-win-x64-2.0.4.tgz', sha256: 'c06fd841b2b3c62b2c4f31b47a5262c4924d30872c2f4b6ba415f8cc40e44cee',
    take: { package: 'sherpa-onnx-win-x64' },
  },
  { // Tells speech from noise. MIT
    url: `${RELEASES}/asr-models/silero_vad.onnx`, sha256: '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6', file: 'silero_vad.onnx',
  },
  { // Speech to text, trained on 70,000 hours of Vietnamese (zzasdf/viet_iter3_pseudo_label). Apache 2.0
    url: `${RELEASES}/asr-models/sherpa-onnx-zipformer-vi-int8-2025-04-20.tar.bz2`, sha256: '48d0fdc9b3515eb9b00c4dfec2883207ee5ebe5c95b1959e7afce87fc3391938',
    take: { 'encoder-epoch-12-avg-8.int8.onnx': 'hear/encoder.onnx', 'decoder-epoch-12-avg-8.onnx': 'hear/decoder.onnx', 'joiner-epoch-12-avg-8.int8.onnx': 'hear/joiner.onnx', 'tokens.txt': 'hear/tokens.txt' },
  },
  { // Text to speech, ten voices (Supertone/supertonic-3). OpenRAIL-M
    url: `${RELEASES}/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2`, sha256: '82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427',
    take: { '.': 'speak' },
  },
];

const run = promisify(execFile);
const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';

if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('Bộ cài này chỉ dành cho Windows 64-bit.');
if (isInstalled() && !process.argv.includes('--lai')) {
  console.log(`Giọng nói đã cài sẵn ở ${VOICE_DIR}. Muốn cài lại: node voice-setup.mjs --lai`);
} else {
  const work = await mkdtemp(path.join(tmpdir(), 'giong-noi-'));
  const fresh = path.join(work, 'voice');
  try {
    await mkdir(fresh);
    await Promise.all(PARTS.map(async ({ url, sha256, file, take }, i) => {
      const name = url.split('/').pop();
      const reply = await fetch(url);
      if (!reply.ok) throw new Error(`Không tải được ${name}: ${reply.status}`);
      const bytes = Buffer.from(await reply.arrayBuffer());
      if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw new Error(`${name} tải về không đúng bản gốc, đã bỏ.`);
      if (file) await writeFile(path.join(fresh, file), bytes);
      else {
        const box = path.join(work, `mo-${i}`);
        await mkdir(box);
        await writeFile(path.join(work, name), bytes);
        await run(tar, ['-xf', path.join(work, name), '-C', box], { windowsHide: true });
        const inside = name.endsWith('.tgz') ? box : path.join(box, name.replace('.tar.bz2', ''));
        for (const [from, to] of Object.entries(take)) await cp(path.join(inside, from), path.join(fresh, to), { recursive: true });
      }
      console.log(`Xong ${name}`);
    }));
    await writeFile(path.join(fresh, 'ready.json'), `${JSON.stringify({ parts: PARTS.map((p) => p.url) }, null, 2)}\n`);
    await mkdir(path.dirname(VOICE_DIR), { recursive: true });
    await rm(VOICE_DIR, { recursive: true, force: true });
    await rename(fresh, VOICE_DIR).catch(() => cp(fresh, VOICE_DIR, { recursive: true })); // another drive cannot be renamed to
    console.log(`Đã cài giọng nói vào ${VOICE_DIR}`);
  } finally { await rm(work, { recursive: true, force: true }); }
}
