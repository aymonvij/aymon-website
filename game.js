// SPRAY ARENA
// This first part holds the RULES. Change a number, save, and play again!

const KILLS_TO_WIN = 5;
const WIN_TOKENS = 10;
const NEW_WEAPON_SECONDS = 20;
const PLAYER_SPEED = 6;
const BOT_SPEED = 4;
const BOT_POWER = 0.3; // 1 makes bots hit as hard as you

const CODES = { AYMONISOWNER: 100 }; // code: how many tokens it gives

// damage: how hard it hits. reach: how far, in metres. wait: seconds between hits.
const WEAPONS = {
  can:    { name: "Spray can", damage: 12, reach: 2.0, wait: 0.5 },
  knife:  { name: "Knife",     damage: 25, reach: 2.2, wait: 0.35 },
  sword:  { name: "Sword",     damage: 34, reach: 2.8, wait: 0.55 },
  axe:    { name: "Axe",       damage: 50, reach: 2.5, wait: 0.9 },
  hammer: { name: "Hammer",    damage: 45, reach: 2.4, wait: 0.8 }
};

// The paint shop. cost is in tokens.
const PAINTS = {
  orange:  { name: "Orange",  colour: "#ff8a1f", cost: 0 },
  blue:    { name: "Blue",    colour: "#2f6bff", cost: 10 },
  pink:    { name: "Pink",    colour: "#ff5fa8", cost: 20 },
  lime:    { name: "Lime",    colour: "#9be22d", cost: 30 },
  purple:  { name: "Purple",  colour: "#7b4fd6", cost: 50 },
  gold:    { name: "Gold",    colour: "#e0a800", cost: 100 },
  rainbow: { name: "Rainbow", colour: "rainbow", cost: Infinity } // only for number one
};

// The three bots. kills is what they start with on the leaderboard.
const BOTS = [
  { name: "Splat",  colour: "#f0433a", kills: 12 },
  { name: "Drippy", colour: "#2f6bff", kills: 8 },
  { name: "Fizz",   colour: "#7b4fd6", kills: 5 }
];

// What the bots draw. Every # is one square of paint.
const BOT_DRAWINGS = [
  [".#.", ".#.", ".#.", "###", ".#.", ".#."],
  [".####", ".####", ".####", ".#...", ".#...", ".#...", ".#...", ".#..."],
  ["..#..", "..#..", "..#..", "..#..", "..#..", "..#..", "..#..", "#####", "..#..", "..#.."]
];

// ---------------------------------------------------------------
// From here on is the engine that makes it all work.
// ---------------------------------------------------------------

const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ----- Saving tokens, paint and kills in this browser -----

const save = { tokens: 0, owned: ["orange"], paint: "orange", codes: [], kills: { You: 0 } };
for (const bot of BOTS) save.kills[bot.name] = bot.kills;
try {
  const old = JSON.parse(localStorage.getItem("sprayArena") || "{}");
  Object.assign(save, old, { kills: { ...save.kills, ...old.kills } });
} catch { /* no saving here, so start fresh */ }
function store() {
  try { localStorage.setItem("sprayArena", JSON.stringify(save)); } catch { /* play on without saving */ }
}

function ranking() {
  const names = ["You", ...BOTS.map((b) => b.name)];
  return names.map((name) => ({ name, kills: save.kills[name] })).sort((a, b) => b.kills - a.kills);
}
function isNumberOne() {
  const [first, second] = ranking();
  return first.name === "You" && first.kills > second.kills;
}
function checkRainbow() {
  if (save.paint === "rainbow" && !isNumberOne()) save.paint = "orange";
}

// ----- The 3D scene -----

const renderer = new THREE.WebGLRenderer({ canvas: $("view"), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#8fd3ff");
scene.fog = new THREE.Fog("#8fd3ff", 25, 60);
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 100);
camera.rotation.order = "YXZ";
scene.add(camera);
scene.add(new THREE.HemisphereLight("#ffffff", "#8a9ab8", 2));
const sun = new THREE.DirectionalLight("#fff3d0", 2.2);
sun.position.set(12, 24, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, far: 60 });
scene.add(sun);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

function pixelTexture(size, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  paint(canvas.getContext("2d"), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
const brick = pixelTexture(32, (g) => {
  g.fillStyle = "#c9cfdb"; g.fillRect(0, 0, 32, 32);
  for (let row = 0; row < 4; row++) {
    for (let i = -1; i < 2; i++) {
      g.fillStyle = ["#f4f5f8", "#eceef3", "#f8f9fb"][(row + i + 3) % 3];
      g.fillRect(i * 16 + (row % 2) * 8, row * 8, 15, 7);
    }
  }
});
const ground = pixelTexture(16, (g) => {
  for (let x = 0; x < 16; x++) {
    for (let y = 0; y < 16; y++) {
      g.fillStyle = ["#48b863", "#3fae5a", "#43b35e"][Math.floor(Math.random() * 3)];
      g.fillRect(x, y, 1, 1);
    }
  }
});

// ----- Places: the arena and the lobby -----

const WALL = 3.2;
function makePlace(size, blocks, trim) {
  const half = size / 2;
  const boxes = [
    { x: 0, z: -half - 0.5, w: size + 2, d: 1 }, { x: 0, z: half + 0.5, w: size + 2, d: 1 },
    { x: -half - 0.5, z: 0, w: 1, d: size + 2 }, { x: half + 0.5, z: 0, w: 1, d: size + 2 },
    ...blocks
  ];
  const group = new THREE.Group();
  const floorMap = ground.clone();
  floorMap.repeat.set(size / 3, size / 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshLambertMaterial({ map: floorMap }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  const wallPaint = new THREE.MeshLambertMaterial({ map: brick });
  const trimPaint = new THREE.MeshLambertMaterial({ color: trim });
  for (const b of boxes) {
    b.h = WALL;
    const shape = new THREE.BoxGeometry(b.w, b.h, b.d);
    const uv = shape.attributes.uv;
    for (let i = 0; i < 24; i++) {
      const side = Math.floor(i / 8); // 0 is left/right, 1 is top/bottom, 2 is front/back
      const [u, v] = [[b.d, b.h], [b.w, b.d], [b.w, b.h]][side];
      uv.setXY(i, uv.getX(i) * u / 2, uv.getY(i) * v / 2);
    }
    const mesh = new THREE.Mesh(shape, wallPaint);
    mesh.position.set(b.x, b.h / 2, b.z);
    mesh.castShadow = mesh.receiveShadow = true;
    const top = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.16, 0.25, b.d + 0.16), trimPaint);
    top.position.set(b.x, b.h + 0.12, b.z);
    group.add(mesh, top);
  }
  group.visible = false;
  scene.add(group);
  return { size, boxes, group };
}

const arena = makePlace(28, [
  { x: 0, z: 0, w: 5, d: 1 }, { x: 0, z: 0, w: 1, d: 5 },
  { x: -8, z: -7, w: 5, d: 1 }, { x: 8, z: 7, w: 5, d: 1 },
  { x: -8, z: 7, w: 1, d: 5 }, { x: 8, z: -7, w: 1, d: 5 },
  { x: 0, z: -9, w: 2, d: 2 }, { x: 0, z: 9, w: 2, d: 2 },
  { x: -10, z: 0, w: 2, d: 2 }, { x: 10, z: 0, w: 2, d: 2 }
], "#f0433a");
const lobby = makePlace(12, [], "#ffd23f");
let place = lobby;

// The portal in the lobby starts a match.
const PORTAL = { x: 0, z: -4.6 };
const portal = new THREE.Group();
const portalGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.5), new THREE.MeshBasicMaterial({ color: "#7b4fd6", side: THREE.DoubleSide }));
portalGlow.position.y = 1.25;
portal.add(portalGlow);
for (const [x, y, w, h] of [[-1.05, 1.4, 0.3, 2.8], [1.05, 1.4, 0.3, 2.8], [0, 2.65, 2.4, 0.3]]) {
  const post = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.4), new THREE.MeshLambertMaterial({ color: "#17233f" }));
  post.position.set(x, y, 0);
  portal.add(post);
}
const swirl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.14, 0.05), new THREE.MeshBasicMaterial(), 40);
portal.add(swirl);
portal.position.set(PORTAL.x, 0, PORTAL.z);
lobby.group.add(portal);

// The leaderboard sign on the lobby wall.
const sign = document.createElement("canvas");
sign.width = 512; sign.height = 384;
const signTexture = new THREE.CanvasTexture(sign);
signTexture.colorSpace = THREE.SRGBColorSpace;
const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4), new THREE.MeshBasicMaterial({ map: signTexture }));
signMesh.position.set(-3.9, 1.7, -5.97);
lobby.group.add(signMesh);
function drawSign() {
  const g = sign.getContext("2d");
  g.fillStyle = "#17233f"; g.fillRect(0, 0, 512, 384);
  g.font = "bold 44px Trebuchet MS, sans-serif";
  g.fillStyle = "#ffd23f"; g.fillText("Most kills", 32, 64);
  ranking().forEach((r, i) => {
    g.fillStyle = r.name === "You" ? "#ffd23f" : "white";
    g.textAlign = "left"; g.fillText(`${i + 1}. ${r.name}`, 32, 140 + i * 62);
    g.textAlign = "right"; g.fillText(r.kills, 480, 140 + i * 62);
    g.textAlign = "left";
  });
  signTexture.needsUpdate = true;
}

// ----- Walls: bumping into them and looking at them -----

// Shoot a line from (x,y,z) and find the first wall it touches.
function castRay(o, d, max = 60) {
  let best = null;
  place.boxes.forEach((b, index) => {
    const lo = [b.x - b.w / 2, 0, b.z - b.d / 2];
    const hi = [b.x + b.w / 2, b.h, b.z + b.d / 2];
    let near = -Infinity, far = Infinity, axis = 0;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) {
        if (o[i] < lo[i] || o[i] > hi[i]) return;
        continue;
      }
      const t1 = (lo[i] - o[i]) / d[i], t2 = (hi[i] - o[i]) / d[i];
      if (Math.min(t1, t2) > near) { near = Math.min(t1, t2); axis = i; }
      far = Math.min(far, Math.max(t1, t2));
    }
    if (near > far || near < 0 || near > max || (best && near >= best.t)) return;
    best = { t: near, axis, side: d[axis] > 0 ? -1 : 1, index, x: o[0] + d[0] * near, y: o[1] + d[1] * near, z: o[2] + d[2] * near };
  });
  return best;
}

function pushOut(p, r = 0.4) {
  for (const b of place.boxes) {
    const nx = clamp(p.x, b.x - b.w / 2, b.x + b.w / 2);
    const nz = clamp(p.z, b.z - b.d / 2, b.z + b.d / 2);
    const dx = p.x - nx, dz = p.z - nz, dist = Math.hypot(dx, dz);
    if (dist >= r) continue;
    if (dist > 1e-6) {
      p.x = nx + dx / dist * r; p.z = nz + dz / dist * r;
    } else {
      // Fully inside a wall: leave by the closest side.
      const gx = b.w / 2 + r - Math.abs(p.x - b.x), gz = b.d / 2 + r - Math.abs(p.z - b.z);
      if (gx < gz) p.x += (p.x < b.x ? -gx : gx); else p.z += (p.z < b.z ? -gz : gz);
    }
  }
  const edge = place.size / 2 - r;
  p.x = clamp(p.x, -edge, edge); p.z = clamp(p.z, -edge, edge);
}

// Can somebody walk straight from a to b?
function clearPath(a, b, wide = 0.42) {
  const dx = b.x - a.x, dz = b.z - a.z, dist = Math.hypot(dx, dz);
  if (dist < 0.01) return true;
  const d = [dx / dist, 0, dz / dist];
  return [-wide, wide].every((s) => !castRay([a.x - d[2] * s, 1, a.z + d[0] * s], d, dist));
}

// A map of the arena floor so the bots can find their way.
const N = arena.size;
const toCell = (v) => clamp(Math.floor(v + N / 2), 0, N - 1);
const toWorld = (c) => c - N / 2 + 0.5;
const blocked = [];
for (let i = 0; i < N * N; i++) {
  const x = toWorld(i % N), z = toWorld(Math.floor(i / N));
  blocked.push(arena.boxes.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.3 && Math.abs(z - b.z) < b.d / 2 + 0.3));
}
function nextStep(from, to) {
  if (clearPath(from, to)) return to;
  const goal = toCell(to.z) * N + toCell(to.x), start = toCell(from.z) * N + toCell(from.x);
  const steps = new Int16Array(N * N).fill(-1);
  steps[goal] = 0;
  const queue = [goal];
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q], cx = c % N;
    for (const [n, ok] of [[c - 1, cx > 0], [c + 1, cx < N - 1], [c - N, c >= N], [c + N, c < N * (N - 1)]]) {
      if (ok && steps[n] < 0 && (!blocked[n] || n === start)) { steps[n] = steps[c] + 1; queue.push(n); }
    }
  }
  // Follow the trail as far as we can see it.
  let c = start, target = to;
  for (let i = 0; i < 12 && c !== goal; i++) {
    const cx = c % N;
    const around = [[c - 1, cx > 0], [c + 1, cx < N - 1], [c - N, c >= N], [c + N, c < N * (N - 1)]];
    const next = around.find(([n, ok]) => ok && steps[n] >= 0 && steps[n] < (steps[c] < 0 ? Infinity : steps[c]));
    if (!next) break;
    c = next[0];
    const spot = { x: toWorld(c % N), z: toWorld(Math.floor(c / N)) };
    if (i > 0 && !clearPath(from, spot)) break;
    target = spot;
  }
  return target;
}

// Places next to a wall where a bot can stand and paint.
const paintSpots = [];
place = arena;
for (let i = 0; i < N * N; i++) {
  if (blocked[i]) continue;
  const x = toWorld(i % N), z = toWorld(Math.floor(i / N));
  for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
    const hit = castRay([x, 1.4, z], d, 1.6);
    if (hit) paintSpots.push({ x, z, d });
  }
}
place = lobby;

// ----- Paint and weapons -----

const SQUARE = 0.12; // size of one square of paint
const MAX_SQUARES = 110;
const MAX_SPREAD = 16;
const cube = new THREE.BoxGeometry(1, 1, 1);
const temp = new THREE.Object3D();
const tint = new THREE.Color();

function squareColour(paint, a, b) {
  return paint === "rainbow" ? tint.setHSL((((a + b) / 14) % 1 + 1) % 1, 0.9, 0.55) : tint.set(paint);
}

class Drawing {
  constructor() {
    this.mesh = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial(), MAX_SQUARES);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.clear();
  }
  clear() {
    this.face = null;
    this.squares = new Map();
    this.mesh.count = 0;
  }
  add(hit, paint) {
    if (hit.axis === 1) return false;
    const across = hit.axis === 0 ? hit.z : hit.x;
    return this.addSquare(hit, Math.floor(across / SQUARE), Math.floor(hit.y / SQUARE), paint);
  }
  addSquare(hit, a, b, paint) {
    const face = `${hit.index},${hit.axis},${hit.side}`;
    if (this.face !== face) {
      this.clear();
      this.face = face;
      this.axis = hit.axis;
      this.side = hit.side;
      this.plane = hit.axis === 0 ? hit.x : hit.z;
    }
    const key = `${a},${b}`;
    if (this.squares.has(key) || this.squares.size >= MAX_SQUARES) return false;
    const all = [...this.squares.values(), [a, b]];
    for (const i of [0, 1]) {
      const line = all.map((s) => s[i]);
      if (Math.max(...line) - Math.min(...line) >= MAX_SPREAD) return false;
    }
    const n = this.squares.size;
    this.squares.set(key, [a, b]);
    const across = (a + 0.5) * SQUARE, up = (b + 0.5) * SQUARE, out = this.plane + this.side * 0.02;
    temp.rotation.set(0, 0, 0);
    if (this.axis === 0) { temp.position.set(out, up, across); temp.scale.set(0.04, SQUARE, SQUARE); }
    else { temp.position.set(across, up, out); temp.scale.set(SQUARE, SQUARE, 0.04); }
    temp.updateMatrix();
    this.mesh.setMatrixAt(n, temp.matrix);
    this.mesh.setColorAt(n, squareColour(paint, a, b));
    this.mesh.count = n + 1;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
    return true;
  }
  // The squares as you see them when you stand in front of the wall.
  flat() {
    const flip = (this.axis === 0 ? -1 : 1) * this.side;
    return [...this.squares.values()].map(([a, b]) => [a * flip, b]);
  }
}

// Look at the shape of a drawing and work out which weapon it is.
function studyShape(squares) {
  if (squares.length < 5) return null;
  const n = squares.length;
  const mx = squares.reduce((s, p) => s + p[0], 0) / n, my = squares.reduce((s, p) => s + p[1], 0) / n;
  let xx = 0, yy = 0, xy = 0;
  for (const [x, y] of squares) { xx += (x - mx) ** 2; yy += (y - my) ** 2; xy += (x - mx) * (y - my); }
  let longWay = Math.atan2(2 * xy, xx - yy) / 2; // the long direction of the drawing
  if (Math.sin(longWay) < -0.01) longWay += Math.PI;
  const quarter = Math.PI / 2, straight = Math.round(longWay / quarter) * quarter;
  if (Math.abs(longWay - straight) < 0.35) longWay = straight; // nearly straight counts as straight
  const average = (list) => list.reduce((s, p) => s + p.across, 0) / list.length;
  const width = (list) => Math.max(...list.map((p) => p.across)) - Math.min(...list.map((p) => p.across)) + 1;

  // Turn the drawing so that one direction points up, then measure both ends.
  function measure(angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const points = squares.map(([x, y]) => ({ along: (x - mx) * c + (y - my) * s, across: (y - my) * c - (x - mx) * s }));
    const low = Math.min(...points.map((p) => p.along)), high = Math.max(...points.map((p) => p.along));
    const long = high - low + 1;
    const top = points.filter((p) => p.along >= high - long * 0.35);
    const bottom = points.filter((p) => p.along <= low + long * 0.35);
    return { angle, points, low, long, top, bottom, topWide: width(top), bottomWide: width(bottom) };
  }

  // A thin handle with a big solid head is an axe, or a hammer if the head sticks out on both sides.
  for (const angle of [quarter, -quarter, 0, Math.PI, longWay, longWay + Math.PI]) {
    const m = measure(angle);
    if (m.long >= 5 && m.topWide >= 3.5 && m.topWide >= m.bottomWide * 1.6 && m.top.length >= m.topWide * 2) {
      const lean = Math.abs(average(m.top) - average(m.bottom));
      return { ...m, kind: lean > m.topWide * 0.15 ? "axe" : "hammer" };
    }
  }
  // Everything else is a blade. The wider end is where you hold it.
  let m = measure(longWay);
  if (m.topWide > m.bottomWide + 1) m = measure(longWay + Math.PI);
  return { ...m, kind: m.long >= 9 ? "sword" : "knife" };
}

function buildWeapon(squares, paint) {
  const shape = studyShape(squares);
  if (!shape) return null;
  const mesh = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial(), squares.length);
  const size = Math.min(0.09, 1.1 / shape.long);
  shape.points.forEach((p, i) => {
    temp.position.set(p.across * size, (p.along - shape.low - 1) * size, 0);
    temp.rotation.set(0, 0, Math.PI / 2 - shape.angle);
    temp.scale.set(size, size, size * 1.1);
    temp.updateMatrix();
    mesh.setMatrixAt(i, temp.matrix);
    mesh.setColorAt(i, squareColour(paint, squares[i][0], squares[i][1]));
  });
  mesh.frustumCulled = false;
  return { kind: shape.kind, mesh, ...WEAPONS[shape.kind] };
}

const paintOf = (f) => f.isPlayer ? PAINTS[save.paint].colour : f.colour;

// ----- Players and bots -----

function box(w, h, d, colour, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: colour }));
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

function sprayCan(colour, parent) {
  const can = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 12), new THREE.MeshLambertMaterial({ color: colour }));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.06, 12), new THREE.MeshLambertMaterial({ color: "#17233f" }));
  cap.position.y = 0.13;
  can.add(body, cap);
  can.body = body;
  parent.add(can);
  return can;
}

function makeBot(info) {
  const body = new THREE.Group();
  const parts = {
    legL: box(0.22, 0.7, 0.24, "#17233f", -0.14, 0.35, 0, body),
    legR: box(0.22, 0.7, 0.24, "#17233f", 0.14, 0.35, 0, body)
  };
  box(0.56, 0.62, 0.32, info.colour, 0, 1.0, 0, body);
  const head = box(0.44, 0.42, 0.42, "#ffd9b0", 0, 1.54, 0, body);
  box(0.46, 0.14, 0.44, info.colour, 0, 0.2, 0, head);
  box(0.08, 0.1, 0.02, "#17233f", -0.1, 0, -0.21, head);
  box(0.08, 0.1, 0.02, "#17233f", 0.1, 0, -0.21, head);
  for (const [name, x] of [["armL", -0.37], ["armR", 0.37]]) {
    const arm = new THREE.Group();
    arm.position.set(x, 1.26, 0);
    box(0.17, 0.56, 0.2, info.colour, 0, -0.24, 0, arm);
    arm.rotation.x = 0.9;
    body.add(arm);
    parts[name] = arm;
  }
  sprayCan(info.colour, parts.armL).position.set(0, -0.56, -0.08);

  const label = document.createElement("canvas");
  label.width = 256; label.height = 80;
  const texture = new THREE.CanvasTexture(label);
  texture.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture }));
  tag.scale.set(1.3, 0.41, 1);
  tag.position.y = 2.15;
  body.add(tag);
  scene.add(body);
  return { body, parts, label, texture };
}
function drawTag(f) {
  const g = f.look.label.getContext("2d");
  g.clearRect(0, 0, 256, 80);
  g.font = "bold 36px Trebuchet MS, sans-serif";
  g.textAlign = "center";
  g.lineWidth = 8; g.strokeStyle = "#17233f"; g.strokeText(f.name, 128, 38);
  g.fillStyle = "white"; g.fillText(f.name, 128, 38);
  g.fillStyle = "#17233f"; g.fillRect(38, 52, 180, 20);
  g.fillStyle = f.hp > 35 ? "#3fae5a" : "#f0433a"; g.fillRect(42, 56, 172 * f.hp / 100, 12);
  f.look.texture.needsUpdate = true;
}

function makeFighter(info) {
  return {
    ...info, x: 0, y: 0, z: 0, up: 0, yaw: 0, pitch: 0, pushX: 0, pushZ: 0,
    hp: 100, score: 0, weapon: null, canReady: 0, hitReady: 0, swing: 1, hurtAt: -99,
    deadUntil: 0, dead: false, safeUntil: 0, drawing: new Drawing(), stride: 0
  };
}
const player = makeFighter({ name: "You", isPlayer: true });
const bots = BOTS.map((info) => {
  const f = makeFighter({ name: info.name, colour: info.colour });
  f.look = makeBot(info);
  return f;
});
const fighters = [player, ...bots];

// What you see in your own hands.
const hands = new THREE.Group();
camera.add(hands);
const rightHand = new THREE.Group();
const leftHand = new THREE.Group();
hands.add(rightHand, leftHand);
box(0.09, 0.09, 0.3, "#ffd9b0", 0, -0.03, 0.12, rightHand);
box(0.1, 0.1, 0.3, "#ffd9b0", 0, -0.05, 0.12, leftHand);
const myCan = sprayCan("#ff8a1f", leftHand);
myCan.position.set(0, 0.06, -0.04);

function holdWeapon(f, weapon) {
  if (f.weapon) {
    f.weapon.mesh.removeFromParent();
    f.weapon.mesh.dispose();
  }
  f.weapon = weapon;
  if (!weapon) return;
  if (f.isPlayer) {
    rightHand.add(weapon.mesh);
    weapon.mesh.scale.setScalar(0.75);
  } else {
    f.look.parts.armR.add(weapon.mesh);
    weapon.mesh.position.set(0, -0.52, 0);
    weapon.mesh.rotation.x = -Math.PI / 2;
  }
}

// ----- Little flying squares of paint -----

const bits = [];
const bitMesh = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial(), 200);
bitMesh.frustumCulled = false;
bitMesh.count = 0;
scene.add(bitMesh);
function splash(x, y, z, paint, count, speed) {
  for (let i = 0; i < count && bits.length < 200; i++) {
    bits.push({
      x, y, z, vx: rand(-speed, speed), vy: rand(0, speed * 1.4), vz: rand(-speed, speed),
      life: rand(0.3, 0.8), size: rand(0.04, 0.11), colour: squareColour(paint, i, 0).clone()
    });
  }
}
function moveBits(dt) {
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i];
    b.life -= dt;
    if (b.life <= 0) { bits.splice(i, 1); continue; }
    b.vy -= 12 * dt;
    b.x += b.vx * dt; b.y = Math.max(0.04, b.y + b.vy * dt); b.z += b.vz * dt;
  }
  temp.rotation.set(0, 0, 0);
  bits.forEach((b, i) => {
    temp.position.set(b.x, b.y, b.z);
    temp.scale.setScalar(b.size);
    temp.updateMatrix();
    bitMesh.setMatrixAt(i, temp.matrix);
    bitMesh.setColorAt(i, b.colour);
  });
  bitMesh.count = bits.length;
  bitMesh.instanceMatrix.needsUpdate = true;
  if (bitMesh.instanceColor) bitMesh.instanceColor.needsUpdate = true;
}

// ----- Sounds -----

let audio = null;
function beep(from, to, seconds, type = "square", volume = 0.06) {
  if (!audio) return;
  const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + seconds);
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  o.connect(g).connect(audio.destination);
  o.start(t); o.stop(t + seconds);
}

// ----- Fighting -----

let now = 0;
let mode = "lobby"; // lobby, match or over
let modeUntil = 0;
let feedUntil = 0;

function say(text, seconds = 2.5) {
  $("feed").textContent = text;
  feedUntil = now + seconds;
}

function attack(f) {
  const w = f.weapon || WEAPONS.can;
  if (f.dead || now < f.hitReady) return;
  f.hitReady = now + w.wait;
  f.swing = 0;
  if (f.isPlayer) beep(300, 120, 0.12, "triangle");
  if (mode !== "match") return;
  const fx = -Math.sin(f.yaw), fz = -Math.cos(f.yaw);
  let best = null, bestDist = w.reach;
  for (const other of fighters) {
    if (other === f || other.dead || now < other.safeUntil) continue;
    const dx = other.x - f.x, dz = other.z - f.z, dist = Math.hypot(dx, dz);
    if (dist > bestDist || (dx * fx + dz * fz) / (dist || 1) < 0.6) continue;
    if (dist > 0.01 && castRay([f.x, 1, f.z], [dx / dist, 0, dz / dist], dist)) continue;
    best = other; bestDist = dist;
  }
  if (!best) return;
  best.hp = Math.max(0, best.hp - w.damage * (f.isPlayer ? 1 : BOT_POWER));
  best.hurtAt = now;
  best.pushX += fx * 5; best.pushZ += fz * 5;
  splash(best.x, 1.2, best.z, paintOf(f), 14, 3);
  if (f.isPlayer || best.isPlayer) beep(best.isPlayer ? 160 : 520, 80, 0.15);
  if (best.hp <= 0) knockOut(f, best);
}

function knockOut(winner, loser) {
  loser.dead = true;
  loser.deadUntil = now + 2.5;
  loser.drawing.clear();
  loser.job = null;
  splash(loser.x, 1.2, loser.z, paintOf(winner), 45, 5);
  winner.score++;
  save.kills[winner.name]++;
  store();
  say(winner.isPlayer ? `You splatted ${loser.name}!` : loser.isPlayer ? `${winner.name} splatted you!` : `${winner.name} splatted ${loser.name}`);
  showScores();
  if (winner.score >= KILLS_TO_WIN) endMatch(winner);
}

function endMatch(winner) {
  mode = "over";
  modeUntil = now + 5;
  if (winner.isPlayer) {
    save.tokens += WIN_TOKENS;
    beep(400, 900, 0.5, "square");
  }
  checkRainbow();
  store();
  showTokens();
  const title = document.createElement("b");
  title.textContent = winner.isPlayer ? "You win!" : `${winner.name} wins!`;
  $("result").replaceChildren(title, winner.isPlayer ? `+${WIN_TOKENS} tokens. Back to the lobby...` : "Back to the lobby...");
  $("result").hidden = false;
}

const CORNERS = [[-12, -12], [12, 12], [12, -12], [-12, 12]];
function respawn(f) {
  // Pick the corner that is furthest from everybody else.
  let best = CORNERS[0], bestDist = -1;
  for (const c of CORNERS) {
    const near = Math.min(...fighters.filter((o) => o !== f && !o.dead).map((o) => Math.hypot(o.x - c[0], o.z - c[1])), 99);
    if (near > bestDist) { best = c; bestDist = near; }
  }
  putAt(f, best[0], best[1]);
  f.safeUntil = now + 1.5;
}
function putAt(f, x, z) {
  Object.assign(f, { x, z, y: 0, up: 0, pushX: 0, pushZ: 0, hp: 100, dead: false, job: null, pitch: 0 });
  f.yaw = Math.atan2(x, z);
  if (f.look) { f.tagHp = null; }
}

function goTo(newPlace) {
  place.group.visible = false;
  place = newPlace;
  place.group.visible = true;
  bits.length = 0;
  for (const f of fighters) {
    f.drawing.clear();
    holdWeapon(f, null);
    f.canReady = 0; f.hitReady = 0; f.score = 0;
  }
}

function enterLobby() {
  goTo(lobby);
  mode = "lobby";
  putAt(player, 0, 4);
  for (const b of bots) b.look.body.visible = false;
  $("result").hidden = true;
  drawSign();
  showScores();
}
function startMatch() {
  goTo(arena);
  mode = "match";
  fighters.forEach((f, i) => { putAt(f, ...CORNERS[i]); f.safeUntil = now + 2; });
  showScores();
  say("Paint a weapon on a wall!", 4);
  beep(300, 700, 0.4, "triangle");
}

// ----- Bots thinking -----

function newJob(b) {
  if (now >= b.canReady && (!b.weapon || Math.random() < 0.3)) {
    const near = paintSpots.map((s) => ({ s, dist: Math.hypot(s.x - b.x, s.z - b.z) })).sort((p, q) => p.dist - q.dist).slice(0, 10);
    const { s } = near[Math.floor(Math.random() * near.length)];
    const art = BOT_DRAWINGS[Math.floor(Math.random() * BOT_DRAWINGS.length)];
    const squares = art.flatMap((row, y) => [...row].flatMap((c, x) => c === "#" ? [[x, art.length - y]] : []));
    return { type: "paint", spot: s, squares, done: 0, until: now + 12 };
  }
  const others = fighters.filter((o) => o !== b && !o.dead);
  if (!others.length) return null;
  others.sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
  return { type: "chase", target: others[Math.random() < 0.7 ? 0 : Math.floor(Math.random() * others.length)], until: now + rand(3, 6) };
}

function think(b, dt) {
  if (!b.job || now > b.job.until || (b.job.target && b.job.target.dead)) {
    b.drawing.clear();
    b.job = newJob(b);
    b.pathAt = 0;
  }
  const job = b.job;
  if (!job) return;
  const goal = job.type === "paint" ? job.spot : job.target;
  const dist = Math.hypot(goal.x - b.x, goal.z - b.z);

  if (job.type === "paint" && dist < 0.35) {
    // Stand still and spray.
    const [dx, , dz] = job.spot.d;
    turnTo(b, Math.atan2(-dx, -dz), dt);
    b.walking = false;
    const hit = castRay([job.spot.x, 1.3, job.spot.z], job.spot.d, 2);
    job.done += dt * 14;
    const middle = Math.floor((hit.axis === 0 ? hit.z : hit.x) / SQUARE);
    const flip = (hit.axis === 0 ? -1 : 1) * hit.side;
    for (let i = b.drawing.squares.size; i < Math.min(job.done, job.squares.length); i++) {
      const [x, y] = job.squares[i];
      b.drawing.addSquare(hit, middle + (x - 2) * flip, y + 7, b.colour);
    }
    if (job.done > job.squares.length + 6) {
      holdWeapon(b, buildWeapon(b.drawing.flat(), b.colour));
      b.drawing.clear();
      b.canReady = now + NEW_WEAPON_SECONDS;
      b.job = null;
    }
    return;
  }

  if (now > (b.pathAt || 0)) {
    b.pathAt = now + 0.35;
    b.step = nextStep(b, goal);
    b.sway = rand(-0.5, 0.5);
  }
  const reach = (b.weapon || WEAPONS.can).reach;
  const fighting = job.type === "chase" && dist < reach * 0.85;
  const step = clearPath(b, goal) ? goal : b.step;
  const want = Math.atan2(-(step.x - b.x), -(step.z - b.z));
  turnTo(b, want, dt);
  b.walking = true;
  if (fighting) {
    // Circle around a little and swing.
    move(b, Math.cos(b.yaw) * b.sway * BOT_SPEED, -Math.sin(b.yaw) * b.sway * BOT_SPEED, dt);
    if (now >= b.hitReady + (b.lag || 0)) {
      attack(b);
      b.lag = rand(0.2, 0.7);
    }
  } else {
    const l = Math.hypot(step.x - b.x, step.z - b.z) || 1;
    move(b, (step.x - b.x) / l * BOT_SPEED, (step.z - b.z) / l * BOT_SPEED, dt);
  }
}
function turnTo(f, want, dt) {
  const gap = Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw));
  f.yaw += clamp(gap, -8 * dt, 8 * dt);
}

function move(f, vx, vz, dt) {
  const slow = Math.exp(-8 * dt);
  f.x += (vx + f.pushX) * dt; f.z += (vz + f.pushZ) * dt;
  f.pushX *= slow; f.pushZ *= slow;
  pushOut(f);
}

// ----- You -----

const keys = {};
const stick = { id: null, x: 0, y: 0, dx: 0, dy: 0 };
let spraying = false;
let hitting = false;
let paused = true;

function look(dx, dy, speed = 0.0024) {
  player.yaw -= dx * speed;
  player.pitch = clamp(player.pitch - dy * speed, -1.4, 1.4);
}

function wallAhead(max = 5) {
  const c = Math.cos(player.pitch);
  return castRay([player.x, player.y + 1.6, player.z],
    [-Math.sin(player.yaw) * c, Math.sin(player.pitch), -Math.cos(player.yaw) * c], max);
}

let lastSpray = null;
function sprayPaint() {
  const hit = wallAhead();
  if (!hit || hit.axis === 1 || now < player.canReady) { lastSpray = null; return; }
  const paint = paintOf(player);
  // Fill the gap since last time, so fast moves still make a full line.
  const same = lastSpray && lastSpray.index === hit.index && lastSpray.axis === hit.axis && lastSpray.side === hit.side;
  const from = same ? lastSpray : hit;
  const parts = Math.ceil(Math.hypot(hit.x - from.x, hit.y - from.y, hit.z - from.z) / (SQUARE / 2)) || 1;
  for (let i = 1; i <= parts; i++) {
    const t = i / parts;
    const spot = { ...hit, x: from.x + (hit.x - from.x) * t, y: from.y + (hit.y - from.y) * t, z: from.z + (hit.z - from.z) * t };
    if (player.drawing.add(spot, paint)) beep(rand(1800, 2600), 900, 0.04, "sawtooth", 0.012);
  }
  lastSpray = hit;
}

function takeWeapon() {
  if (player.dead || now < player.canReady) return;
  const weapon = buildWeapon(player.drawing.flat(), paintOf(player));
  if (!weapon) { say("Draw something bigger first"); return; }
  holdWeapon(player, weapon);
  player.drawing.clear();
  player.canReady = now + NEW_WEAPON_SECONDS;
  say(`You made: ${weapon.name}!`);
  beep(500, 1000, 0.2, "triangle");
}

function jump() {
  if (player.y <= 0 && !player.dead) player.up = 5.5;
}

function playerTurn(dt) {
  const turn = 2.2 * dt;
  if (keys.ArrowLeft) player.yaw += turn;
  if (keys.ArrowRight) player.yaw -= turn;
  if (keys.ArrowUp) player.pitch = clamp(player.pitch + turn * 0.7, -1.4, 1.4);
  if (keys.ArrowDown) player.pitch = clamp(player.pitch - turn * 0.7, -1.4, 1.4);
  let side = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + stick.dx;
  let front = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - stick.dy;
  const l = Math.max(1, Math.hypot(side, front));
  side /= l; front /= l;
  const s = Math.sin(player.yaw), c = Math.cos(player.yaw);
  move(player, (side * c - front * s) * PLAYER_SPEED, (-side * s - front * c) * PLAYER_SPEED, dt);
  player.stride += Math.hypot(side, front) * dt * 9;
  player.up -= 14 * dt;
  player.y = Math.max(0, player.y + player.up * dt);
  if (player.y === 0) player.up = Math.max(0, player.up);
  if (spraying || keys.KeyF) sprayPaint(); else lastSpray = null;
  if (hitting) attack(player);
}

// ----- Every moment of the game -----

function step(dt) {
  now += dt;
  if (mode !== "over") {
    for (const f of fighters) {
      if (f !== player && mode !== "match") continue;
      if (f.dead) {
        if (now > f.deadUntil) respawn(f);
        continue;
      }
      if (now - f.hurtAt > 5) f.hp = Math.min(100, f.hp + 6 * dt);
      if (f.isPlayer) playerTurn(dt); else think(f, dt);
      if (mode === "over") break;
    }
    // Do not stand inside each other.
    if (mode === "match") {
      for (const a of fighters) for (const b of fighters) {
        const dx = a.x - b.x, dz = a.z - b.z, dist = Math.hypot(dx, dz);
        if (a === b || a.dead || b.dead || dist > 0.8 || dist < 0.001) continue;
        a.x += dx / dist * (0.8 - dist) / 2; a.z += dz / dist * (0.8 - dist) / 2;
        pushOut(a);
      }
    }
    if (mode === "lobby" && Math.hypot(player.x - PORTAL.x, player.z - PORTAL.z) < 1.1) startMatch();
  } else if (now > modeUntil) enterLobby();
  moveBits(dt);
}

function pose(dt) {
  camera.position.set(player.x, player.dead ? 0.5 : player.y + 1.6 + Math.sin(player.stride) * 0.03, player.z);
  camera.rotation.set(player.pitch, player.yaw, player.dead ? 0.6 : 0);
  hands.visible = !player.dead;
  // Keep hands on screen on tall phones too.
  const reachOut = Math.min(0.34, 0.36 * camera.aspect);
  const spray = (spraying || keys.KeyF) && now >= player.canReady;
  leftHand.position.set(-reachOut, spray ? -0.2 : -0.32, spray ? -0.62 : -0.55);
  player.swing = Math.min(1, player.swing + dt * 4.5);
  const arc = Math.sin(player.swing * Math.PI);
  rightHand.position.set(reachOut - arc * 0.2, -0.36 + arc * 0.1, -0.6 - arc * 0.2);
  rightHand.rotation.set(-0.35 - arc * 1.2, 0, 0.12 + arc * 0.5);
  const paint = paintOf(player);
  if (paint === "rainbow") myCan.body.material.color.setHSL(now / 3 % 1, 0.9, 0.55);
  else myCan.body.material.color.set(paint);

  for (const b of bots) {
    const { body, parts } = b.look;
    body.visible = place === arena && !b.dead;
    if (!body.visible) continue;
    body.position.set(b.x, 0, b.z);
    body.rotation.y = b.yaw;
    if (b.walking) b.stride += dt * 9;
    const kick = b.walking ? Math.sin(b.stride) * 0.6 : 0;
    parts.legL.rotation.x = kick; parts.legR.rotation.x = -kick;
    b.swing = Math.min(1, b.swing + dt * 3.5);
    parts.armR.rotation.x = 0.9 + Math.sin(b.swing * Math.PI) * 1.4;
    parts.armL.rotation.x = b.job && b.job.done > 0 ? 1.6 : 0.5;
    const hp = Math.round(b.hp);
    if (b.tagHp !== hp) { b.tagHp = hp; drawTag(b); }
  }

  if (place === lobby) {
    for (let i = 0; i < 40; i++) {
      const a = i * 0.9 + now * 1.5, r = (i / 40 + now * 0.15) % 1;
      temp.position.set(Math.cos(a) * r * 0.8, 1.25 + Math.sin(a) * r * 1.1, 0.04);
      temp.rotation.set(0, 0, a);
      temp.scale.setScalar(1);
      temp.updateMatrix();
      swirl.setMatrixAt(i, temp.matrix);
      swirl.setColorAt(i, tint.setHSL((i / 40 + now * 0.2) % 1, 0.9, 0.65));
    }
    swirl.instanceMatrix.needsUpdate = true;
    swirl.instanceColor.needsUpdate = true;
  }
}

// ----- Words and buttons on the screen -----

const isTouch = matchMedia("(pointer: coarse)").matches;
function setText(id, text) {
  if ($(id).textContent !== text) $(id).textContent = text;
}
function showScores() {
  const rows = mode === "lobby" ? [] : [...fighters].sort((a, b) => b.score - a.score);
  $("scores").replaceChildren(...rows.map((f) => {
    const li = document.createElement("li");
    if (f.isPlayer) li.className = "me";
    const name = document.createElement("span"), score = document.createElement("span");
    name.textContent = f.name; score.textContent = f.score;
    li.append(name, score);
    return li;
  }));
}
function showTokens() { setText("tokens", `${save.tokens} tokens`); }
function showStatus() {
  $("health").style.width = `${player.hp}%`;
  $("health").classList.toggle("low", player.hp <= 35);
  $("hurt").style.opacity = clamp(0.6 - (now - player.hurtAt) * 1.5, 0, 0.6);
  setText("weapon", (player.weapon || WEAPONS.can).name);
  const wait = Math.ceil(player.canReady - now);
  setText("can", wait > 0 ? `New weapon in ${wait}` : "Paint is ready!");
  if (now > feedUntil) setText("feed", "");

  let hint = "";
  if (player.dead) hint = "Splat! You'll be back in a moment.";
  else if (player.drawing.squares.size) {
    const shape = studyShape(player.drawing.flat());
    const take = isTouch ? "Tap Take" : "Press E";
    hint = shape ? `Looks like: ${WEAPONS[shape.kind].name}. ${take} to pull it off the wall.` : "Keep drawing...";
  } else if (now >= player.canReady && wallAhead()) hint = isTouch ? "Hold Spray and slide to draw a weapon" : "Hold F and look around to draw a weapon";
  else if (mode === "lobby") hint = "Walk into the portal to start a match";
  setText("hint", mode === "over" ? "" : hint);
}

function showShop() {
  $("cans").replaceChildren(...Object.entries(PAINTS).map(([id, p]) => {
    const row = document.createElement("div");
    row.className = "can";
    const pic = document.createElement("i"), name = document.createElement("span"), button = document.createElement("button");
    pic.style.background = p.colour === "rainbow" ? "linear-gradient(#f0433a, #ffd23f, #3fae5a, #2f6bff, #7b4fd6)" : p.colour;
    name.textContent = p.name;
    const mine = id === "rainbow" ? isNumberOne() : save.owned.includes(id);
    button.type = "button";
    button.textContent = save.paint === id ? "Using" : mine ? "Use" : id === "rainbow" ? "Be number one" : `${p.cost} tokens`;
    button.disabled = save.paint === id || (!mine && save.tokens < p.cost);
    button.addEventListener("click", () => {
      if (!mine) { save.tokens -= p.cost; save.owned.push(id); }
      save.paint = id;
      store(); showTokens(); showShop();
    });
    row.append(pic, name, button);
    return row;
  }));
}
function showBoard() {
  $("ranks").replaceChildren(...ranking().map((r, i) => {
    const li = document.createElement("li");
    if (r.name === "You") li.className = "me";
    const name = document.createElement("span"), kills = document.createElement("span");
    name.textContent = `${i + 1}. ${r.name}`; kills.textContent = `${r.kills} kills`;
    li.append(name, kills);
    return li;
  }));
}

$("codeForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const code = $("codeText").value.trim().toUpperCase().replace(/\.+$/, "");
  const gift = Object.hasOwn(CODES, code) ? CODES[code] : 0;
  if (!gift) $("codeSays").textContent = "That code doesn't work.";
  else if (save.codes.includes(code)) $("codeSays").textContent = "You already used that code.";
  else {
    save.codes.push(code);
    save.tokens += gift;
    store(); showTokens();
    $("codeSays").textContent = `You got ${gift} tokens!`;
    $("codeText").value = "";
  }
});

function openPanel(id, fill) {
  pause();
  if (fill) fill();
  $("codeSays").textContent = "";
  $(id).showModal();
}
$("openShop").addEventListener("click", () => openPanel("shop", showShop));
$("openBoard").addEventListener("click", () => openPanel("board", showBoard));
$("openCode").addEventListener("click", () => openPanel("code"));

// ----- Play and pause -----

function pause() {
  paused = true;
  spraying = hitting = false;
  for (const k in keys) keys[k] = false;
  stick.id = null; stick.dx = stick.dy = 0;
  $("start").hidden = false;
  $("hud").hidden = true;
  $("play").textContent = started ? "Keep playing" : "Play";
  $("touch").classList.remove("on");
  if (document.pointerLockElement) document.exitPointerLock();
}
let started = false;
function play() {
  started = true;
  paused = false;
  $("start").hidden = true;
  $("hud").hidden = false;
  $("touch").classList.add("on");
  $("play").blur();
  if (!audio) try { audio = new AudioContext(); } catch { /* no sound */ }
  if (!isTouch) grabMouse();
}
// The mouse hides while you play. If the browser says no, hold the button and drag to look.
function grabMouse() {
  try {
    const asked = $("view").requestPointerLock();
    if (asked) asked.catch(() => {});
  } catch { /* drag to look instead */ }
}
$("play").addEventListener("click", play);
document.addEventListener("pointerlockchange", () => {
  if (!document.pointerLockElement && !paused) pause();
});
addEventListener("blur", () => { if (!paused) pause(); });

addEventListener("keydown", (event) => {
  if (paused || event.ctrlKey || event.metaKey) return;
  if (event.code === "Escape") { pause(); return; }
  if (/^(Space|Arrow)/.test(event.code)) event.preventDefault();
  if (event.repeat) return;
  keys[event.code] = true;
  if (event.code === "Space") jump();
  if (event.code === "KeyE") takeWeapon();
  if (event.code === "KeyR") player.drawing.clear();
  if (event.code === "KeyQ") attack(player);
});
addEventListener("keyup", (event) => { keys[event.code] = false; });

const view = $("view");
view.addEventListener("contextmenu", (event) => event.preventDefault());
view.addEventListener("mousedown", (event) => {
  if (paused || isTouch) return;
  if (event.button === 0) hitting = true;
  if (event.button === 2) spraying = true;
});
addEventListener("mouseup", (event) => {
  if (event.button === 0) hitting = false;
  if (event.button === 2) spraying = false;
});
addEventListener("mousemove", (event) => {
  if (paused || isTouch) return;
  if (document.pointerLockElement || event.buttons) look(event.movementX, event.movementY);
});

// Touch screens: left side walks, right side looks.
const fingers = new Map();
function fingerDown(event, walks) {
  if (paused || event.pointerType === "mouse") return;
  fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (walks && event.clientX < innerWidth / 2 && stick.id === null) {
    Object.assign(stick, { id: event.pointerId, x: event.clientX, y: event.clientY });
  }
}
view.addEventListener("pointerdown", (event) => fingerDown(event, true));
addEventListener("pointermove", (event) => {
  const last = fingers.get(event.pointerId);
  if (!last || paused) return;
  if (stick.id === event.pointerId) {
    stick.dx = clamp((event.clientX - stick.x) / 50, -1, 1);
    stick.dy = clamp((event.clientY - stick.y) / 50, -1, 1);
  } else look(event.clientX - last.x, event.clientY - last.y, 0.005);
  last.x = event.clientX; last.y = event.clientY;
});
for (const name of ["pointerup", "pointercancel"]) {
  addEventListener(name, (event) => {
    fingers.delete(event.pointerId);
    if (stick.id === event.pointerId) { stick.id = null; stick.dx = stick.dy = 0; }
  });
}
function touchButton(id, down, up) {
  $(id).addEventListener("pointerdown", (event) => {
    event.preventDefault();
    $(id).setPointerCapture(event.pointerId);
    fingerDown(event, false);
    down();
  });
  if (up) for (const name of ["pointerup", "pointercancel"]) $(id).addEventListener(name, up);
}
touchButton("tHit", () => { hitting = true; }, () => { hitting = false; });
touchButton("tSpray", () => { spraying = true; }, () => { spraying = false; });
touchButton("tTake", takeWeapon);
touchButton("tJump", jump);

// ----- Go! -----

let last = performance.now();
function frame(time) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (time - last) / 1000);
  last = time;
  if (!paused) step(dt);
  pose(paused ? 0 : dt);
  showStatus();
  renderer.render(scene, camera);
}
checkRainbow();
showTokens();
enterLobby();
requestAnimationFrame(frame);
