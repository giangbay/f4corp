// Pictures for Claude: paste, drop or pick them, see them before they go, look at them large afterwards.
const $ = (id) => document.getElementById(id);
const MOST = 10;
const LONGEST_SIDE = 2000; // more is refused in long conversations, and Claude sees no more in it
const HEAVIEST = 1.5 * 1024 * 1024;
const AS_IS = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

const urlOf = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Any picture this window can show becomes one Claude can read. */
async function readPicture(file) {
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error(`Không đọc được ảnh ${file.name}. Hãy dùng ảnh PNG, JPG, GIF hoặc WebP.`); }
  const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= HEAVIEST && AS_IS.has(file.type)) return urlOf(file);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const pen = canvas.getContext('2d');
  pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const save = (type, quality) => new Promise((done) => canvas.toBlob(done, type, quality));
  const sharp = file.type === 'image/jpeg' ? null : await save('image/png');
  if (sharp && sharp.size <= HEAVIEST) return urlOf(sharp);
  pen.globalCompositeOperation = 'destination-over'; // JPEG has no see-through
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  return urlOf(await save('image/jpeg', 0.85));
}

/** The pictures waiting above the message box, kept per desk like the words typed there. */
export function openPictures({ el, button, usable, changed, fail }) {
  const waiting = new Map(); // desk → data addresses
  let desk = null;
  let reading = 0;
  const of = (where) => waiting.get(where) ?? [];

  function draw() {
    $('pictures').replaceChildren(...of(desk).map((url, i) => {
      const image = Object.assign(el('img'), { src: url, alt: `Ảnh ${i + 1}` });
      const away = button('button', () => { set(desk, of(desk).filter((_, k) => k !== i)); $('message').focus(); });
      away.textContent = '×';
      away.setAttribute('aria-label', `Bỏ ảnh ${i + 1}`);
      return el('li', image, away);
    }));
    changed();
  }
  function set(where, urls) {
    if (urls.length) waiting.set(where, urls); else waiting.delete(where);
    if (where === desk) draw();
  }
  async function add(files) {
    const to = desk;
    const pictures = [...files].filter((f) => f.type.startsWith('image/'));
    if (!usable()) return;
    if (!pictures.length) { fail(new Error('Ở đây chỉ gửi được ảnh.')); return; }
    reading += 1;
    changed();
    for (const file of pictures) {
      try {
        const url = await readPicture(file);
        if (of(to).length >= MOST) { fail(new Error(`Mỗi tin nhắn gửi được tối đa ${MOST} ảnh.`)); break; }
        set(to, [...of(to), url]);
      } catch (error) { fail(error); }
    }
    reading -= 1;
    changed();
  }

  $('add-picture').addEventListener('click', () => $('picture-file').click());
  $('picture-file').addEventListener('change', (event) => { add(event.target.files); event.target.value = ''; $('message').focus(); });
  document.addEventListener('paste', (event) => {
    const { files, types } = event.clipboardData;
    if (!usable() || !files.length || types.includes('text/plain')) return; // copied text sometimes brings a picture of itself
    event.preventDefault();
    add(files);
  });
  // A picture dropped anywhere else would make the window leave the office.
  const carriesFiles = (event) => event.dataTransfer?.types.includes('Files');
  document.addEventListener('dragover', (event) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = usable() ? 'copy' : 'none';
    $('visit').classList.toggle('dropping', usable());
  });
  document.addEventListener('dragleave', (event) => { if (!event.relatedTarget) $('visit').classList.remove('dropping'); });
  document.addEventListener('drop', (event) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    $('visit').classList.remove('dropping');
    add(event.dataTransfer.files);
  });

  $('viewer-close').addEventListener('click', () => $('viewer').close());
  $('viewer').addEventListener('click', (event) => { if (event.target === $('viewer')) $('viewer').close(); });
  $('viewer').addEventListener('close', () => $('viewer').querySelector('img')?.remove());

  return { of, set, reading: () => reading > 0, at(where) { desk = where; draw(); } };
}

/** Pictures inside the conversation. The same element is used again on each redraw, so nothing flickers. */
const shown = new Map(); // address → button
export function showPictures({ el, button }, urls) {
  return el('div.shots', ...urls.map((url, i) => {
    if (!shown.has(url)) {
      const image = Object.assign(el('img'), { src: url, alt: `Ảnh ${i + 1}, bấm để xem lớn` });
      const large = button('button', () => { $('viewer').prepend(Object.assign(el('img'), { src: url, alt: '' })); $('viewer').showModal(); });
      large.append(image);
      shown.set(url, large);
      if (shown.size > 60) shown.delete(shown.keys().next().value);
    }
    return shown.get(url);
  }));
}
