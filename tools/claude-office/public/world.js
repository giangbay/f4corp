// The office as a 3D game: you walk around the building, everyone sits where their session is, and the director calls people upstairs.
// It only shows and moves. Messages, permissions and answers still go through the chat panel, the same as on the flat page.
import * as THREE from '/three.js';
import { Display, Figure, LIT, boards, city, furnish, nameBoard, skyOf, softDisc, windows } from '/kit.js';
import { DEEP, fits, freeSpot, route, survey } from '/plan.js';

const STOREY = 4.2;
const WALK = 3.4;
const RUN = 6.2;
const STROLL = 3.1; // how fast the others walk
const BRIEFING = 2200; // how long someone called in stands before the director
const OUT_OF_SIGHT = 900; // what a walk on another floor takes
const REACH = 2.3;
const DOORS = 420;
const LOW = 0.12;
const HIGH = 1.35;
const SHARPNESS = [1, 0.8, 0.62, 0.5]; // tried one after the other when the pictures come too slowly
const SLOW = 38;
const MOST_FIGURES = 60;

const turnTo = (from, to) => { const d = (to - from) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/**
 * @param go {{enter, startAt, recruit, director, flat, seedOf, allowed}} what the page can do
 * @param say {{linesOf, stateLine, clock}} the words of the flat page
 */
export function openWorld({ root, el, button, setText, go, say }) {
  const canvas = el('canvas.view3d');
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Văn phòng 3D. Dùng W A S D hoặc các phím mũi tên để đi, E để nói chuyện.');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // furniture does not move: its shadows are drawn once per floor

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 420);
  const above = new THREE.HemisphereLight('#ffffff', '#b9a48c', 2.1);
  const sun = new THREE.DirectionalLight('#fff3dd', 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(above, sun, sun.target);

  const outside = new THREE.Group();
  const town = city();
  const glassFront = [windows(false), windows(true)];
  const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
  const below = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial());
  outside.add(town, ground, below);
  scene.add(outside);

  const wood = boards();
  const parquet = new THREE.MeshLambertMaterial({ map: wood });
  const discs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softDisc(), transparent: true, depthWrite: false }), MOST_FIGURES);
  discs.frustumCulled = false;
  const doors = [-1, 1].map(() => new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.45, 0.05), new THREE.MeshLambertMaterial({ color: '#a9c9cf', transparent: true, opacity: 0.55 })));
  scene.add(discs, ...doors);
  const pointer = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2fd0a5', transparent: true }));
  pointer.visible = false;
  scene.add(pointer);

  // ── What lies over the picture ─────────────────────────────────────────

  const tags = el('div.tags');
  tags.setAttribute('aria-hidden', 'true'); // the same people are in the list of floors and in the chat
  const floorsList = el('ul');
  const lift = el('nav.lift', el('h2', 'Thang máy'), floorsList);
  lift.setAttribute('aria-label', 'Thang máy');
  const prompt = button('button.prompt', () => act());
  prompt.hidden = true;
  const news = el('div.news');
  news.setAttribute('role', 'status');
  const help = el('details.help', el('summary', 'Cách chơi'), el('dl', ...[
    ['W A S D', 'đi lại, giữ Shift để chạy'], ['Chuột', 'kéo để xoay, lăn để phóng to, bấm xuống sàn để đi tới'], ['E', 'nói chuyện, mở phòng, giao việc'],
    ['Giữ V', 'nói bằng micro, thả ra là gửi'], ['Enter', 'gõ tin cho người đang nói chuyện'], ['Esc', 'thôi gõ, đi lại tiếp'], ['0, 1 đến 9', 'thang máy, 0 là phòng Giám đốc'], ['Space', 'nhảy'],
  ].map(([key, what]) => el('div', el('dt', key), el('dd', what)))));
  const doorsDrawn = el('div.doors', el('i'), el('i'));
  root.append(canvas, tags, lift, news, help, prompt, doorsDrawn);

  // ── The floor you are on ───────────────────────────────────────────────

  let storeys = [];
  let level = 0; // 0: not in the building yet
  const seats = new Map();
  let shell = null; // { node, plan, drawn, displays, strips, areas, board }
  let deeds = []; // what E can do here
  const here = () => storeys.find((s) => s.level === level);
  const shapeOf = (plan) => JSON.stringify([plan.w, plan.items, plan.posts.map((p) => p.id)]);

  function clearShell() {
    if (!shell) return;
    scene.remove(shell.node);
    shell.node.traverse((thing) => { if (thing.geometry && !shell.displays.has(thing.name)) thing.geometry.dispose(); });
    for (const display of shell.displays.values()) display.dispose();
    for (const mesh of [shell.strips, shell.areas]) { mesh?.material.dispose(); mesh?.dispose(); }
    shell = null;
  }

  function buildShell(plan, kind) {
    const drawn = `${level} ${shapeOf(plan)}`;
    if (shell?.drawn === drawn) return;
    clearShell();
    const node = new THREE.Group();
    node.add(...furnish(plan, DEEP));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(plan.w, DEEP * 2).rotateX(-Math.PI / 2).translate(plan.w / 2, 0, 0), parquet);
    const { uv } = floor.geometry.attributes;
    for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * (plan.w / 4), uv.getY(i) * (DEEP / 2));
    floor.receiveShadow = true;
    node.add(floor);

    const displays = new Map();
    const [matrix, size] = [new THREE.Matrix4(), new THREE.Vector3()];
    const many = (count, shape, material) => { const mesh = new THREE.InstancedMesh(shape, material, count); mesh.frustumCulled = false; node.add(mesh); return mesh; };
    let strips = null;
    let areas = null;
    if (plan.posts.length) {
      areas = many(plan.posts.length, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false }));
      strips = many(plan.posts.length, new THREE.BoxGeometry(1, 0.1, 0.16), new THREE.MeshBasicMaterial());
      plan.posts.forEach((post, i) => {
        areas.setMatrixAt(i, matrix.makeScale(post.area[0], 1, post.area[1]).setPosition(post.middle.x, 0.03, post.middle.z));
        // The light along the ceiling of a room, or along the top of the display where there is no room.
        const at = post.strip ?? post.screen;
        strips.setMatrixAt(i, matrix.makeRotationY(at.yaw).scale(size.set(post.strip ? 6.9 : post.screen.wide, 1, 1)).setPosition(at.x, post.strip ? 2.61 : 2.42, at.z));
        const display = new Display();
        display.node.name = post.id;
        display.node.scale.setScalar(post.screen.wide);
        display.node.position.set(post.screen.x, post.strip ? 1.9 : 1.56, post.screen.z);
        display.node.rotation.y = post.screen.yaw;
        node.add(display.node);
        displays.set(post.id, display);
      });
    }
    if (kind === 'boss') {
      const sign = plan.items.find((item) => item.type === 'sign');
      const board = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 1.24), new THREE.MeshBasicMaterial({ map: nameBoard() }));
      board.position.set(sign.x, 3.35, sign.z);
      board.rotation.y = sign.yaw;
      node.add(board);
    }
    scene.add(node);
    shell = { node, plan, kind, drawn, displays, strips, areas };

    // The sun shines on this floor only.
    sun.target.position.set(plan.w / 2, 0, 0);
    sun.position.set(plan.w / 2 - 13, 24, 15);
    Object.assign(sun.shadow.camera, { left: -plan.w / 2 - 4, right: plan.w / 2 + 4, top: 17, bottom: -17, near: 2, far: 60 });
    sun.shadow.camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    below.scale.set(plan.w + 0.2, Math.max(0.01, (level - 1) * STOREY), DEEP * 2 + 0.2);
    below.position.set(plan.w / 2, -0.42 - (level - 1) * STOREY, 0);
    town.position.y = ground.position.y = -0.45 - (level - 1) * STOREY;
    if (!fits(plan, me.x, me.z)) Object.assign(me, freeSpot(plan, me));
    camera.updateMatrixWorld();
  }

  // ── Everybody else ─────────────────────────────────────────────────────

  const cast = new Map(); // key → { ...person, figure, x, z, yaw, at: level, legs, tag }
  let people = [];

  function buildTag() {
    const parts = { plate: el('span.plate'), name: el('strong'), line: el('span.line'), words: el('p.words') };
    return { ...parts, node: el('div.tag', parts.words, el('div.id', parts.plate, parts.name), parts.line) };
  }

  /** The way to a seat, floor by floor. Someone called in reports to the director first. */
  function send(actor, goal) {
    const planOn = (floor) => storeys.find((s) => s.level === floor)?.plan;
    const legs = [];
    let from = { x: actor.x, z: actor.z };
    if (actor.at !== goal.level) {
      const start = planOn(actor.at);
      if (start) legs.push({ level: actor.at, points: route(start, from, start.lift) ?? [start.lift] });
      from = planOn(goal.level).lift;
      legs.push({ level: goal.level, points: [from], enters: true });
    }
    const plan = planOn(goal.level);
    if (goal.reports && plan.boss) {
      // People called in together stand side by side.
      const before = freeSpot(plan, { x: plan.boss.visitor.x, z: plan.boss.visitor.z + (((seats.get(actor.key) ?? 0) % 3) - 1) * 1.1 });
      legs.push({ level: goal.level, points: route(plan, from, before) ?? [before], wait: BRIEFING, face: plan.boss.visitor.yaw });
      from = before;
    }
    legs.push({ level: goal.level, points: route(plan, from, goal.seat) ?? [goal.seat] });
    actor.legs = legs;
    actor.since = 0;
  }

  function updateCast(first) {
    const wanted = new Set(people.map((p) => p.key));
    // Someone from the waiting area who gets a job walks from there: the one who waited and the one who works are the same person.
    const waited = new Map([...cast.values()].filter((a) => a.staff && a.key.startsWith('staff-') && !wanted.has(a.key)).map((a) => [a.staff, a]));
    for (const person of people) {
      let actor = cast.get(person.key);
      const { seat } = person;
      if (!actor) {
        const before = waited.get(person.staff);
        actor = { figure: new Figure(person.seed, person.paint), tag: buildTag(), legs: [], since: 0 };
        if (before) { Object.assign(actor, { x: before.x, z: before.z, yaw: before.yaw, at: before.at }); waited.delete(person.staff); retire(before); }
        else if (first || person.level !== level || !person.room) Object.assign(actor, { x: seat.x, z: seat.z, yaw: seat.yaw, at: person.level });
        else { const { lift: door } = here().plan; Object.assign(actor, { x: door.x, z: door.z, yaw: door.yaw, at: level }); }
        cast.set(person.key, actor);
        scene.add(actor.figure.node);
        tags.append(actor.tag.node);
        actor.tag.node.addEventListener('click', () => approach(person.key));
        if (!first && person.called && person.room) tell(person);
      } else if (!actor.called && person.called) tell(person);
      const moved = !actor.seat || actor.level !== person.level || gap(actor.seat, seat) > 0.05;
      const reports = person.called && (!actor.called || actor.legs.some((leg) => leg.wait));
      Object.assign(actor, person);
      actor.figure.dress(person.seed, person.paint);
      if (moved && (actor.at !== person.level || gap(actor, seat) > 0.05)) send(actor, { level: person.level, seat, reports: Boolean(reports) && !first });
      else if (first) actor.legs = [];
    }
    for (const [key, actor] of cast) {
      if (wanted.has(key) || actor.leaving) continue;
      // Going home by the lift.
      const plan = storeys.find((s) => s.level === actor.at)?.plan;
      if (actor.at !== level || !plan) { retire(actor); continue; }
      actor.leaving = true;
      actor.legs = [{ level, points: route(plan, actor, plan.lift) ?? [plan.lift] }];
    }
    if (cast.size > MOST_FIGURES - 1) for (const actor of [...cast.values()].slice(MOST_FIGURES - 1)) actor.figure.node.visible = false;
  }
  function retire(actor) {
    scene.remove(actor.figure.node);
    actor.tag.node.remove();
    for (const [key, other] of cast) if (other === actor) cast.delete(key);
  }

  function walkOn(actor, dt) {
    const leg = actor.legs[0];
    if (!leg) return false;
    actor.at = leg.level;
    if (leg.level !== level) {
      actor.since += dt * 1000;
      if (actor.since < OUT_OF_SIGHT) return true;
      Object.assign(actor, { x: leg.points.at(-1).x, z: leg.points.at(-1).z, since: 0 });
      actor.legs.shift();
      return true;
    }
    if (leg.enters) { Object.assign(actor, { x: leg.points[0].x, z: leg.points[0].z, yaw: 0 }); actor.legs.shift(); return true; }
    let left = STROLL * dt;
    while (left > 0 && leg.points.length) {
      const [next] = leg.points;
      const far = gap(actor, next);
      if (far > 0.001) actor.yaw += turnTo(actor.yaw, Math.atan2(next.x - actor.x, next.z - actor.z)) * Math.min(1, dt * 10);
      if (far <= left) { Object.assign(actor, { x: next.x, z: next.z }); leg.points.shift(); left -= far; continue; }
      actor.x += ((next.x - actor.x) / far) * left;
      actor.z += ((next.z - actor.z) / far) * left;
      left = 0;
    }
    if (leg.points.length) return true;
    if (leg.wait > 0) { leg.wait -= dt * 1000; actor.yaw += turnTo(actor.yaw, leg.face) * Math.min(1, dt * 8); return 'stand'; }
    actor.legs.shift();
    if (!actor.legs.length && actor.leaving) retire(actor);
    return actor.legs.length > 0;
  }

  function lineFor(actor) {
    if (actor.leaving) return 'Đang về';
    if (actor.legs.length) return actor.legs[0].wait && !actor.legs[0].points.length ? 'Đang nhận việc' : actor.legs.some((leg) => leg.face !== undefined) ? 'Đang tới gặp Giám đốc' : 'Đang tới chỗ làm';
    if (!actor.room) return actor.line;
    if (actor.state === 'waiting') return 'Cần bạn trả lời';
    return actor.state === 'busy' ? say.linesOf(actor.room).at(-1).text : 'Đang rảnh';
  }

  // ── You ────────────────────────────────────────────────────────────────

  const me = { x: 4, z: 0, y: 0, yaw: Math.PI / 2, up: 0, path: null, then: null, pace: 0, figure: new Figure(4, 2, true) };
  scene.add(me.figure.node);
  const eye = { yaw: Math.PI / 2, pitch: 0.3, far: 7.2, x: 4, y: 0, z: 0, touched: 0 };
  const keys = new Set();
  const MOVES = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

  function moveMe(dt) {
    const { plan } = shell;
    let [side, ahead] = [0, 0];
    for (const code of keys) if (MOVES[code]) { side += MOVES[code][0]; ahead += MOVES[code][1]; }
    let dir = null;
    let far = Infinity;
    if (side || ahead) {
      me.path = me.then = eye.toward = null;
      const [s, c] = [Math.sin(eye.yaw), Math.cos(eye.yaw)];
      dir = { x: s * ahead - c * side, z: c * ahead + s * side };
    } else if (me.path) {
      while (me.path.length && gap(me, me.path[0]) < 0.06) me.path.shift();
      if (me.path.length) { dir = { x: me.path[0].x - me.x, z: me.path[0].z - me.z }; far = Math.hypot(dir.x, dir.z); } else {
        const { then, face } = me;
        me.path = me.then = null;
        if (face !== undefined) me.yaw = eye.toward = face;
        then?.();
      }
    }
    const fast = keys.has('ShiftLeft') || keys.has('ShiftRight') || (me.path && me.path.length && gap(me, me.path.at(-1)) > 5);
    me.pace = dir ? (fast ? RUN : WALK) : 0;
    if (dir) {
      const long = Math.hypot(dir.x, dir.z);
      const step = Math.min(me.pace * dt, far);
      const [x, z] = [me.x + (dir.x / long) * step, me.z + (dir.z / long) * step];
      if (me.path) { me.x = x; me.z = z; } else { // slide along whatever stands in the way
        if (fits(plan, x, me.z)) me.x = x;
        if (fits(plan, me.x, z)) me.z = z;
      }
      const wanted = Math.atan2(dir.x, dir.z);
      me.yaw += turnTo(me.yaw, wanted) * Math.min(1, dt * 12);
      // The camera drifts round behind you, unless you are holding it or walking towards it.
      const off = turnTo(eye.yaw, me.yaw);
      if (performance.now() - eye.touched > 700 && Math.abs(off) < 2.5 && (me.path || ahead > 0)) eye.yaw += off * Math.min(1, dt * 1.7);
    }
    me.up -= 15 * dt;
    me.y = Math.max(0, me.y + me.up * dt);
    if (me.y === 0) me.up = 0;
  }

  function walkTo(spot, then, face) {
    const path = route(shell.plan, me, freeSpot(shell.plan, spot));
    if (!path) return;
    Object.assign(me, { path, then, face });
  }

  function look(dt) {
    const soft = calm.matches ? 1 : Math.min(1, dt * 9);
    if (eye.toward != null) { // once you have arrived, look at whoever you came for
      const off = turnTo(eye.yaw, eye.toward);
      eye.yaw += off * Math.min(1, dt * 3);
      if (Math.abs(off) < 0.01) eye.toward = null;
    }
    eye.x += (me.x - eye.x) * soft;
    eye.y += (me.y * 0.5 - eye.y) * soft;
    eye.z += (me.z - eye.z) * soft;
    const flat = Math.cos(eye.pitch) * eye.far;
    camera.position.set(eye.x - Math.sin(eye.yaw) * flat, eye.y + 1.35 + Math.sin(eye.pitch) * eye.far, eye.z - Math.cos(eye.yaw) * flat);
    camera.lookAt(eye.x, eye.y + 1.35, eye.z);
  }

  // ── Riding the lift ────────────────────────────────────────────────────

  let riding = false;
  async function ride(to) {
    if (to === level || riding || !storeys.some((s) => s.level === to)) return to === level;
    riding = true;
    keys.clear();
    me.path = me.then = null;
    doorsDrawn.classList.add('shut');
    await new Promise((shut) => setTimeout(shut, calm.matches ? 0 : DOORS));
    arrive(to);
    await new Promise((seen) => setTimeout(seen, 60));
    doorsDrawn.classList.remove('shut');
    riding = false;
    return true;
  }
  function arrive(to) {
    level = to;
    const { landing } = here().plan;
    Object.assign(me, { x: landing.x, z: landing.z, yaw: landing.yaw });
    Object.assign(eye, { x: me.x, z: me.z, yaw: landing.yaw, toward: null });
    settle();
    showFloors();
  }

  function showFloors() {
    const shown = JSON.stringify([level, storeys.map((s) => [s.level, s.name, s.light, s.rooms.length])]);
    if (floorsList.dataset.shown === shown) return;
    const held = floorsList.contains(document.activeElement);
    floorsList.dataset.shown = shown;
    floorsList.replaceChildren(...storeys.map((s) => {
      const node = button('button', () => { ride(s.level); canvas.focus({ preventScroll: true }); });
      node.append(el('span.level', s.sign), el('span', s.name));
      node.dataset.light = s.light;
      node.title = { waiting: 'Có người cần bạn trả lời', busy: 'Đang làm việc', idle: 'Đang rảnh', off: '' }[s.light];
      if (s.level === level) node.setAttribute('aria-current', 'location');
      return el('li', node);
    }));
    if (held) floorsList.querySelector('[aria-current]')?.focus();
  }

  // ── What you can do where you stand ────────────────────────────────────

  function findDeeds() {
    const storey = here();
    const { plan, kind } = storey;
    deeds = [{ at: plan.lift, reach: 2.8, label: 'Chọn tầng ở thang máy', run: () => floorsList.querySelector('[aria-current]')?.focus() }];
    if (plan.kiosk && go.allowed()) deeds.push({ at: plan.kiosk, reach: 1.8, label: `Mở phiên mới ở ${storey.name}`, run: () => go.startAt(level) });
    for (const actor of cast.values()) {
      if (actor.level !== level || !actor.visitor || actor.leaving) continue;
      const act = actor.key === 'director' ? go.director : actor.key === 'hr-recruiter' ? go.allowed() && go.recruit : actor.room ? () => go.enter(actor.key) : null;
      const label = actor.key === 'director' ? `Giao việc cho ${actor.name}` : actor.key === 'hr-recruiter' ? `Nhờ ${actor.name} tuyển người` : `Nói chuyện với ${actor.name}, phòng ${actor.room?.number}`;
      if (act) deeds.push({ key: actor.key, at: actor.visitor, actor, reach: REACH, label, run: act });
    }
    if (kind !== 'project') return;
    for (const post of plan.posts) {
      const room = storey.rooms.find((r) => r.id === post.id);
      if (room?.state === 'closed') deeds.push({ key: room.id, at: post.visitor, reach: REACH, label: `Mở lại phòng ${room.number}`, run: () => go.enter(room.id) });
    }
  }
  let near = null;
  function lookAround() {
    let least = Infinity;
    near = null;
    for (const deed of deeds) {
      const far = Math.min(gap(me, deed.at), deed.actor && !deed.actor.legs.length ? gap(me, deed.actor) : Infinity);
      if (far < deed.reach && far < least) { least = far; near = deed; }
    }
    prompt.hidden = !near || riding;
    if (near) setText(prompt, isTyping() ? 'Esc để đi lại tiếp' : `E  ${near.label}`);
  }
  function act() {
    if (isTyping()) { canvas.focus({ preventScroll: true }); return; }
    if (near?.actor && !near.actor.legs.length) me.yaw = Math.atan2(near.actor.x - me.x, near.actor.z - me.z);
    near?.run();
  }
  function approach(key) {
    const deed = deeds.find((d) => d.key === key);
    if (!deed) return;
    if (gap(me, deed.at) < 1) { deed.run(); return; }
    walkTo(deed.at, deed.run, deed.at.yaw);
  }

  // ── Going to a room because the page asked ─────────────────────────────

  let wish = null;
  async function grantWish() {
    if (!wish || riding) return;
    const key = wish;
    const person = people.find((p) => p.key === key);
    const storey = person ? storeys.find((s) => s.level === person.level) : storeys.find((s) => s.kind === 'project' && s.plan.posts.some((p) => p.id === key));
    if (!storey) return; // its door is not open yet: the next update tries again
    wish = null;
    if (!(await ride(storey.level))) return;
    const visitor = person?.visitor ?? here()?.plan.posts.find((p) => p.id === key)?.visitor;
    if (visitor && gap(me, visitor) > 1.4) walkTo(visitor, null, visitor.yaw);
  }

  function tell(person) {
    if (person.level === level) return;
    const node = el('p', `Giám đốc gọi ${person.name} vào phòng.`);
    const up = button('button', () => { node.remove(); ride(person.level); });
    up.textContent = 'Lên xem';
    node.append(up);
    news.append(node);
    while (news.children.length > 3) news.firstElementChild.remove();
    setTimeout(() => node.remove(), 12_000);
  }

  // ── Hands on the keys and the mouse ────────────────────────────────────

  const isTyping = () => document.activeElement?.matches('textarea, select, input:not([type="checkbox"])') ?? false;
  const isElsewhere = () => !shown || isTyping() || Boolean(document.querySelector('dialog[open]'));
  addEventListener('keydown', (event) => {
    if (isElsewhere() || event.ctrlKey || event.altKey || event.metaKey) return;
    const { code } = event;
    const onButton = document.activeElement?.matches('button, summary, input, a, [tabindex]:not(canvas)');
    if (MOVES[code] || code.startsWith('Shift')) {
      if (onButton && code.startsWith('Arrow')) {
        // In the list of floors the arrows choose a floor; in the conversation they scroll it.
        if (!floorsList.contains(document.activeElement)) return;
        const all = [...floorsList.querySelectorAll('button')];
        all[all.indexOf(document.activeElement) + (code === 'ArrowUp' ? -1 : code === 'ArrowDown' ? 1 : 0)]?.focus();
        event.preventDefault();
        return;
      }
      keys.add(code);
      if (code.startsWith('Arrow')) event.preventDefault();
    } else if (event.repeat || onButton && (code === 'Space' || code === 'Enter')) return;
    else if (code === 'KeyE') { event.preventDefault(); act(); } else if (code === 'Space') { event.preventDefault(); if (me.y === 0) me.up = 5.2; } else if (code === 'Enter') { event.preventDefault(); go.write(); } else if (/^(Digit|Numpad)\d$/.test(code)) {
      const number = Number(code.at(-1));
      ride(number ? number : storeys[0].level);
    }
  });
  addEventListener('keyup', (event) => keys.delete(event.code));
  addEventListener('blur', () => keys.clear());
  document.addEventListener('focusin', () => { if (isTyping()) keys.clear(); });

  let held = null;
  canvas.addEventListener('pointerdown', (event) => {
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    held = { x: event.clientX, y: event.clientY, far: 0 };
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!held) return;
    const [dx, dy] = [event.clientX - held.x, event.clientY - held.y];
    held.far += Math.abs(dx) + Math.abs(dy);
    Object.assign(held, { x: event.clientX, y: event.clientY });
    if (held.far < 6) return;
    eye.yaw -= dx * 0.0055;
    eye.pitch = Math.min(HIGH, Math.max(LOW, eye.pitch + dy * 0.004));
    eye.touched = performance.now();
    eye.toward = null;
  });
  canvas.addEventListener('pointerup', (event) => { if (held && held.far < 6) goWhere(event); held = null; });
  canvas.addEventListener('pointercancel', () => { held = null; });
  canvas.addEventListener('wheel', (event) => { event.preventDefault(); eye.far = Math.min(22, Math.max(2.6, eye.far * (1 + Math.sign(event.deltaY) * 0.12))); }, { passive: false });

  const ray = new THREE.Raycaster();
  const level0 = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function goWhere(event) {
    if (!shell || riding) return;
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), camera);
    const [body, at] = [new THREE.Sphere(), new THREE.Vector3()];
    for (const deed of deeds) {
      if (!deed.actor) continue;
      body.set(at.set(deed.actor.x, 1, deed.actor.z), 0.65);
      if (ray.ray.intersectsSphere(body)) { approach(deed.key); return; }
    }
    if (!ray.ray.intersectPlane(level0, at) || at.x < 0 || at.x > shell.plan.w || Math.abs(at.z) > DEEP) return;
    const spot = freeSpot(shell.plan, at);
    walkTo(spot);
    pointer.position.set(spot.x, 0.06, spot.z);
    pointer.visible = true;
  }

  // ── Light, sky, displays ───────────────────────────────────────────────

  let sky = '';
  function paintSky() {
    const now = document.body.dataset.sky;
    if (sky === now) return;
    sky = now;
    const style = getComputedStyle(document.body);
    const [high, low, far] = ['--sky-1', '--sky-2', '--city'].map((name) => style.getPropertyValue(name).trim());
    scene.background?.dispose?.();
    scene.background = skyOf(high, low);
    scene.fog = new THREE.Fog(low, 60, 260);
    const night = now === 'night';
    ground.material.color.set(night ? '#131c2b' : far).multiplyScalar(night ? 1 : 0.8);
    for (const mesh of [town, below]) { mesh.material.map = glassFront[night ? 1 : 0]; mesh.material.needsUpdate = true; }
    sun.intensity = night ? 1.2 : 2.1;
    sun.color.set(now === 'dusk' || now === 'dawn' ? '#ffd2a1' : night ? '#ffe9c4' : '#fff3dd');
  }

  const lamp = new THREE.Color();
  function shine(t) {
    const { plan, strips, areas } = shell;
    if (!strips) return;
    plan.posts.forEach((post, i) => {
      const room = here().rooms.find((r) => r.id === post.id);
      const state = room?.called && here().kind !== 'boss' ? 'closed' : room?.state ?? 'closed';
      const beat = state === 'waiting' && !calm.matches ? 0.7 + Math.sin(t * 5) * 0.3 : 1;
      lamp.set(LIT[state]).multiplyScalar(beat);
      strips.setColorAt(i, lamp);
      areas.setColorAt(i, state === 'closed' ? lamp.set('#10181e') : lamp);
    });
    strips.instanceColor.needsUpdate = areas.instanceColor.needsUpdate = true;
  }

  function showDisplays() {
    for (const [id, display] of shell.displays) {
      const room = here().rooms.find((r) => r.id === id);
      if (!room) continue;
      const away = room.called && here().kind !== 'boss' && room.state !== 'closed';
      const line = away ? { text: 'Đang làm ở phòng Giám đốc' } : room.state === 'closed' ? { text: say.stateLine(room) } : say.linesOf(room).at(-1);
      const working = !away && (room.state === 'busy' || room.state === 'waiting');
      const news = { number: room.number, name: room.name, state: away ? 'closed' : room.state, line: line.text, time: working ? say.clock(Date.now() - (line.at ?? room.since)) : '', steps: away ? [] : room.steps };
      const print = JSON.stringify([news.line, news.time, news.name, news.state, working ? 0 : Math.floor(Date.now() / 20_000), news.steps?.length]);
      if (display.print === print) continue; // a texture goes to the graphics card only when it says something new
      display.print = print;
      display.draw(news);
    }
  }

  // ── Every picture ──────────────────────────────────────────────────────

  let shown = false;
  let wide = 0;
  let high = 0;
  let sharp = 0;
  function measure() {
    [wide, high] = [root.clientWidth, root.clientHeight];
    if (!wide || !high) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75) * SHARPNESS[sharp]);
    renderer.setSize(wide, high, false);
    camera.aspect = wide / high;
    // You stand in the middle of what the chat panel leaves free.
    const panel = document.getElementById('visit').getBoundingClientRect();
    const covered = panel.width && panel.left > wide * 0.35 ? wide - panel.left : 0;
    const under = !covered && panel.width && panel.top > high * 0.3 ? high - panel.top : 0; // in a narrow window it lies along the bottom
    camera.setViewOffset(wide, high, covered / 2, under / 2 - 44, wide, high);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(measure).observe(root);
  new ResizeObserver(measure).observe(document.getElementById('visit'));

  let spoken = null; // { key, text }: whose voice you hear now
  const spot3 = new THREE.Vector3();
  const flatDisc = new THREE.Matrix4();
  function showTag(actor, seen, top) {
    const { node, plate, name, line, words } = actor.tag;
    spot3.set(actor.x, top, actor.z).project(camera);
    const far = gap(actor, me);
    const on = seen && spot3.z < 1 && Math.abs(spot3.x) < 1.1 && Math.abs(spot3.y) < 1.1 && far < 36;
    if (node.hidden === on) node.hidden = !on;
    if (!on) return;
    node.style.transform = `translate(-50%, -100%) translate(${(((spot3.x + 1) / 2) * wide).toFixed(1)}px, ${(((1 - spot3.y) / 2) * high).toFixed(1)}px)`;
    node.style.zIndex = String(1000 - Math.round(camera.position.distanceTo(spot3.set(actor.x, 1, actor.z)) * 10));
    if (node.dataset.state !== actor.state) node.dataset.state = actor.state;
    const close = far < 5.5;
    if (node.classList.contains('far') === close) node.classList.toggle('far', !close);
    setText(name, actor.name);
    plate.hidden = !actor.room;
    if (actor.room) setText(plate, String(actor.room.number));
    const talking = spoken?.key === actor.key;
    if (node.classList.contains('speaking') !== talking) node.classList.toggle('speaking', talking);
    setText(line, talking ? 'Đang nói với bạn' : lineFor(actor));
    const reply = talking ? spoken.text : close && actor.room?.reply && !actor.legs.length && actor.state !== 'waiting' ? actor.room.reply : '';
    words.hidden = !reply;
    if (reply) setText(words, reply.length > 150 ? `${reply.slice(0, 150)}…` : reply);
  }

  const pace = { frames: 0, since: performance.now(), slow: 0 };
  function count(now) {
    pace.frames += 1;
    const long = now - pace.since;
    if (long < 1000) return;
    const rate = (pace.frames * 1000) / long;
    canvas.dataset.at = `${level}: ${me.x.toFixed(1)}, ${me.z.toFixed(1)}`;
    canvas.dataset.fps = rate.toFixed(0);
    canvas.dataset.draws = renderer.info.render.calls;
    canvas.dataset.triangles = renderer.info.render.triangles;
    Object.assign(pace, { frames: 0, since: now, slow: long < 2500 && rate < SLOW ? pace.slow + 1 : 0 });
    if (pace.slow < 3) return;
    pace.slow = 0;
    if (sharp < SHARPNESS.length - 1) { sharp += 1; measure(); } else if (rate < 15 && !news.querySelector('.slow')) {
      const node = el('p.slow', 'Máy đang chạy 3D hơi chậm.');
      const flat = button('button', () => go.flat());
      flat.textContent = 'Xem dạng phẳng';
      node.append(flat);
      news.append(node);
    }
  }

  let last = 0;
  function frame(now) {
    if (!shown) return;
    requestAnimationFrame(frame);
    if (!shell || !wide) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    const t = now / 1000;
    if (!riding) moveMe(dt);
    look(dt);
    camera.updateMatrixWorld();

    let disc = 0;
    const shade = (x, z, size) => { if (disc < MOST_FIGURES) discs.setMatrixAt(disc++, flatDisc.makeScale(size, 1, size).setPosition(x, 0.045, z)); };
    me.figure.node.position.set(me.x, me.y, me.z);
    me.figure.node.rotation.y = me.yaw;
    me.figure.pose(me.y > 0.05 ? 'run' : me.pace > WALK ? 'run' : me.pace ? 'walk' : 'stand', t);
    me.figure.node.visible = eye.far > 2.8;
    shade(me.x, me.z, 1.1 - me.y * 0.4);

    let atDoor = gap(me, shell.plan.lift) < 3.2;
    for (const actor of [...cast.values()]) {
      const moving = walkOn(actor, dt);
      const seen = actor.at === level && actor.legs[0]?.level !== undefined ? actor.legs[0].level === level : actor.at === level;
      actor.figure.node.visible = seen;
      if (seen) {
        const sits = !moving && actor.seated;
        if (!moving) actor.yaw = actor.yaw + turnTo(actor.yaw, actor.seat.yaw) * Math.min(1, dt * 8);
        actor.figure.node.position.set(actor.x, 0, actor.z);
        actor.figure.node.rotation.y = actor.yaw;
        const seed = actor.seed * 1.7;
        actor.figure.pose(moving === 'stand' ? 'stand' : moving ? 'walk' : actor.state === 'waiting' ? 'wave' : actor.state === 'free' ? 'drink' : actor.state === 'busy' ? (sits ? 'type' : 'stand') : 'rest', t + seed);
        shade(actor.x, actor.z, sits ? 1.3 : 1);
        if (moving && gap(actor, shell.plan.lift) < 2.4) atDoor = true;
      }
      showTag(actor, seen, actor.seated && !moving ? 1.78 : 2.08);
    }
    discs.count = disc;
    discs.instanceMatrix.needsUpdate = true;
    doors.forEach((door, i) => {
      const side = i ? 1 : -1;
      const wanted = side * (atDoor ? 1.35 : 0.7);
      door.userData.open = (door.userData.open ?? wanted) + (wanted - (door.userData.open ?? wanted)) * Math.min(1, dt * 7);
      door.position.set(shell.plan.lift.x + door.userData.open, 1.25, shell.plan.lift.z + 1.22);
      door.scale.x = 1 - (Math.abs(door.userData.open) - 0.7) * 1.1;
    });
    if (pointer.visible) {
      if (me.path?.length) pointer.scale.setScalar(1 + Math.sin(t * 6) * 0.12); else pointer.visible = false;
    }
    shine(t);
    lookAround();
    renderer.render(scene, camera);
    count(now);
  }

  /** A new project on top of the building: the director's floor goes up with everybody on it, you included. */
  function moveUp(from, to) {
    for (const actor of cast.values()) {
      if (actor.at === from) actor.at = to;
      if (actor.level === from) actor.level = to;
      for (const leg of actor.legs) if (leg.level === from) leg.level = to;
    }
    if (level === from) level = to;
  }

  /** Puts everything on this floor in its place after a change of floor or news from the server. */
  function settle() {
    const storey = here();
    buildShell(storey.plan, storey.kind);
    findDeeds();
    shine(0);
    showDisplays();
    paintSky();
  }

  setInterval(() => { if (shown && shell) { showDisplays(); paintSky(); } }, 1000);
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); go.flat('Card màn hình vừa ngắt 3D.'); });

  return {
    get shown() { return shown; },
    get typing() { return isTyping(); },
    focus: () => canvas.focus({ preventScroll: true }),
    show() {
      if (shown) return;
      shown = true;
      root.hidden = false;
      measure();
      pace.since = last = performance.now();
      requestAnimationFrame(frame);
    },
    hide() { shown = false; root.hidden = true; keys.clear(); },
    update(current) {
      const first = !level;
      const top = storeys[0]?.level;
      ({ storeys, people } = survey(current, seats, go.seedOf));
      if (!first && storeys[0].level !== top) moveUp(top, storeys[0].level);
      if (first) { level = storeys[0].level; Object.assign(me, storeys[0].plan.landing); Object.assign(eye, { x: me.x, z: me.z }); }
      if (!here()) { level = storeys.at(-1).level; me.path = null; }
      updateCast(first);
      settle();
      showFloors();
      grantWish();
    },
    /** Take the lift and walk to somebody. */
    visit(id) { wish = id; if (level) grantWish(); },
    speaking(who) { spoken = who; },
  };
}
