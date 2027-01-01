// Everything drawn: the person at the sit-stand desk, the furniture, the roof garden and the small signs.
// Static drawings only: no session text ever goes through here.

export const HAIR = ['#2b2320', '#4a3226', '#1d2430', '#6b4a2f', '#3a2a3d', '#23302b'];
export const SKIN = ['#e9b98f', '#d99f74', '#f0c8a4', '#c98c62', '#e3ae86', '#d7a07a'];

const HAIRCUTS = [
  '<path d="M106 72c0-17 9-25 22-25s22 8 22 25c-3-8-7-12-13-13-9 3-20 3-25 0-3 3-5 7-6 13z"/>',
  '<path d="M104 90c-3-28 6-43 24-43s27 15 24 43c-4 3-7 2-8-2 1-12-1-20-6-26-8 5-16 6-24 6-2 6-2 12-2 20-1 4-4 5-8 2z"/>',
  '<path d="M107 70c-1-14 8-22 21-22s22 8 21 22c-2-5-5-8-9-9h-24c-4 1-7 4-9 9z"/><circle cx="128" cy="45" r="8"/>',
];

const skinOf = (seed) => SKIN[(seed * 5) % SKIN.length];
const eyes = (y) => `<g fill="#1c2329"><circle cx="120.5" cy="${y}" r="2"/><circle cx="135.5" cy="${y}" r="2"/></g>`;
const mouth = (d) => `<path d="${d}" fill="none" stroke="#7a3f33" stroke-width="2" stroke-linecap="round"/>`;
const arm = (d) => `<path d="${d}" fill="none" class="sleeve" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`;
const hand = (x, y, seed) => `<circle cx="${x}" cy="${y}" r="6.5" fill="${skinOf(seed)}"/>`;

const headphones = `
  <path d="M106 73c0-32 44-32 44 0" fill="none" stroke="#1f262b" stroke-width="4"/>
  <rect x="101" y="67" width="9" height="16" rx="4" fill="#1f262b"/><rect x="146" y="67" width="9" height="16" rx="4" fill="#1f262b"/>`;

const person = (seed, face, extra = '') => `
  <path d="M94 138c0-28 12-40 34-40s34 12 34 40z" class="shirt"/>
  <path d="M119 98c3 8 15 8 18 0l3 2c-4 11-20 11-24 0z" class="collar"/>
  <path d="M120 88h16v11c-4 5-12 5-16 0z" fill="${skinOf(seed)}"/>
  <ellipse cx="128" cy="72" rx="19" ry="21" fill="${skinOf(seed)}"/>
  <g fill="${HAIR[seed % HAIR.length]}">${HAIRCUTS[seed % HAIRCUTS.length]}</g>
  ${face}${extra}`;

// Mesh chair with a headrest, five-star base.
const chair = `
  <rect x="110" y="56" width="36" height="13" rx="6" fill="#2c353b"/><path d="M125 66h6v14h-6z" fill="#2c353b"/>
  <rect x="93" y="78" width="70" height="66" rx="18" fill="#39444b"/>
  <path d="M125 144h6v22h-6z" fill="#2c353b"/><path d="M104 172l24-9 24 9" fill="none" stroke="#2c353b" stroke-width="5" stroke-linecap="round"/>
  <g fill="#14191c"><circle cx="103" cy="174" r="3.5"/><circle cx="153" cy="174" r="3.5"/><circle cx="128" cy="174" r="3.5"/></g>`;

const legs = (top) => `
  <path d="M108 ${top}h17v${166 - top}h-13zM131 ${top}h17l-4 ${166 - top}h-13z" fill="#33414c"/>
  <path d="M105 176c0-8 6-11 20-11v11zM131 176v-11c14 0 20 3 20 11z" fill="#eef2f0"/>`;

/** Sit-stand desk: it rises when Claude stands up to call you. */
const desk = (top) => `
  <path d="M70 ${top + 8}h9v${170 - top - 8}h-9zM181 ${top + 8}h9v${170 - top - 8}h-9z" fill="#2c353b"/>
  <path d="M58 170h33a3 3 0 0 1 3 3v3H55v-3a3 3 0 0 1 3-3zM169 170h33a3 3 0 0 1 3 3v3h-39v-3a3 3 0 0 1 3-3z" fill="#2c353b"/>
  <rect x="42" y="${top}" width="176" height="8" rx="3" fill="#d3a876"/><path d="M42 ${top + 5}h176a3 3 0 0 1-3 3H45a3 3 0 0 1-3-3z" fill="#a97c4e"/>`;

const laptop = (top) => `
  <path d="M101 ${top - 28}h54a4 4 0 0 1 4 4v23H97v-23a4 4 0 0 1 4-4z" fill="#c9d1d2"/><circle cx="128" cy="${top - 14}" r="3.5" class="glowing"/>
  <rect x="91" y="${top - 3}" width="74" height="3.5" rx="1.7" fill="#a5b0b2"/>`;
const closedLaptop = (top) => `<rect x="96" y="${top - 5}" width="54" height="5" rx="2" fill="#a5b0b2"/>`;
const mug = (x, top) => `
  <path d="M${x} ${top - 14}h14v11a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3z" fill="#fff"/><path d="M${x + 14} ${top - 11}c6 0 6 7 0 7" fill="none" stroke="#fff" stroke-width="2.5"/>
  <g class="steam" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M${x + 4} ${top - 19}c-3-4 3-6 0-10"/><path d="M${x + 10} ${top - 19}c-3-4 3-6 0-10"/></g>`;

const arcLamp = `
  <ellipse cx="25" cy="175" rx="16" ry="3" fill="#1f262b"/>
  <path d="M25 174V66C25 30 68 24 76 50" fill="none" stroke="#1f262b" stroke-width="3"/>
  <path d="M58 62h36l22 76H36z" class="beam"/>
  <path d="M59 63a17 15 0 0 1 34 0z" fill="#1f262b"/><path d="M63 63h26v2.5H63z" class="bulb"/>`;

const leaf = (angle, length, fill) => `
  <g transform="rotate(${angle} 255 152)"><path d="M255 152V${152 - length}" stroke="#466b4c" stroke-width="2"/>
  <path d="M255 ${152 - length - 22}c11 9 11 24 0 32-11-8-11-23 0-32z" fill="${fill}"/></g>`;
const PLANTS = [
  [[-58, 26], [-34, 44], [-10, 56], [16, 50], [40, 38], [62, 24]].map(([a, l], i) => leaf(a, l, i % 2 ? '#5d8f63' : '#477a50')).join(''),
  `<g fill="#4c8056"><path d="M247 154l-9-62 15 60zM253 154l0-78 7 78zM259 154l13-66-5 66z"/></g>
   <g fill="#85b07a"><path d="M250 154l-4-70 9 70zM257 154l8-74 0 74z"/></g>`,
];
const plant = (seed) => `<g class="plant">${PLANTS[seed % PLANTS.length]}<path d="M238 150h34l-4 26h-26z" fill="#f3f5f4"/><path d="M238 150h34l-1 5h-32z" fill="#d5dcda"/></g>`;

const SCENES = {
  busy: (s) => `${chair}${legs(140)}${person(s, eyes(76) + mouth('M124 83h8'), headphones)}
    ${desk(130)}${laptop(130)}
    <g class="tap">${arm('M100 116c-8 7-10 9-4 11')}${hand(101, 127, s)}</g>
    <g class="tap late">${arm('M156 116c8 7 10 9 4 11')}${hand(155, 127, s)}</g>${mug(190, 130)}`,
  idle: (s) => `${chair}${legs(140)}${person(s, eyes(72) + mouth('M122 81c3 4 9 4 12 0'))}
    ${desk(130)}${closedLaptop(130)}
    ${arm('M100 116c-9 7-9 9-2 11')}${hand(103, 126, s)}
    ${mug(174, 130)}${arm('M156 116c8 5 12 7 14 8')}${hand(173, 124, s)}`,
  waiting: (s) => `${legs(130)}<g transform="translate(0 -14)">${person(s, eyes(71) + mouth('M125 82a3 3 0 0 0 6 0 3 3 0 0 0-6 0'))}</g>
    ${desk(112)}${laptop(112)}
    ${arm('M100 102c-8 5-10 7-4 7')}${hand(101, 108, s)}
    <g class="wave">${arm('M156 102c14-6 22-22 21-44')}${hand(177, 50, s)}</g>`,
};

export const drawScene = (state, seed) =>
  `<svg viewBox="0 0 290 178" aria-hidden="true" focusable="false">${arcLamp}${plant(seed)}${SCENES[state](seed)}</svg>`;

export const drawFace = (seed) =>
  `<svg viewBox="92 40 72 72" aria-hidden="true" focusable="false">${person(seed, eyes(72) + mouth('M122 81c3 4 9 4 12 0'))}</svg>`;

// ── Signs ───────────────────────────────────────────────────────────────────

const SIGNS = {
  read: '<path d="M2 3.5h4.2c1 0 1.8.7 1.8 1.6 0-.9.8-1.6 1.8-1.6H14v9H9.8c-1 0-1.8.4-1.8 1 0-.6-.8-1-1.8-1H2zM8 5v8"/>',
  edit: '<path d="M3 13l.7-3L11 2.7l2.3 2.3L6 12.3zM9.5 4.2l2.3 2.3"/>',
  run: '<path d="M2.5 4l4 4-4 4M8 12.5h5.5"/>',
  other: '<circle cx="8" cy="8" r="5.7"/><path d="M2.3 8h11.4M8 2.3c-4 3.6-4 7.8 0 11.4 4-3.6 4-7.8 0-11.4z"/>',
  ask: '<path d="M5.4 6c0-1.7 1.1-2.8 2.7-2.8S10.7 4.2 10.7 5.7c0 2-2.7 2.1-2.7 4.1"/><path d="M8 12.8v.1"/>',
  think: '<path d="M3.2 8h.1M8 8h.1M12.8 8h.1"/>',
  done: '<path d="M3 8.5l3.3 3.3L13 4.8"/>',
  you: '<circle cx="8" cy="5" r="2.7"/><path d="M2.8 13.5c.5-3.3 2.5-4.7 5.2-4.7s4.7 1.4 5.2 4.7"/>',
  claude: '<path d="M2.5 3h11v7.5H8L4.8 13.3v-2.8H2.5z"/>',
  note: '<rect x="4" y="4" width="8" height="8" rx="1"/>',
};
export const drawSign = (kind) => `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">${SIGNS[kind] ?? SIGNS.other}</svg>`;

// ── Roof garden ─────────────────────────────────────────────────────────────

const tree = (x, size, fill) => `<path d="M${x} 60V${60 - size * 0.7}" stroke="#5c4a3a" stroke-width="3"/><ellipse cx="${x}" cy="${56 - size * 0.8}" rx="${size * 0.42}" ry="${size * 0.5}" fill="${fill}"/>`;
const panel = (x) => `<path d="M${x} 56l14-20h34l-14 20z" fill="#24435c"/><path d="M${x + 11} 56l14-20M${x + 23} 56l14-20M${x + 7} 46h34" stroke="#6f93ac" stroke-width="1"/><path d="M${x + 10} 56v4M${x + 26} 56v4" stroke="#2c353b" stroke-width="2"/>`;
export const drawRoof = () => `
  <svg viewBox="0 0 560 60" preserveAspectRatio="xMinYMax meet">
    ${tree(30, 40, '#4d7f58')}${tree(58, 28, '#6a9c6d')}${tree(84, 42, '#3f6e4b')}
    ${panel(128)}${panel(180)}${panel(232)}
    <path d="M308 60V32h56v28M300 32h72" stroke="#2c353b" stroke-width="3" fill="none"/><path d="M302 32c8 9 14 9 20 0 6 9 14 9 20 0 6 9 14 9 20 0" fill="none" stroke="#ffd98a" stroke-width="2"/>
    <path d="M318 60v-9h36v9M326 51v-5h20v5" fill="none" stroke="#b98850" stroke-width="3"/>
    ${tree(404, 34, '#6a9c6d')}${tree(430, 42, '#4d7f58')}
  </svg>`;
