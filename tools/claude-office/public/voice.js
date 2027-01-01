// Talk with the office: your voice goes in as words, the answers come out as sound. The listening and speaking itself is done by
// lib/voice.mjs on this computer. Two ways to talk: hold V (or F2, which works while typing too) and let go to send, or leave the
// microphone on and just talk. While somebody speaks the microphone is not listened to, or the office would obey its own voice.
import { isFiller, pieces } from '/speech.js';

const RATE = 16_000;
const SEND_AFTER = 1500; // time to go on talking, or to take it back
const TAIL = 250; // the end of the last word is still on its way when the key goes up
const MIC_RESTS_AFTER = 60_000; // after holding the key
const SILENT_FOR = 5 * 60_000; // then a microphone left on goes off
const SENT_SHOWN_FOR = 6000;
const TROUBLE_SHOWN_FOR = 15_000;
const MOST_WAITING = 3;
const PIECES_AT_ONCE = 300;
const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>';
const MIC_TROUBLE = {
  NotAllowedError: 'Micro đang bị chặn. Bấm biểu tượng ổ khóa hoặc menu ba chấm ở đầu cửa sổ, cho phép micro rồi thử lại.',
  NotFoundError: 'Không thấy micro nào. Cắm tai nghe có micro rồi thử lại.',
  NotReadableError: 'Chưa mở được micro. Có thể chương trình khác đang giữ, hoặc Windows đang chặn micro.',
};

const touch = matchMedia('(pointer: coarse)');

function toBase64(chunks) {
  const all = new Int16Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const chunk of chunks) { all.set(chunk, at); at += chunk.length; }
  const bytes = new Uint8Array(all.buffer);
  let text = '';
  for (let i = 0; i < bytes.length; i += 32_768) text += String.fromCharCode(...bytes.subarray(i, i + 32_768));
  return btoa(text);
}
const samplesIn = (audio) => new Int16Array(Uint8Array.from(atob(audio), (c) => c.charCodeAt(0)).buffer);
const asSentence = (words) => words.charAt(0).toUpperCase() + words.slice(1);

/**
 * @param page {{order, speak, put, partner, lines, speaking, done}} order: ask the server. speak: send words where the chat goes now. put: leave them in the box.
 *   partner: who hears you. lines: what may be read aloud here. speaking: who talks right now, or null. done: give the keys back to the office.
 */
export function openVoice({ el, button, setText, order, speak, put, partner, lines, speaking, done }) {
  const talk = button('button.voice-talk', (event) => { if (talking) stopTalking(); else startTalking(); if (event.detail) done(); });
  const sign = el('span.mic');
  sign.innerHTML = MIC;
  const talkText = el('span');
  talk.append(sign, talkText);
  const sound = button('button.voice-sound', (event) => { setAloud(!aloud); if (event.detail) done(); });
  const undo = button('button.voice-undo', (event) => { takeBack(); if (event.detail) done(); });
  undo.textContent = 'Bỏ (Esc)';
  const now = el('p.voice-now');
  now.setAttribute('role', 'status');
  const words = el('p.voice-words');
  const node = el('section.voice', el('div.voice-text', now, words), el('div.voice-keys', undo, sound, talk));
  node.setAttribute('aria-label', 'Nói chuyện bằng giọng nói');

  let used = false; // nothing is read aloud before you have used your voice once
  let since = 0; // only what is said after this is read
  let aloud = localStorage.getItem('office-aloud') !== 'no';
  let talking = false;
  let held = ''; // the key you are holding
  let mic = null;
  let opening = null;
  let ear = null; // where the sound goes now
  let writing = 0; // ears still being written down after the key went up
  let hearing = false;
  let pending = '';
  let sendTimer = 0;
  let restTimer = 0;
  let heardAt = 0;
  let trouble = '';
  let sent = null;

  // ── What the bar says ────────────────────────────────────────────────────

  function show() {
    const to = partner();
    const kind = trouble ? 'wrong' : held ? (mic ? 'hearing' : 'opening') : pending ? 'pending' : writing ? 'writing' : reading ? 'reading'
      : talking ? (!mic ? 'opening' : hearing ? 'hearing' : 'listening') : sent ? 'sent' : 'off';
    if (node.dataset.kind !== kind) node.dataset.kind = kind;
    setText(now, {
      wrong: trouble,
      opening: 'Đang mở micro',
      hearing: held ? `${to} đang nghe. Thả phím để gửi` : `${to} đang nghe`,
      writing: 'Đang chép lời bạn',
      pending: `Sắp gửi cho ${to}`,
      reading: `${reading?.name} đang nói${touch.matches ? '' : '. Giữ V để nói chen'}`,
      listening: sent ? `Đã gửi cho ${sent.to}` : `Mời bạn nói với ${to}`,
      sent: `Đã gửi cho ${sent?.to}`,
      off: `${touch.matches ? 'Bấm Nói chuyện' : 'Giữ V'} để nói với ${to}`,
    }[kind]);
    setText(words, { hearing: ear?.said.join(' ') ?? '', pending, reading: reading?.now ?? '', listening: sent?.text ?? '', sent: sent?.text ?? '' }[kind] ?? '');
    words.hidden = !words.textContent;
    undo.hidden = !pending;
    talk.classList.toggle('on', talking);
    setText(talkText, talking ? 'Tắt micro' : 'Nói chuyện');
    setText(sound, aloud ? 'Tắt tiếng' : 'Bật tiếng');
    sound.hidden = !used && aloud; // muted last time: say so from the start
  }
  function wrong(message) {
    trouble = message;
    setTimeout(() => { if (trouble === message) { trouble = ''; show(); } }, TROUBLE_SHOWN_FOR);
    show();
  }

  // ── The microphone ───────────────────────────────────────────────────────

  function openMic() {
    clearTimeout(restTimer);
    if (mic) return Promise.resolve(true);
    opening ??= (async () => {
      let stream;
      try {
        if (!navigator.mediaDevices) throw new DOMException('', 'NotFoundError');
        stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        const context = new AudioContext({ sampleRate: RATE });
        await context.audioWorklet.addModule('/mic.js');
        const cutter = new AudioWorkletNode(context, 'mic', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
        cutter.port.onmessage = ({ data }) => take(data);
        context.createMediaStreamSource(stream).connect(cutter);
        stream.getAudioTracks()[0].addEventListener('ended', () => { closeMic(); talking = false; ear = null; wrong('Micro vừa bị ngắt. Cắm lại rồi thử lại nhé.'); });
        mic = { stream, context };
        return true;
      } catch (error) {
        for (const track of stream?.getTracks() ?? []) track.stop();
        console.warn(error);
        talking = false;
        ear = null;
        wrong(MIC_TROUBLE[error.name] ?? 'Chưa mở được micro, hãy thử lại.');
        return false;
      } finally { opening = null; }
    })();
    return opening;
  }
  function closeMic() {
    if (!mic) return;
    for (const track of mic.stream.getTracks()) track.stop();
    mic.context.close();
    mic = null;
    node.style.setProperty('--loud', '0');
  }
  function restMic() {
    clearTimeout(restTimer);
    if (!talking) restTimer = setTimeout(closeMic, MIC_RESTS_AFTER);
  }

  // ── From sound to words ──────────────────────────────────────────────────

  const newEar = (kind) => ({ id: crypto.randomUUID(), kind, sound: [], said: [], ended: false, done: false, busy: false });

  function take({ piece, loud }) {
    const open = ear && !ear.ended && !(ear.kind === 'free' && reading);
    node.style.setProperty('--loud', open ? Math.min(1, loud * 9).toFixed(2) : '0');
    if (!open) return;
    if (ear.kind === 'free' && Date.now() - heardAt > SILENT_FOR) { stopTalking(); wrong('Micro đã tắt vì 5 phút rồi chưa nghe thấy bạn.'); return; }
    ear.sound.push(piece);
    pump(ear);
  }

  /** One request at a time per ear, so the sound arrives in the order it was made. */
  async function pump(from) {
    if (from.busy) return;
    from.busy = true;
    try {
      while (!from.dropped && (from.sound.length || (from.ended && !from.done))) {
        const audio = toBase64(from.sound.splice(0, PIECES_AT_ONCE));
        const end = from.ended && !from.sound.length;
        const { speaking: goingOn, said } = await order('/api/voice/hear', { stream: from.id, audio, end });
        from.done = end;
        if (from.dropped) return;
        if (from.kind === 'free') listenOn(goingOn, said); else from.said.push(...said);
        show();
      }
    } catch (error) {
      from.dropped = true;
      if (from.kind === 'free') stopTalking();
      wrong(error.message);
    } finally { from.busy = false; }
  }

  /** Hands free: a silence ends the sentence, and a short while later it goes out. */
  function listenOn(goingOn, said) {
    hearing = goingOn;
    const real = said.filter((s) => !isFiller(s));
    if (real.length || goingOn) { heardAt = Date.now(); trouble = ''; }
    if (real.length) pending = asSentence([pending, ...real].filter(Boolean).join(' '));
    if (goingOn || real.length) { clearTimeout(sendTimer); sendTimer = 0; }
    if (pending && !goingOn && !sendTimer) sendTimer = setTimeout(sendPending, SEND_AFTER);
  }
  function sendPending() {
    const text = pending;
    forgetPending();
    if (text) send(text);
    readOn();
  }
  function forgetPending() { clearTimeout(sendTimer); sendTimer = 0; pending = ''; }

  async function send(text) {
    const mine = sent = { text, to: partner() };
    setTimeout(() => { if (sent === mine) { sent = null; show(); } }, SENT_SHOWN_FOR);
    show();
    const why = await speak(text);
    if (why) { if (sent === mine) sent = null; wrong(why); }
  }

  // ── Holding the key ──────────────────────────────────────────────────────

  async function press(key) {
    if (held) return;
    held = key;
    trouble = '';
    hush();
    start();
    if (ear) ear.dropped = true;
    const mine = ear = newEar('held');
    if (pending) mine.said.push(pending); // you go on with what you were saying
    forgetPending();
    hearing = false;
    show();
    const open = await openMic();
    if (!open) held = '';
    else if (held !== key || ear !== mine) { restMic(); if (!held && !talking) wrong('Micro mở rồi. Giữ V rồi nói nhé.'); }
    show();
  }

  /** @param keep the window lost the key: leave the words in the box instead of sending them */
  function release(keep = false) {
    if (!held) return;
    held = '';
    const mine = ear;
    if (!mine || !mic) { ear = null; show(); return; }
    writing += 1;
    setTimeout(async () => {
      mine.ended = true;
      if (ear === mine) ear = talking ? newEar('free') : null;
      while (mine.busy) await new Promise((wait) => setTimeout(wait, 20));
      await pump(mine);
      writing -= 1;
      heardAt = Date.now();
      if (!mine.dropped) {
        const text = asSentence(mine.said.join(' '));
        if (isFiller(text)) wrong('Mình chưa nghe rõ. Giữ phím, nói, xong rồi mới thả nhé.');
        else if (keep) { put(text); wrong('Lời bạn nằm ở ô nhắn tin, chưa gửi.'); } else send(text);
      }
      restMic();
      show();
      readOn();
    }, TAIL);
    show();
  }

  // ── Microphone left on ───────────────────────────────────────────────────

  async function startTalking() {
    talking = true;
    trouble = '';
    heardAt = Date.now();
    hush();
    start();
    ear = newEar('free');
    show();
    if (await openMic() && !talking) closeMic();
    show();
  }
  function stopTalking() {
    talking = false;
    hearing = false;
    if (ear) ear.dropped = true;
    ear = null;
    if (pending) { put(pending); forgetPending(); }
    closeMic();
    show();
    readOn();
  }

  function takeBack() { forgetPending(); show(); readOn(); }
  /** Esc undoes one thing at a time. @returns whether there was something to undo */
  function escape() {
    if (held) { held = ''; if (ear) ear.dropped = true; ear = talking ? newEar('free') : null; restMic(); } else if (pending) forgetPending(); else if (reading) hush(); else return false;
    show();
    return true;
  }

  const isTyping = () => document.activeElement?.matches('textarea, select, input:not([type="checkbox"])');
  addEventListener('keydown', (event) => {
    if (document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape' && !event.isComposing && escape()) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    const plain = !event.ctrlKey && !event.altKey && !event.metaKey;
    if (!plain || !(event.code === 'F2' || (event.code === 'KeyV' && !isTyping()))) return;
    event.preventDefault();
    if (!event.repeat) press(event.code);
  }, true);
  addEventListener('keyup', (event) => { if (event.code === held) release(); }, true);
  addEventListener('blur', () => release(true));

  // ── From words to sound ──────────────────────────────────────────────────

  const heard = new Set();
  const queue = [];
  let reading = null;
  let speaker = null;
  let source = null;

  /** The first use of the voice opens the speakers and wakes the listener, which needs a few seconds. */
  function start() {
    speaker ??= new AudioContext();
    speaker.resume();
    if (used) return;
    used = true;
    since = Date.now();
    order('/api/voice/wake', {}).catch((error) => wrong(error.message));
  }

  /** Something new may have been said. */
  function hear() {
    if (!used) return;
    for (const line of lines()) {
      if (heard.has(line.key) || line.at <= since) continue;
      heard.add(line.key);
      const parts = aloud ? pieces(line.text) : [];
      if (parts.length) queue.push({ ...line, parts });
    }
    if (queue.length > MOST_WAITING) queue.splice(0, queue.length - MOST_WAITING); // old news
    readOn();
  }

  async function readOn() {
    if (reading || !queue.length || held || writing || pending || hearing) return;
    const line = reading = queue.shift();
    const ask = (i) => {
      const part = i < line.parts.length ? order('/api/voice/read', { text: line.parts[i].said, who: line.who }) : null;
      part?.catch(() => {}); // told when its turn comes
      return part;
    };
    try {
      let next = ask(0);
      for (let i = 0; i < line.parts.length; i += 1) {
        const piece = await next;
        if (reading !== line) return;
        next = ask(i + 1);
        line.now = line.parts[i].shown;
        speaking({ key: line.room, text: line.now });
        show();
        await play(piece);
        if (reading !== line) return;
      }
    } catch (error) { if (reading === line) wrong(error.message); }
    if (reading !== line) return;
    reading = null;
    heardAt = Date.now();
    if (!queue.length) speaking(null);
    if (ear?.kind === 'free') { ear.dropped = true; ear = newEar('free'); }
    show();
    readOn();
  }
  function play({ rate, audio }) {
    const samples = samplesIn(audio);
    const buffer = speaker.createBuffer(1, samples.length, rate);
    buffer.copyToChannel(Float32Array.from(samples, (s) => s / 32768), 0);
    source = speaker.createBufferSource();
    source.buffer = buffer;
    source.connect(speaker.destination);
    return new Promise((end) => { source.onended = end; source.start(); });
  }
  function hush() {
    queue.length = 0;
    if (!reading) return;
    reading = null;
    source?.stop();
    speaking(null);
    if (ear?.kind === 'free') { ear.dropped = true; ear = newEar('free'); }
  }
  function setAloud(is) {
    aloud = is;
    localStorage.setItem('office-aloud', is ? 'yes' : 'no');
    if (is) since = Date.now(); else hush();
    show();
  }

  show();
  return {
    node, hear,
    /** You are using your voice: the page leaves the keys alone instead of putting you in the box. */
    get on() { return talking || Boolean(mic); },
    /** Somebody else hears you now. @param goesOn the same conversation, in a new room */
    moved(goesOn) {
      if (!goesOn) { hush(); since = Date.now(); trouble = ''; }
      show();
    },
    refresh: show,
  };
}
