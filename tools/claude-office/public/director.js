// The director's office on the top floor: the director, and everyone called in to work.
import { drawFace } from '/scene.js';
import { seedOf } from '/staff.js';

const PAINTS = 6;

export function openDirector({ el, setText }) {
  const face = el('div.face');
  const [name, now, count, empty] = [el('h3'), el('p.doing-now'), el('p.folder'), el('p.empty', 'Chưa gọi ai vào. Nhắn việc ở khung bên phải, giám đốc sẽ chia cho từng người.')];
  const desk = el('li', face, el('div', name, now));
  const rooms = el('ul.rooms');
  const storey = el('section.storey.boss',
    el('div.core', el('span.level', 'GĐ'), el('div.tenant', el('h2', 'Phòng Giám đốc'), count)),
    el('div.floor', el('ul.hr-team', desk), rooms, empty));
  storey.setAttribute('aria-label', 'Phòng Giám đốc');

  return {
    storey, rooms,
    update(director, called) {
      if (!face.firstChild) {
        face.dataset.paint = seedOf(director.id) % PAINTS;
        face.innerHTML = drawFace(seedOf(director.id));
      }
      setText(name, `${director.name}, ${director.title.toLowerCase()}`);
      setText(now, director.doing || director.next || 'Nhận mọi tin nhắn, chia việc cho từng người');
      desk.classList.toggle('working', Boolean(director.doing));
      setText(count, called.length ? `${called.length} người trong phòng` : '');
      rooms.hidden = !called.length;
      empty.hidden = called.length > 0;
      storey.dataset.light = called.length ? 'on' : 'off';
    },
  };
}
