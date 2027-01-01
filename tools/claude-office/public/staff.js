// Who is in charge where: the HR floor, the staff wall, the list to choose from, and taking on someone new.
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
    recruit: openRecruiting,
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
