// The bottom of the chat panel: write to Claude, answer its questions, say yes or no before it acts.
// In the shared chat every message goes to the director, who calls people in; questions come from every room.
// Like the rest of the page, text is only ever set as text.
import { openPictures } from '/pictures.js';

const $ = (id) => document.getElementById(id);
/** The one place the shared chat writes to. */
export const DIRECTOR = 'giam-doc';
const PICTURES_KEPT = 5;

/** The desktop shortcut puts the key after # in the address. Keep it for reloads, take it out of sight. */
function takeKey() {
  const given = /^#([0-9a-f]{48})$/.exec(location.hash)?.[1];
  if (given) {
    sessionStorage.setItem('office-key', given);
    history.replaceState(null, '', location.pathname);
  }
  return given ?? sessionStorage.getItem('office-key') ?? '';
}

export function openChat({ el, button, setText, follow, redraw, people }) {
  const key = takeKey();
  const box = $('message');
  const mode = $('mode');
  const keeper = $('keeper');
  const offers = new Map(); // place → someone HR suggests taking on
  let place = null; // session id, { floor, ticket } or DIRECTOR
  let room = null;
  let shared = false;
  let everyone = [];
  let directorHere = true;
  let chosenMode = [...mode.options].find((o) => o.value === localStorage.getItem('office-mode'))?.value ?? 'manual';
  let sentAt = 0;
  const unsent = new Map(); // desk → text typed but not sent
  const sending = new Map(); // place → messages on their way to the transcript
  const trouble = new Map(); // place → what went wrong
  const drafts = new Map(); // session id → words Claude is saying
  const shownLately = []; // messages with pictures sent to the director: the rooms take a moment to have them

  const pictures = openPictures({ el, button, usable: () => Boolean(key && place), changed: () => showState(), fail: (error) => fail(error) });

  const keyOf = (where) => where?.ticket ?? where;
  const deskOf = (where) => (where?.floor ? `floor ${where.floor}` : where); // unsent text waits on the floor, whichever new session it was typed in

  async function order(path, body) {
    let reply;
    try {
      reply = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Office-Key': key }, body: JSON.stringify(body) });
    } catch { throw new Error('Văn phòng đã đóng cửa. Mở lại từ desktop rồi gửi lại.'); }
    const answer = await reply.json().catch(() => ({}));
    if (!reply.ok) throw new Error(answer.error ?? 'Không gửi được, hãy thử lại.');
    return answer;
  }

  // ── Sending ──────────────────────────────────────────────────────────────

  async function send(chosen) {
    const text = box.value.trim();
    const from = place;
    const shots = pictures.of(deskOf(from));
    if (!(text || shots.length) || !key || pictures.reading() || (from === DIRECTOR && !directorHere)) return;
    const note = { who: 'you', text: text || `(${shots.length} ảnh)`, at: Date.now(), shots };
    sending.set(keyOf(from), [...(sending.get(keyOf(from)) ?? []), note]);
    trouble.delete(keyOf(from));
    offers.delete(keyOf(from));
    unsent.delete(deskOf(from));
    pictures.set(deskOf(from), []);
    box.value = '';
    fit();
    sentAt = Date.now();
    redraw();
    showAsks();
    showState();
    const drop = () => sending.set(keyOf(from), (sending.get(keyOf(from)) ?? []).filter((n) => n !== note));
    const message = { text, mode: mode.value, pictures: shots.map((url) => url.slice(url.indexOf(',') + 1)) };
    try {
      if (from === DIRECTOR) {
        if (shots.length) shownLately.splice(0, Math.max(0, shownLately.push(note) - PICTURES_KEPT));
        await order('/api/direct', message);
        drop(); // it is in the director's diary now
        if (place === from) { redraw(); showState(); }
        return;
      }
      const { id, candidate } = await order('/api/say', { ...(from.ticket ? { ...from, staff: chosen ?? keeper.value } : { room: from }), ...message });
      if (candidate) {
        // The job waits in the box until you decide who does it.
        drop();
        offers.set(keyOf(from), candidate);
        putBack(from, text, shots);
      } else if (id !== from) {
        drop();
        sending.set(id, [...(sending.get(id) ?? []), note]);
        if (place === from) follow(id);
      }
    } catch (error) {
      drop();
      trouble.set(keyOf(from), error.message);
      putBack(from, text, shots);
    }
    if (place === from) { redraw(); showAsks(); showState(); }
  }

  /** Nothing typed is ever lost. */
  function putBack(from, text, shots) {
    if (!pictures.of(deskOf(from)).length) pictures.set(deskOf(from), shots);
    if (!unsent.get(deskOf(from))) unsent.set(deskOf(from), text);
    if (place === from && !box.value) { box.value = text; fit(); }
  }

  function fit() {
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight + 2, 220)}px`;
  }

  box.addEventListener('input', () => { unsent.set(deskOf(place), box.value); fit(); showState(); });
  box.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    send();
  });
  $('send').addEventListener('click', () => { send(); box.focus(); });
  $('stop').addEventListener('click', () => order('/api/stop', shared ? { everyone: true } : { room: place }).catch(fail));
  mode.addEventListener('change', () => {
    chosenMode = mode.value;
    if (chosenMode === 'plan') return; // for the next job only
    localStorage.setItem('office-mode', chosenMode);
    if (shared) order('/api/mode', { mode: chosenMode }).catch(fail);
  });
  keeper.addEventListener('change', () => {
    if (typeof place === 'string') order('/api/assign', { room: place, staff: keeper.value }).catch(fail);
    showState();
  });
  function fail(error) { trouble.set(keyOf(place), error.message); showState(); }

  // ── Answering ────────────────────────────────────────────────────────────

  function answer(card, { room: from, request }, reply) {
    for (const control of card.querySelectorAll('button, input')) control.disabled = true;
    order('/api/answer', { room: from, request, ...reply }).catch(fail);
  }

  const plateOf = (ask) => (shared ? [el('span.plate', String(ask.number))] : []);

  function permissionCard(ask) {
    const card = el('section.ask', el('h3', ...plateOf(ask), ask.plan ? ask.title : `Claude xin phép: ${ask.title}`));
    if (ask.detail) {
      const detail = el('pre', ask.detail);
      detail.tabIndex = 0;
      detail.setAttribute('aria-label', 'Nội dung sẽ thực hiện');
      card.append(detail);
    }
    const no = button('button.no', () => answer(card, ask, { allow: false }));
    const yes = button('button.yes', () => answer(card, ask, { allow: true }));
    no.textContent = ask.plan ? 'Chưa được' : 'Không cho phép';
    yes.textContent = ask.plan ? 'Duyệt kế hoạch' : 'Cho phép';
    card.append(el('div.choices', no, yes));
    return card;
  }

  function questionCard(ask) {
    const card = el('section.ask', ...(shared ? [el('h3', ...plateOf(ask), 'Claude hỏi bạn')] : []));
    const reads = ask.questions.map((question, i) => {
      const field = el('fieldset', el('legend', question.question));
      const choices = (question.options ?? []).map((option, k) => {
        const input = el('input');
        input.type = question.multiSelect ? 'checkbox' : 'radio';
        input.name = `${ask.request} ${i}`;
        input.id = `${ask.request}-${i}-${k}`;
        const label = el('label', el('span', option.label));
        if (option.description) label.append(el('small', option.description));
        label.htmlFor = input.id;
        field.append(el('div.option', input, label));
        return { input, label: option.label };
      });
      const other = el('input.other');
      other.type = 'text';
      other.placeholder = 'Hoặc tự viết câu trả lời';
      other.setAttribute('aria-label', `Tự trả lời: ${question.question}`);
      other.addEventListener('input', () => { if (other.value && !question.multiSelect) for (const c of choices) c.input.checked = false; });
      for (const c of choices) c.input.addEventListener('change', () => { if (!question.multiSelect) other.value = ''; });
      field.append(other);
      card.append(field);
      return () => [question.question, [...choices.filter((c) => c.input.checked).map((c) => c.label), other.value.trim()].filter(Boolean).join(', ')];
    });
    const skip = button('button.no', () => answer(card, ask, { allow: false }));
    const go = button('button.yes', () => answer(card, ask, { allow: true, answers: Object.fromEntries(reads.map((read) => read())) }));
    skip.textContent = 'Bỏ qua';
    go.textContent = 'Trả lời';
    const check = () => { go.disabled = reads.some((read) => !read()[1]); };
    card.addEventListener('input', check);
    check();
    card.append(el('div.choices', skip, go));
    return card;
  }

  function offerCard({ candidate }) {
    const card = people.candidateCard(candidate, {
      title: `Chưa ai hợp việc này. Phòng Nhân sự đề xuất tuyển ${candidate.name}, ${candidate.title}`,
      no: ['Không tuyển, để Claude làm', () => send('')],
      yes: ['Tuyển và giao việc', async () => {
        try { send((await order('/api/hire', { candidate })).id); } catch (error) { fail(error); showAsks(); }
      }],
    });
    return card;
  }

  const cards = new Map(); // request → card, so a half-filled answer survives updates
  function showAsks() {
    const candidate = offers.get(keyOf(place));
    const from = shared ? everyone : room ? [room] : [];
    const asks = [...(candidate ? [{ request: `tuyển ${candidate.id}`, candidate }] : []), ...from.flatMap((r) => (r.asks ?? []).map((ask) => ({ ...ask, room: r.id, number: r.number })))];
    for (const request of cards.keys()) if (!asks.some((a) => a.request === request)) cards.delete(request);
    for (const ask of asks) if (!cards.has(ask.request)) cards.set(ask.request, ask.candidate ? offerCard(ask) : ask.questions ? questionCard(ask) : permissionCard(ask));
    const wanted = asks.map((a) => cards.get(a.request));
    const shown = [...$('asks').children];
    if (wanted.length !== shown.length || wanted.some((card, i) => card !== shown[i])) $('asks').replaceChildren(...wanted);
  }

  // ── What the panel says around the box ───────────────────────────────────

  function hint() {
    if (!key) return 'Muốn nhắn cho Claude, hãy đóng cửa sổ này rồi mở Văn phòng Claude từ desktop.';
    if (shared && !directorHere) return 'Văn phòng vừa có bản mới. Đóng cửa sổ này rồi mở lại từ desktop để nhắn cho giám đốc.';
    if (room?.route !== 'copy') return '';
    const also = room.state === 'busy' ? ' Claude bên đó đang làm dở, nên cả hai sẽ cùng sửa một thư mục.' : '';
    return `Phiên này đang mở ở ${room.source || 'nơi khác'}. Nhắn từ đây sẽ mở phòng mới, nối tiếp toàn bộ nội dung cũ.${also}`;
  }

  function showKeeper(fresh) {
    $('charge').hidden = shared || !people.known(); // in the shared chat HR chooses
    if (!people.known()) return;
    people.fillChoices(keeper, typeof place !== 'string');
    if (typeof place !== 'string') { if (fresh) keeper.value = 'auto'; }
    else if (document.activeElement !== keeper || fresh) keeper.value = room?.staff ?? 'auto';
    keeper.disabled = !key || (typeof place === 'string' && !room);
    const person = room?.staff && !room.atDesk && people.get(room.staff);
    setText($('handover'), person ? `${person.name} vào việc từ tin nhắn tiếp theo của bạn gửi ở đây.` : '');
    $('handover').hidden = !person;
  }

  function showState() {
    showKeeper();
    const wrong = trouble.get(keyOf(place)) || room?.error || '';
    setText($('trouble'), wrong);
    $('trouble').hidden = !wrong;
    setText($('hint'), hint());
    $('hint').hidden = !hint();
    const running = (shared ? everyone : [room]).some((r) => r?.route === 'here' && (r.state === 'busy' || r.state === 'waiting'));
    $('stop').hidden = !running;
    setText($('stop'), shared ? 'Dừng hết' : 'Dừng');
    $('send').disabled = !key || (shared && !directorHere) || pictures.reading() || !(box.value.trim() || pictures.of(deskOf(place)).length);
    box.disabled = mode.disabled = $('add-picture').disabled = !key;
    box.placeholder = shared ? 'Giao việc, từng người sẽ được gọi vào làm' : running ? 'Nhắn thêm, Claude sẽ đọc khi xong bước này' : 'Giao việc hoặc hỏi Claude';
  }

  return {
    allowed: Boolean(key),
    order,
    focus: () => box.focus({ preventScroll: true }),
    /** The visitor walked into another room. */
    at(where, together = false) {
      if (!together || !shared) cards.clear();
      place = where;
      room = null;
      shared = together;
      box.value = unsent.get(deskOf(where)) ?? '';
      pictures.at(deskOf(where));
      mode.value = chosenMode;
      showAsks();
      showKeeper(true);
      showState();
      fit();
    },
    update(next, rooms = [], withDirector = true) {
      // A choice not sent yet stays as it is, and the choice for every room is not changed by looking at one.
      if (next?.mode && next.mode !== room?.mode && (room || !shared)) mode.value = next.mode;
      room = next;
      everyone = rooms;
      directorHere = withDirector;
      showAsks();
      showState();
    },
    draft({ id, text }) {
      if (text) drafts.set(id, text); else drafts.delete(id);
      if (id === place || shared) redraw();
    },
    /** Lines not in the transcript yet. A sent message leaves this list once the transcript has it. */
    onTheWay(where, items) {
      const notes = (sending.get(keyOf(where)) ?? []).filter((n) => !items.some((i) => i.who === 'you' && i.at >= n.at - 2000 && i.text.slice(0, 200) === n.text.slice(0, 200)));
      sending.set(keyOf(where), notes);
      const said = drafts.get(where);
      return [...notes, ...(said ? [{ who: 'claude', text: said }] : [])];
    },
    shotsOf: ({ at, text }) => shownLately.find((n) => Math.abs(n.at - at) < 5000 && (n.text === text || !text))?.shots,
    /** Everywhere something may be on its way. */
    places: () => new Set([...sending.keys(), ...drafts.keys()]),
    justSent: () => Date.now() - sentAt < 1500,
  };
}
