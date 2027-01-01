// Who is in charge where: the HR floor, the staff wall, the list to choose from, and taking on someone new. Then the director's office.
import { drawFace } from '/scene.js';

const $ = (id) => document.getElementById(id);
const PAINTS = 6;

/** One face per person, always the same. */
export const seedOf = (id) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 36;

export function openStaff({ el, button, setText, arrange, enter, order, allowed }) {
  let staff = null; // null: an office server from before there was HR
  let team = [];

  const parts = { count: el('p.folder'), recruit: button('button.call-claude', () => openRecruiting()), team: el('ul.hr-team'), wall: el('ul.staff'), empty: el('p.empty') };
  parts.recruit.textContent = 'Tuyển người';
  const title = el('h2', 'Phòng Nhân sự');
  const level = el('span.level', '1');
  const storey = el('section.storey.hr', el('div.core', level, el('div.tenant', title, parts.count), parts.recruit), el('div.floor', parts.team, parts.wall, parts.empty));
  storey.setAttribute('aria-label', 'Phòng Nhân sự');

  function face(id) {
    const node = el('div.face');
    node.dataset.paint = seedOf(id) % PAINTS;
    node.innerHTML = drawFace(seedOf(id));
    return node;
  }

  const desks = new Map(); // HR member → { node, now }
  function showTeam() {
    for (const m of team) {
      if (!desks.has(m.id)) {
        const now = el('p.doing-now');
        desks.set(m.id, { now, node: el('li', face(`hr-${m.id}`), el('div', el('h3', `${m.name}, ${m.title.toLowerCase()}`), now)) });
      }
      const { node, now } = desks.get(m.id);
      node.classList.toggle('working', Boolean(m.doing));
      setText(now, m.doing || m.does);
    }
    arrange(parts.team, team.map((m) => desks.get(m.id).node));
  }

  const badges = new Map(); // person → { node, title, duties }
  function showWall(floors) {
    const open = floors.flatMap((f) => f.rooms).filter((r) => r.state !== 'closed');
    for (const p of staff) {
      if (!badges.has(p.id)) {
        const badge = { name: el('h3'), title: el('p.title'), duties: el('div.duties') };
        badge.node = el('li.badge', face(p.id), el('div', badge.name, badge.title, badge.duties));
        badges.set(p.id, badge);
      }
      const { node, name, title: job, duties } = badges.get(p.id);
      node.title = p.description;
      setText(name, p.name);
      setText(job, p.title);
      const rooms = open.filter((r) => r.staff === p.id);
      const wanted = rooms.map((r) => `${r.id} ${r.number}`).join();
      if (duties.dataset.shown === wanted) continue;
      duties.dataset.shown = wanted;
      duties.replaceChildren(...(rooms.length ? ['Đang lo phòng', ...rooms.map((r) => {
        const go = button('button', () => enter(r.id));
        go.textContent = r.number;
        go.setAttribute('aria-label', `Tới phòng ${r.number}, ${r.name}`);
        return go;
      })] : ['Đang chờ việc']));
    }
    arrange(parts.wall, staff.map((p) => badges.get(p.id).node));
    for (const id of badges.keys()) if (!staff.some((p) => p.id === id)) badges.delete(id);
    parts.wall.hidden = !staff.length;
    parts.empty.hidden = staff.length > 0;
    setText(parts.empty, 'Chưa có nhân viên nào. Bấm Tuyển người và cho biết bạn cần ai.');
    setText(parts.count, `${staff.length} nhân viên`);
    parts.recruit.hidden = !allowed();
  }

  // ── Taking on someone new ────────────────────────────────────────────────

  /** The whole profile is shown before you say yes: it is what this person will go by. */
  function candidateCard(candidate, { title: heading, no, yes }) {
    const brief = el('pre', candidate.brief);
    brief.tabIndex = 0;
    brief.setAttribute('aria-label', 'Hồ sơ và cách làm việc');
    const card = el('section.ask', el('h3', heading), el('p.does', candidate.description), brief);
    const choices = [['no', no], ['yes', yes]].map(([kind, [label, action]]) => {
      const node = button(`button.${kind}`, () => { for (const b of card.querySelectorAll('button')) b.disabled = true; action(); });
      node.textContent = label;
      return node;
    });
    card.append(el('div.choices', ...choices));
    return card;
  }

  const dialog = $('recruit');
  const trouble = (text) => { setText($('recruit-trouble'), text); $('recruit-trouble').hidden = !text; };
  function openRecruiting() {
    $('recruit-form').hidden = false;
    $('recruit-offer').replaceChildren();
    trouble('');
    dialog.showModal();
    $('need').focus();
  }
  function working(is) {
    $('recruit-go').disabled = $('need').disabled = is;
    setText($('recruit-go'), is ? 'Đang soạn hồ sơ…' : 'Soạn hồ sơ');
  }
  $('recruit-close').addEventListener('click', () => dialog.close());
  $('recruit-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    trouble('');
    working(true);
    try {
      const { candidate } = await order('/api/draft', { need: $('need').value });
      $('recruit-form').hidden = true;
      $('recruit-offer').replaceChildren(candidateCard(candidate, {
        title: `${candidate.name}, ${candidate.title}`,
        no: ['Không nhận', openAgain],
        yes: ['Nhận vào làm', async () => {
          try {
            await order('/api/hire', { candidate });
            $('need').value = '';
            dialog.close();
          } catch (error) { openAgain(); trouble(error.message); }
        }],
      }));
    } catch (error) { trouble(error.message); }
    working(false);
  });
  function openAgain() {
    $('recruit-form').hidden = false;
    $('recruit-offer').replaceChildren();
    $('need').focus();
  }

  const get = (id) => staff?.find((p) => p.id === id);
  const label = (p) => (p.title ? `${p.name}, ${p.title}` : p.name);
  const hrDoing = () => team.find((m) => m.doing)?.doing ?? '';

  return {
    storey, get, hrDoing, candidateCard,
    known: () => Boolean(staff),
    update(nextStaff, hr, floors) {
      staff = nextStaff ?? null;
      team = hr?.team ?? [];
      if (!staff) return;
      setText(level, String(hr.floor));
      showTeam();
      showWall(floors);
    },
    inCharge(room) {
      if (!staff) return '';
      if (get(room.staff)) return label(get(room.staff));
      return room.staff === '' ? 'Không ai phụ trách' : 'Chưa có người phụ trách';
    },
    /** The list in the visit panel. HR only chooses for a session that has not started. */
    fillChoices(select, isNew) {
      const choices = [['auto', isNew ? 'Phòng Nhân sự chọn giúp' : 'Chưa có người phụ trách'], ...staff.map((p) => [p.id, label(p)]), ['', 'Không ai, để Claude làm']];
      const shown = JSON.stringify(choices);
      if (select.dataset.shown !== shown) {
        const chosen = select.value;
        select.dataset.shown = shown;
        select.replaceChildren(...choices.map(([value, text]) => Object.assign(el('option', text), { value })));
        if (choices.some(([value]) => value === chosen)) select.value = chosen;
      }
      select.options[0].disabled = !isNew;
    },
  };
}

// ── The director's office on the top floor, and what the director says in the shared chat ──

const COMING_FOR = 60_000; // a room opened just now is not gone, it is not there yet

export function openDirector({ el, setText, people, talkOf, shotsOf, roomOf }) {
  let director = null; // null: an office server from before there was a director

  const parts = { count: el('p.folder'), doing: el('p.doing-now'), name: el('h3'), rooms: el('ul.rooms') };
  const level = el('span.level');
  const desk = el('li', face(), el('div', parts.name, parts.doing));
  const storey = el('section.storey.boss', el('div.core', level, el('div.tenant', el('h2', 'Phòng giám đốc'), parts.count)), el('div.floor', el('ul.hr-team', desk), parts.rooms));
  storey.setAttribute('aria-label', 'Phòng giám đốc');
  $('to-face').replaceWith(face());

  function face() {
    const node = el('div.face');
    node.dataset.paint = seedOf('giam-doc') % PAINTS;
    node.innerHTML = drawFace(seedOf('giam-doc'));
    return node;
  }

  const nameOf = (job) => people.get(job.who)?.name ?? 'Claude';
  const titled = (job) => { const p = people.get(job.who); return p?.title ? `${p.name}, ${p.title}` : nameOf(job); };

  function doingNow(called) {
    const last = director.diary.at(-1);
    if (last && !last.doneAt) return 'Đang đọc tin của bạn và chia việc';
    const calling = director.diary.flatMap((e) => e.jobs.filter((j) => j.calling));
    if (calling.length) return `Đang gọi ${calling.map(nameOf).join(', ')} vào phòng`;
    const next = director.diary.flatMap((e) => e.jobs.filter((j) => j.waiting));
    if (next.length) return `Phần trước xong sẽ gọi ${next.map(nameOf).join(', ')}`;
    if (!called.length) return 'Nhắn ở khung chat, từng người sẽ được gọi vào đây làm việc';
    const working = called.filter((r) => r.state !== 'idle').length;
    return working ? `${working} trong ${called.length} người đang làm việc` : `Cả ${called.length} người đã làm xong`;
  }

  /** Everyone called in who has not gone home yet, in the order they came. */
  const calledIn = () => [...new Set((director?.diary ?? []).flatMap((e) => e.jobs.map((j) => j.room)))].map(roomOf).filter((r) => r && r.state !== 'closed');

  return {
    storey, rooms: parts.rooms, calledIn,
    here: () => Boolean(director),
    busy: () => Boolean(director?.busy),
    update(next, floorNumber) {
      director = next ?? null;
      if (!director) return;
      const called = calledIn();
      storey.dataset.light = called.length ? 'on' : 'off';
      setText(level, String(floorNumber));
      setText(parts.name, `${director.name}, ${director.title.toLowerCase()}`);
      setText(parts.count, called.length ? `${called.length} người đang ở đây` : 'Chưa gọi ai');
      setText(parts.doing, doingNow(called));
      desk.classList.toggle('working', director.busy);
      parts.rooms.hidden = !called.length;
      setText($('to-who'), `${director.name}, ${director.title.toLowerCase()}, chia việc cho từng người`);
    },
    /** The diary as lines of conversation, and the lines in the rooms that only repeat them. */
    said() {
      const items = [];
      const repeats = new Set();
      for (const entry of director?.diary ?? []) {
        let shots;
        for (const job of entry.jobs) {
          const heard = job.room && talkOf(job.room).find((i) => i.who === 'you' && i.at >= entry.at - 2000 && i.text.slice(0, 200) === job.said);
          if (!heard) continue;
          repeats.add(heard);
          if (heard.pictures) shots ??= Array.from({ length: heard.pictures }, (_, i) => `/api/picture/${encodeURIComponent(job.room)}/${heard.where}/${i}`);
        }
        items.push({ who: 'you', at: entry.at, text: entry.text || `(${entry.pictures} ảnh)`, shots: shots ?? shotsOf(entry) });
        if (!entry.doneAt) items.push({ who: 'claude', from: director.name, at: entry.at + 1, text: 'Đang chia việc', thinking: true });
        else if (!entry.jobs.length) items.push({ who: 'claude', from: director.name, at: entry.doneAt, text: entry.reply });
        else {
          const jobs = entry.jobs.map((j) => ({ room: j.room, who: titled(j), work: entry.jobs.length > 1 ? j.work : '', error: j.error ?? '', calling: Boolean(j.calling), waiting: Boolean(j.waiting), coming: Date.now() - entry.doneAt < COMING_FOR }));
          items.push({ who: 'claude', from: director.name, at: entry.doneAt, text: jobs.length > 1 ? `Tôi chia cho ${jobs.length} người:` : 'Việc này tôi giao cho:', jobs });
        }
      }
      return { items, repeats };
    },
  };
}
