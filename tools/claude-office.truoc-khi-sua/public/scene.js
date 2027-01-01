// The person at the desk. Static drawings only: no session text ever goes through here.

const HAIR = ['#2b2320', '#4a3226', '#1d2430', '#6b4a2f', '#3a2a3d', '#23302b'];
const SKIN = ['#e9b98f', '#d99f74', '#f0c8a4', '#c98c62', '#e3ae86', '#d7a07a'];

const HAIRCUTS = [
  '<path d="M78 48c0-17 9-25 22-25s22 8 22 25c-3-8-7-12-13-13-9 3-20 3-25 0-3 3-5 7-6 13z"/>',
  '<path d="M76 66c-3-28 6-43 24-43s27 15 24 43c-4 3-7 2-8-2 1-12-1-20-6-26-8 5-16 6-24 6-2 6-2 12-2 20-1 4-4 5-8 2z"/>',
  '<path d="M79 46c-1-14 8-22 21-22s22 8 21 22c-2-5-5-8-9-9H88c-4 1-7 4-9 9z"/><circle cx="100" cy="21" r="8"/>',
];

const desk = `
  <path d="M22 104h156v9H22z" fill="#8a5f3c"/>
  <path d="M22 113h156v3H22z" fill="#6d4a2e"/>
  <path d="M32 116h8v44h-8zM160 116h8v44h-8z" fill="#6d4a2e"/>`;

const laptop = `
  <path d="M71 76h58a3 3 0 0 1 3 3v22H68V79a3 3 0 0 1 3-3z" fill="#cfd8d6"/>
  <circle cx="100" cy="89" r="3.5" fill="#93a19f"/>
  <path d="M62 101h76v4H62z" fill="#aab6b4"/>`;

const closedLaptop = '<path d="M66 99h52v5H66z" fill="#aab6b4"/>';

const cup = `
  <path d="M142 92h13v12h-13z" fill="#f4f7f4"/>
  <path d="M155 95c5 0 5 6 0 6" fill="none" stroke="#f4f7f4" stroke-width="2.5"/>`;

function person(seed, face) {
  const skin = SKIN[(seed * 5) % SKIN.length];
  return `
    <path d="M66 112c0-26 12-38 34-38s34 12 34 38z" class="shirt"/>
    <path d="M92 64h16v13c-4 5-12 5-16 0z" fill="${skin}"/>
    <ellipse cx="100" cy="48" rx="19" ry="21" fill="${skin}"/>
    <g fill="${HAIR[seed % HAIR.length]}">${HAIRCUTS[seed % HAIRCUTS.length]}</g>
    ${face}`;
}

const eyes = (y) => `<g fill="#1c2329"><circle cx="92.5" cy="${y}" r="2"/><circle cx="107.5" cy="${y}" r="2"/></g>`;
const mouth = (d) => `<path d="${d}" fill="none" stroke="#7a3f33" stroke-width="2" stroke-linecap="round"/>`;
const arm = (d) => `<path d="${d}" fill="none" class="sleeve" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`;
const hand = (x, y, seed) => `<circle cx="${x}" cy="${y}" r="6.5" fill="${SKIN[(seed * 5) % SKIN.length]}"/>`;

const chair = '<path d="M74 70h52a8 8 0 0 1 8 8v30H66V78a8 8 0 0 1 8-8z" fill="#4b5a63"/><path d="M96 108h8v44h-8zM80 152h40v6H80z" fill="#3c4a53"/>';

const SCENES = {
  busy: (s) => `${person(s, eyes(52) + mouth('M96 59h8'))}${laptop}
    <g class="tap">${arm('M72 92c-8 6-10 8-3 9')}${hand(74, 101, s)}</g>
    <g class="tap late">${arm('M128 92c8 6 10 8 3 9')}${hand(126, 101, s)}</g>${desk}`,
  idle: (s) => `${person(s, eyes(48) + mouth('M94 57c3 4 9 4 12 0'))}${closedLaptop}
    ${arm('M72 92c-9 7-9 9-2 9')}${hand(76, 100, s)}${desk}${cup}
    ${arm('M128 92c7 5 9 7 9 8')}${hand(141, 99, s)}`,
  waiting: (s) => `${person(s, eyes(47) + mouth('M97 58a3 3 0 0 0 6 0 3 3 0 0 0-6 0'))}${laptop}
    ${arm('M72 92c-8 6-10 8-3 9')}${hand(74, 101, s)}
    ${arm('M128 90c14-6 20-22 20-44')}${hand(148, 38, s)}${desk}`,
  closed: () => `${chair}${desk}${closedLaptop}`,
};

export function drawScene(state, seed) {
  return `<svg viewBox="18 8 164 152" aria-hidden="true" focusable="false">${SCENES[state](seed)}</svg>`;
}
