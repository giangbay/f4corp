// Everything solid in the 3D office: furniture, people, the city outside, and what the wall displays show.
// A whole floor is melted into three meshes (solid, glass, light), so it costs the graphics card three draws however much stands there.
import * as THREE from '/three.js';
import { HAIR, SKIN } from '/scene.js';

const GRAPHITE = '#2c353b';
const DARK = '#1f262b';
const OAK = '#d3a876';
const OAK_2 = '#a97c4e';
const PLASTER = '#f0f3f0';
const LEAVES = ['#477a50', '#5d8f63', '#3f6e4b'];
const SHIRTS = [['#b7603c', '#8f4527'], ['#2f6f8f', '#20526c'], ['#d08a2d', '#a76a19'], ['#4f7f5a', '#37603f'], ['#6a5fa8', '#4d4487'], ['#b04a63', '#87334a']];
const WALLS = ['#5f8a64', '#c99f6f', '#7f97a6', '#d9c7b0', '#c5cecb', '#a9cfcb']; // moss, oak, felt, clay, concrete, fluted glass
const RUGS = ['#cfdccb', '#e6d3b8', '#c7d3da', '#dccfbd', '#d3d0e2', '#e4cdd1'];

const SHAPES = { box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.SphereGeometry(1, 14, 10), panel: new THREE.PlaneGeometry(1, 1) };
const tubes = new Map(); // radius ratio → shape
function tubeShape(ratio) {
  if (!tubes.has(ratio)) tubes.set(ratio, new THREE.CylinderGeometry(ratio, 1, 1, 14));
  return tubes.get(ratio);
}

/** Many shapes, one mesh. Colours travel with the corners. */
class Pile {
  constructor() { this.points = []; this.normals = []; this.colours = []; this.index = []; this.frame = new THREE.Matrix4(); }

  at({ x, z, yaw = 0 }) { this.frame.makeRotationY(yaw).setPosition(x, 0, z); return this; }

  add(shape, [x, y, z], [w, h, d], colour, tilt) {
    const own = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(tilt ?? [0, 0, 0]))), new THREE.Vector3(w, h, d));
    const matrix = this.frame.clone().multiply(own);
    const turned = new THREE.Matrix3().getNormalMatrix(matrix);
    const first = this.points.length / 3;
    const { position, normal } = shape.attributes;
    const [v, c] = [new THREE.Vector3(), new THREE.Color(colour)];
    for (let i = 0; i < position.count; i += 1) {
      this.points.push(...v.fromBufferAttribute(position, i).applyMatrix4(matrix));
      this.normals.push(...v.fromBufferAttribute(normal, i).applyMatrix3(turned).normalize());
      this.colours.push(c.r, c.g, c.b);
    }
    for (const i of shape.index.array) this.index.push(first + i);
    return this;
  }

  /** y is where it stands, not its middle. */
  box(x, y, z, w, h, d, colour, tilt) { return this.add(SHAPES.box, [x, y + h / 2, z], [w, h, d], colour, tilt); }
  tube(x, y, z, r, h, colour, top = r) { return this.add(tubeShape(Math.round((top / r) * 100) / 100), [x, y + h / 2, z], [r, h, r], colour); }
  ball(x, y, z, rx, ry, rz, colour) { return this.add(SHAPES.ball, [x, y, z], [rx, ry, rz], colour); }
  /** Seen from the front only, so a camera behind a wall looks straight through it. */
  panel(x, y, z, w, h, colour) { return this.add(SHAPES.panel, [x, y + h / 2, z], [w, h, 1], colour); }

  geometry() {
    const made = new THREE.BufferGeometry();
    made.setAttribute('position', new THREE.Float32BufferAttribute(this.points, 3));
    made.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    made.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    made.setIndex(this.index);
    return made;
  }
}

export const MATTER = {
  solid: new THREE.MeshLambertMaterial({ vertexColors: true }),
  glass: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false }),
  light: new THREE.MeshBasicMaterial({ vertexColors: true }),
};

// ── Furniture ───────────────────────────────────────────────────────────────

const GLASS_HIGH = 2.5;
const some = (item) => Math.abs(Math.round(item.x * 7 + item.z * 13)); // the same plant always looks the same

const DRAW = {
  glass({ solid, glass }, { size: [length] }) {
    glass.box(0, 0.08, 0, length, GLASS_HIGH - 0.12, 0.04, '#bfe3e0');
    solid.box(0, 0, 0, length, 0.08, 0.1, GRAPHITE).box(0, GLASS_HIGH, 0, length, 0.06, 0.1, GRAPHITE);
    for (const side of [-1, 1]) solid.box((side * length) / 2, 0, 0, 0.07, GLASS_HIGH, 0.1, GRAPHITE);
  },
  lift({ solid, light }) {
    solid.box(0, 0, 0, 3, 0.04, 2.4, '#48545b');
    for (const [x, z] of [[-1.45, -1.15], [1.45, -1.15], [-1.45, 1.15], [1.45, 1.15]]) solid.box(x, 0, z, 0.12, 2.7, 0.12, DARK);
    light.box(0, 0.04, 0.95, 2.5, 0.02, 0.06, '#7fe6cb').box(0, 2.62, 1.15, 2.8, 0.08, 0.1, '#7fe6cb').box(0, 2.76, 1.15, 0.5, 0.18, 0.04, '#7fe6cb');
  },
  runner({ solid }, { wide, deep }) { solid.box(0, 0.005, 0, wide, 0.012, deep, '#6b7c86').box(0, 0.007, 0, wide, 0.012, deep - 0.3, '#7d8e97'); },
  rug({ solid }, { paint, wide, deep }) { solid.box(0, 0.006, 0, wide, 0.02, deep, RUGS[paint]); },
  wall({ solid }, { paint, wide }) {
    solid.panel(0, 0, 0, wide, 2.8, WALLS[paint]);
    if (paint === 1) for (let x = -wide / 2 + 0.1; x < wide / 2; x += 0.22) solid.box(x, 0, 0.03, 0.1, 2.8, 0.05, OAK_2);
    if (paint === 0) for (let i = 0; i < 26; i += 1) solid.ball(((i * 1.37) % wide) - wide / 2, 0.2 + ((i * 0.83) % 2.4), 0.02, 0.24, 0.2, 0.07, LEAVES[i % 3]);
    if (paint === 5) for (let x = -wide / 2 + 0.12; x < wide / 2; x += 0.24) solid.tube(x, 0, 0.02, 0.09, 2.8, '#c6e4e0');
    if (paint === 2) for (let i = 0; i < 8; i += 1) solid.box(-3 + i * 0.86, 0.5 + (i % 2), 0.02, 0.8, 0.8, 0.04, i % 3 ? '#92a8b5' : '#a9bcc6');
  },
  desk({ solid, light }, { shut }) {
    solid.box(0, 0.72, 0, 1.9, 0.05, 0.85, OAK).box(0, 0.7, 0, 1.86, 0.02, 0.81, OAK_2);
    for (const x of [-0.78, 0.78]) solid.box(x, 0.03, 0, 0.07, 0.68, 0.07, GRAPHITE).box(x, 0, 0, 0.09, 0.04, 0.72, GRAPHITE);
    if (shut) solid.box(0, 0.77, -0.1, 0.5, 0.025, 0.34, '#a5b0b2');
    else {
      solid.box(0, 0.77, -0.16, 0.52, 0.02, 0.34, '#a5b0b2').box(0, 0.78, 0.06, 0.52, 0.34, 0.02, '#c9d1d2', [0.2, 0, 0]);
      light.box(0, 0.94, 0.095, 0.07, 0.07, 0.01, '#d9fff3', [0.2, 0, 0]);
    }
    solid.tube(0.6, 0.77, 0.05, 0.045, 0.1, '#ffffff').tube(0.6, 0.865, 0.05, 0.036, 0.008, '#5b3a22');
    solid.box(-0.62, 0.77, 0, 0.24, 0.03, 0.32, '#2f6f8f').box(-0.6, 0.8, 0.01, 0.22, 0.025, 0.3, '#f4f7f5');
  },
  bossdesk({ solid, light }) {
    solid.box(0, 0.72, 0, 3.2, 0.09, 1.1, '#8a5f3a').box(0, 0, 0.38, 2.9, 0.72, 0.06, '#74502f');
    for (const x of [-1.35, 1.35]) solid.box(x, 0, 0, 0.42, 0.72, 0.9, '#74502f');
    solid.box(-0.2, 0.81, 0.06, 0.62, 0.38, 0.03, '#c9d1d2', [0.15, 0, 0]).box(-0.2, 0.81, -0.2, 0.62, 0.02, 0.4, '#a5b0b2');
    light.box(0.75, 0.81, 0.36, 0.72, 0.16, 0.03, '#ffd98a');
    solid.tube(1.25, 0.81, 0, 0.05, 0.11, '#ffffff').tube(-1.25, 0.81, 0.1, 0.1, 0.03, DARK).tube(-1.25, 0.84, 0.1, 0.015, 0.4, DARK);
    light.ball(-1.25, 1.28, 0.1, 0.13, 0.09, 0.13, '#fff1c4');
  },
  chair({ solid }, { boss }) {
    const [seat, back] = boss ? ['#4a3226', 0.95] : ['#39444b', 0.62];
    solid.box(0, 0.43, 0, 0.52, 0.08, 0.5, seat).box(0, 0.56, -0.27, 0.5, back, 0.08, seat).tube(0, 0.08, 0, 0.035, 0.36, DARK);
    for (let i = 0; i < 5; i += 1) solid.box(Math.sin(i * 1.257) * 0.14, 0.03, Math.cos(i * 1.257) * 0.14, 0.05, 0.05, 0.3, DARK, [0, i * 1.257, 0]);
  },
  sofa({ solid }, { paint = 1 }) {
    const [main, deep] = SHIRTS[paint];
    solid.box(0, 0.12, 0, 2.2, 0.28, 0.9, deep).box(0, 0.12, -0.34, 2.2, 0.72, 0.22, main);
    for (const x of [-0.46, 0.46]) solid.box(x, 0.4, 0.08, 0.86, 0.12, 0.68, main);
    for (const x of [-1.02, 1.02]) solid.box(x, 0.12, 0, 0.18, 0.48, 0.9, main);
    solid.box(-0.7, 0.5, -0.12, 0.36, 0.34, 0.12, '#f4e3c3', [-0.3, 0.2, 0]);
  },
  table({ solid }) { solid.box(0, 0.36, 0, 1.1, 0.05, 0.6, OAK); for (const x of [-0.42, 0.42]) solid.box(x, 0, 0, 0.05, 0.36, 0.45, GRAPHITE); solid.box(0.2, 0.41, 0, 0.3, 0.02, 0.22, '#b7603c').tube(-0.25, 0.41, 0.05, 0.04, 0.09, '#ffffff'); },
  hightable({ solid }) { solid.tube(0, 0, 0, 0.26, 0.03, DARK).tube(0, 0.03, 0, 0.035, 1, DARK).tube(0, 1.02, 0, 0.42, 0.045, OAK).tube(0.12, 1.065, 0.1, 0.04, 0.09, '#ffffff').tube(-0.15, 1.065, -0.05, 0.04, 0.09, '#d08a2d'); },
  shelf({ solid }, item) {
    solid.box(0, 0, -0.17, 1.8, 1.7, 0.04, OAK_2);
    for (let i = 0; i < 4; i += 1) solid.box(0, i * 0.55, 0, 1.8, 0.05, 0.36, OAK);
    for (const x of [-0.88, 0.88]) solid.box(x, 0, 0, 0.05, 1.7, 0.36, OAK);
    for (let i = 0; i < 21; i += 1) {
      if ((i * 5 + some(item)) % 7 === 0) continue;
      solid.box(-0.74 + (i % 7) * 0.24, 0.05 + Math.floor(i / 7) * 0.55, 0, 0.09, 0.28 + ((i * 3) % 4) * 0.04, 0.22, [...SHIRTS.flat(), '#f4f7f5'][(i * 5 + some(item)) % 13]);
    }
  },
  counter({ solid, light }) {
    solid.box(0, 0, 0, 3.2, 0.9, 0.7, PLASTER).box(0, 0.9, 0, 3.26, 0.06, 0.74, OAK);
    solid.box(-0.9, 0.96, -0.05, 0.5, 0.42, 0.4, DARK).box(-0.9, 1.2, 0.18, 0.36, 0.06, 0.12, '#a5b0b2');
    light.box(-0.75, 1.3, 0.155, 0.05, 0.03, 0.01, '#ff7a55');
    for (let i = 0; i < 4; i += 1) solid.tube(0.2 + i * 0.17, 0.96, 0, 0.05, 0.1, i % 2 ? '#ffffff' : '#b7603c');
    solid.tube(1.2, 0.96, 0, 0.13, 0.12, OAK_2, 0.17).ball(1.16, 1.1, 0, 0.07, 0.07, 0.07, '#d9483b').ball(1.26, 1.1, 0.04, 0.07, 0.07, 0.07, '#e8b23a');
  },
  fridge({ solid }) { solid.box(0, 0, 0, 0.8, 1.9, 0.7, '#dfe5e3').box(0, 1.2, 0.36, 0.78, 0.02, 0.01, '#8b979c').box(-0.32, 1.32, 0.38, 0.03, 0.4, 0.04, '#8b979c').box(-0.32, 0.6, 0.38, 0.03, 0.5, 0.04, '#8b979c'); },
  pingpong({ solid }) {
    solid.box(0, 0.72, 0, 2.7, 0.05, 1.5, '#20526c').box(0, 0.771, 0, 2.7, 0.004, 0.03, '#ffffff').box(0, 0.77, 0, 0.02, 0.15, 1.6, '#eef3f1');
    for (const [x, z] of [[-1.1, -0.6], [-1.1, 0.6], [1.1, -0.6], [1.1, 0.6]]) solid.box(x, 0, z, 0.06, 0.72, 0.06, DARK);
    solid.tube(0.8, 0.775, 0.3, 0.09, 0.02, '#d9483b').box(0.93, 0.775, 0.3, 0.12, 0.02, 0.03, OAK).ball(-0.5, 0.79, -0.2, 0.02, 0.02, 0.02, '#ffffff');
  },
  plant({ solid }, item) {
    const size = item.big ? 1.7 : 1;
    solid.tube(0, 0, 0, 0.17 * size, 0.34 * size, PLASTER, 0.22 * size).tube(0, 0.33 * size, 0, 0.19 * size, 0.02, '#4a3226');
    for (let i = 0; i < 9; i += 1) {
      const angle = i * 2.4 + some(item);
      const out = (0.12 + (i % 3) * 0.09) * size;
      solid.ball(Math.sin(angle) * out, (0.62 + ((i * 0.37) % 0.55)) * size, Math.cos(angle) * out, 0.13 * size, 0.19 * size, 0.13 * size, LEAVES[i % 3]);
    }
  },
  planter({ solid }) { solid.box(0, 0, 0, 2.4, 0.45, 0.5, OAK_2); for (let i = 0; i < 12; i += 1) solid.ball(-1.08 + i * 0.196, 0.6 + ((i * 0.31) % 0.3), ((i % 3) - 1) * 0.09, 0.17, 0.26, 0.17, LEAVES[i % 3]); },
  lamp({ solid, light }) { solid.tube(0, 0, 0, 0.16, 0.03, DARK).tube(0, 0.03, 0, 0.018, 1.5, DARK); light.tube(0, 1.5, 0, 0.2, 0.26, '#ffe7b0', 0.13); },
  kiosk({ solid, light }) { solid.box(0, 0, 0, 0.6, 0.05, 0.4, DARK).box(0, 0.05, 0, 0.12, 0.8, 0.08, DARK).box(0, 0.8, 0, 0.8, 0.62, 0.07, DARK, [-0.18, 0, 0]); light.box(0, 0.83, 0.045, 0.72, 0.54, 0.01, '#2fd0a5', [-0.18, 0, 0]).box(0, 1.08, 0.06, 0.26, 0.05, 0.01, '#ffffff', [-0.18, 0, 0]).box(0, 0.975, 0.07, 0.05, 0.26, 0.01, '#ffffff', [-0.18, 0, 0]); },
  stand({ solid }, { size: [wide] }) { solid.box(0, 0.75, -0.02, wide, 1.62, 0.07, DARK); for (const x of [-0.9, 0.9]) solid.box(x, 0, -0.02, 0.07, 0.78, 0.07, DARK).box(x, 0, 0, 0.08, 0.04, 0.6, DARK); },
  crate({ solid }, item) { const h = 0.55 + (some(item) % 3) * 0.18; solid.box(0, 0, 0, 0.9, h, 0.9, '#c69c6d', [0, some(item) % 2 ? 0.2 : -0.12, 0]).box(0, h, 0, 0.14, 0.01, 0.9, '#e6d3b8', [0, some(item) % 2 ? 0.2 : -0.12, 0]); },
  sign() {},
};

/** @returns the meshes for a floor: everything on it, melted together */
export function furnish(plan, deep) {
  const piles = { solid: new Pile(), glass: new Pile(), light: new Pile() };
  for (const item of plan.items) {
    for (const pile of Object.values(piles)) pile.at(item);
    DRAW[item.type](piles, item);
  }
  // The outer walls: glass from floor to ceiling, so the city is always there. Seen from inside only: a camera outside looks straight in.
  const { solid, glass } = piles;
  for (const [x, z, long, yaw] of [[plan.w / 2, -deep, plan.w, 0], [plan.w / 2, deep, plan.w, Math.PI], [0, 0, deep * 2, Math.PI / 2], [plan.w, 0, deep * 2, -Math.PI / 2]]) {
    solid.at({ x, z, yaw });
    glass.at({ x, z, yaw });
    glass.panel(0, 0, 0, long, 3, '#a8d4e6');
    solid.panel(0, 0, 0.02, long, 0.14, GRAPHITE).panel(0, 2.94, 0.02, long, 0.12, GRAPHITE);
    for (let at = -long / 2; at <= long / 2 + 0.01; at += long / Math.round(long / 3.5)) solid.panel(at, 0, 0.02, 0.09, 3, GRAPHITE);
  }
  solid.at({ x: plan.w / 2, z: 0 }).box(0, -0.4, 0, plan.w + 0.3, 0.39, deep * 2 + 0.3, '#c3cdc9');
  return Object.entries(piles).map(([kind, pile]) => {
    const mesh = new THREE.Mesh(pile.geometry(), MATTER[kind]);
    mesh.castShadow = mesh.receiveShadow = kind === 'solid';
    if (kind === 'glass') mesh.renderOrder = 2;
    return mesh;
  });
}

// ── People ──────────────────────────────────────────────────────────────────

const TROUSERS = '#33414c';
const bodies = new Map(); // look → shapes, shared by everybody who looks the same
function shapesFor(seed, paint, you) {
  const key = `${seed} ${paint} ${you}`;
  if (bodies.has(key)) return bodies.get(key);
  const skin = SKIN[(seed * 5) % SKIN.length];
  const hair = HAIR[seed % HAIR.length];
  const [shirt, sleeve] = you ? ['#e8b23a', '#c08a1c'] : SHIRTS[paint];
  const top = new Pile();
  top.tube(0, 0.76, 0, 0.17, 0.46, shirt, 0.205).ball(0, 1.22, 0, 0.235, 0.12, 0.17, shirt).ball(0, 0.8, 0, 0.175, 0.1, 0.16, TROUSERS);
  top.tube(0, 1.28, 0, 0.1, 0.05, sleeve).tube(0, 1.3, 0, 0.07, 0.1, skin);
  top.ball(0, 1.56, 0, 0.21, 0.23, 0.205, skin).ball(0.205, 1.55, 0, 0.03, 0.05, 0.04, skin).ball(-0.205, 1.55, 0, 0.03, 0.05, 0.04, skin);
  for (const x of [-0.075, 0.075]) top.ball(x, 1.57, 0.19, 0.024, 0.032, 0.02, '#1c2329');
  top.ball(0, 1.47, 0.188, 0.045, 0.012, 0.02, '#a3584a').ball(0, 1.52, 0.205, 0.022, 0.026, 0.024, skin);
  top.ball(0, 1.66, -0.035, 0.232, 0.17, 0.228, hair);
  if (you) top.ball(0, 1.7, -0.01, 0.24, 0.16, 0.24, '#d9483b').box(0, 1.68, 0.24, 0.3, 0.025, 0.2, '#b5352a');
  else if (seed % 3 === 1) top.ball(0, 1.48, -0.11, 0.225, 0.27, 0.14, hair);
  else if (seed % 3 === 2) top.ball(0, 1.87, -0.05, 0.095, 0.09, 0.095, hair);
  const arm = new Pile().tube(0, -0.3, 0, 0.055, 0.32, sleeve, 0.068).ball(0, 0, 0, 0.07, 0.07, 0.07, sleeve).tube(0, -0.5, 0, 0.042, 0.22, skin, 0.05).ball(0, -0.53, 0, 0.055, 0.06, 0.055, skin);
  const leg = new Pile().tube(0, -0.7, 0, 0.068, 0.72, TROUSERS, 0.09).ball(0, -0.72, 0.05, 0.075, 0.06, 0.14, '#eef2f0');
  const lap = new Pile();
  for (const x of [-0.1, 0.1]) lap.ball(x, 0.55, 0.19, 0.092, 0.088, 0.28, TROUSERS).tube(x, 0.08, 0.42, 0.065, 0.46, TROUSERS, 0.08).ball(x, 0.06, 0.48, 0.075, 0.06, 0.14, '#eef2f0');
  const made = Object.fromEntries(Object.entries({ top, arm, leg, lap }).map(([name, pile]) => [name, pile.geometry()]));
  bodies.set(key, made);
  return made;
}

/** Somebody who can sit, stand, walk, type and wave. */
export class Figure {
  constructor(seed, paint, you = false) {
    this.node = new THREE.Group();
    this.dress(seed, paint, you);
  }

  dress(seed, paint, you = false) {
    const look = `${seed} ${paint} ${you}`;
    if (this.look === look) return;
    this.look = look;
    this.node.clear();
    const shapes = shapesFor(seed, paint, you);
    const part = (shape, x = 0, y = 0) => { const mesh = new THREE.Mesh(shape, MATTER.solid); mesh.position.set(x, y, 0); return mesh; };
    this.upper = new THREE.Group();
    this.arms = [part(shapes.arm, -0.26, 1.22), part(shapes.arm, 0.26, 1.22)];
    this.legs = [part(shapes.leg, -0.1, 0.78), part(shapes.leg, 0.1, 0.78)];
    this.lap = part(shapes.lap);
    this.upper.add(part(shapes.top), ...this.arms);
    this.node.add(this.upper, ...this.legs, this.lap);
  }

  /** @param doing 'walk' | 'run' | 'type' | 'rest' | 'wave' | 'stand' | 'drink' */
  pose(doing, t) {
    const sits = doing === 'type' || doing === 'rest';
    const [left, right] = this.arms;
    this.lap.visible = sits;
    for (const leg of this.legs) leg.visible = !sits;
    this.upper.position.set(0, sits ? -0.27 : 0, 0);
    this.upper.rotation.set(0, 0, 0);
    left.rotation.set(0, 0, -0.08);
    right.rotation.set(0, 0, 0.08);
    this.legs[0].rotation.x = this.legs[1].rotation.x = 0;
    if (doing === 'walk' || doing === 'run') {
      const [pace, reach] = doing === 'run' ? [13, 0.95] : [9, 0.6];
      const swing = Math.sin(t * pace) * reach;
      this.legs[0].rotation.x = swing;
      this.legs[1].rotation.x = -swing;
      left.rotation.x = -swing * 0.8;
      right.rotation.x = swing * 0.8;
      this.upper.position.y = Math.abs(Math.cos(t * pace)) * 0.04;
      this.upper.rotation.x = doing === 'run' ? 0.14 : 0.03;
    } else if (doing === 'type') {
      left.rotation.set(-1.05 + Math.sin(t * 15) * 0.07, 0, 0.16);
      right.rotation.set(-1.05 + Math.sin(t * 15 + 2) * 0.07, 0, -0.16);
      this.upper.rotation.x = 0.09 + Math.sin(t * 1.3) * 0.015;
    } else if (doing === 'rest') {
      this.upper.rotation.x = -0.08 + Math.sin(t * 1.1) * 0.012;
      left.rotation.set(-0.5, 0, 0.1);
      right.rotation.set(-1.1 - Math.max(0, Math.sin(t * 0.5)) * 0.9, 0, -0.18); // a sip now and then
    } else if (doing === 'wave') {
      right.rotation.set(0, 0, 2.6 + Math.sin(t * 7) * 0.3);
      this.upper.position.y = Math.abs(Math.sin(t * 3.5)) * 0.05;
    } else if (doing === 'drink') {
      right.rotation.set(-1.2 - Math.max(0, Math.sin(t * 0.6)) * 0.8, 0, -0.1);
      this.upper.rotation.y = Math.sin(t * 0.4) * 0.12;
    } else {
      this.upper.position.y = Math.sin(t * 1.6) * 0.006;
    }
  }
}

// ── Painted surfaces ────────────────────────────────────────────────────────

function painted(w, h, draw, repeat) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  draw(canvas.getContext('2d'), w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export const boards = () => painted(512, 512, (g, w, h) => {
  const tones = ['#dcc7a6', '#d5be9b', '#e1ceb0', '#d0b993', '#dac3a1'];
  for (let row = 0; row < 8; row += 1) {
    for (let i = -1; i < 3; i += 1) {
      const x = i * 256 + ((row * 97) % 256);
      g.fillStyle = tones[(row * 3 + i + 5) % tones.length];
      g.fillRect(x, (row * h) / 8, 256, h / 8);
      g.fillStyle = 'rgb(120 92 62 / 32%)';
      g.fillRect(x, (row * h) / 8, 2, h / 8);
    }
    g.fillRect(0, (row * h) / 8, w, 2);
  }
}, true);

export const windows = (night) => painted(128, 256, (g, w, h) => {
  g.fillStyle = night ? '#3a4658' : '#c9d3da';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const lit = (x * 7 + y * 13 + x * y) % 5 < 2;
      g.fillStyle = night ? (lit ? '#ffdf9a' : '#1d2735') : lit ? '#8fb1c6' : '#7599b0';
      g.fillRect(x * 16 + 3, y * 16 + 3, 10, 9);
    }
  }
}, true);

export const softDisc = () => painted(64, 64, (g) => {
  const fade = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  fade.addColorStop(0, 'rgb(0 0 0 / 45%)');
  fade.addColorStop(1, 'rgb(0 0 0 / 0%)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
});

export const skyOf = (high, low) => painted(4, 256, (g, w, h) => {
  const fade = g.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, high);
  fade.addColorStop(0.75, low);
  g.fillStyle = fade;
  g.fillRect(0, 0, w, h);
});

const SIGN = 'Bahnschrift, "Segoe UI", sans-serif';
export const nameBoard = () => painted(1024, 192, (g, w, h) => {
  g.fillStyle = DARK;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffe7b0';
  g.font = `700 104px ${SIGN}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('Văn phòng Claude', w / 2, h / 2 + 6);
});

/** The city around the tower. One draw for all of it. */
export function city(count = 240) {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial(), count);
  const [matrix, colour] = [new THREE.Matrix4(), new THREE.Color()];
  for (let i = 0; i < count; i += 1) {
    const angle = random() * Math.PI * 2;
    const far = 52 + random() * 150;
    const high = 5 + random() * random() * 46;
    matrix.makeRotationY(Math.round(random() * 3) * 0.12).scale(new THREE.Vector3(9 + random() * 10, high, 9 + random() * 10)).setPosition(20 + Math.sin(angle) * far, 0, Math.cos(angle) * far);
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, colour.setHSL(0.55 + random() * 0.1, 0.12, 0.72 + random() * 0.25));
  }
  return mesh;
}

// ── The wall display ────────────────────────────────────────────────────────

const LANES = { read: '#3d8fe0', edit: '#c98216', run: '#9a7cf0', other: '#1f9e85' };
export const LIT = { busy: '#2fd0a5', waiting: '#ff7a55', idle: '#9db0b9', closed: '#33404a' };
const SPAN = 15 * 60_000;

function wrapped(g, text, x, y, wide, high, most) {
  const words = text.split(/\s+/);
  let line = '';
  let row = 0;
  for (const [i, word] of words.entries()) {
    const longer = line ? `${line} ${word}` : word;
    if (g.measureText(longer).width <= wide) { line = longer; continue; }
    if (row === most - 1) { while (line && g.measureText(`${line}…`).width > wide) line = line.slice(0, -1); g.fillText(`${line}…`, x, y + row * high); return; }
    if (line) { g.fillText(line, x, y + row * high); row += 1; }
    line = word;
    if (i === words.length - 1) break;
  }
  while (line && g.measureText(line).width > wide) line = line.slice(0, -1);
  g.fillText(line, x, y + row * high);
}

/** What the flat page shows on a wall display, drawn on a texture. */
export class Display {
  constructor() {
    this.canvas = document.createElement('canvas');
    [this.canvas.width, this.canvas.height] = [512, 256];
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.node = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), new THREE.MeshBasicMaterial({ map: this.texture }));
  }

  draw({ number, name, state, line, time, steps = [] }) {
    const g = this.canvas.getContext('2d');
    const calling = state === 'waiting';
    g.fillStyle = calling ? LIT.waiting : '#161c20';
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = LIT[state];
    g.fillRect(0, 0, 512, 10);
    g.textBaseline = 'alphabetic';
    g.fillStyle = calling ? '#25100a' : '#a9b7bb';
    g.font = `600 24px ${SIGN}`;
    g.fillText(String(number), 20, 46);
    wrapped(g, name, 74, 46, 418, 0, 1);
    g.fillStyle = calling ? '#25100a' : state === 'closed' ? '#6d7c84' : '#eef3f1';
    g.font = `600 32px ${SIGN}`;
    wrapped(g, line, 20, 94, time ? 350 : 472, 38, 3);
    if (time) { g.textAlign = 'right'; g.font = `600 38px ${SIGN}`; g.fillText(time, 492, 96); g.textAlign = 'left'; }
    if (steps.length) {
      const now = Date.now();
      const x = (at) => 20 + (Math.max(0, at - now + SPAN) / SPAN) * 472;
      g.fillStyle = calling ? 'rgb(37 16 10 / 18%)' : '#222b31';
      g.fillRect(20, 190, 472, 52);
      for (const step of steps) {
        const lane = Object.keys(LANES).indexOf(step.kind);
        g.fillStyle = LANES[step.kind] ?? LIT.waiting;
        g.fillRect(x(step.at), lane < 0 ? 190 : 193 + lane * 12, Math.max(3, x(step.end ?? now) - x(step.at)), lane < 0 ? 52 : 9);
      }
    }
    this.texture.needsUpdate = true;
  }

  dispose() { this.texture.dispose(); this.node.geometry.dispose(); this.node.material.dispose(); }
}
