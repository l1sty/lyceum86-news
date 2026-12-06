// Volumetric section objects. One WebGL context renders every visible slot in turn
// and copies the frame into the slot's own 2D canvas, so objects scroll with the page.
import * as T from '/game/assets/three.module.min.js';

const MAX = 512;
const COLORS = {
  ceramic: 0xf3f2ef, graphite: 0x2c303c, indigo: 0x5b5df2, lilac: 0xa58cf9,
  mint: 0x3ccf9d, amber: 0xffb63d, coral: 0xff6a6d, sky: 0x4bc0f2, wood: 0xf1d3a6, steel: 0xc8ccd5
};

let renderer, scene, camera, shadowTexture;
const materials = new Map();
const objects = new Map();

function material(key, color, o = {}) {
  if (!materials.has(key)) {
    materials.set(key, new T.MeshPhysicalMaterial({
      color: COLORS[color] ?? color,
      roughness: o.r ?? 0.34,
      metalness: o.m ?? 0,
      clearcoat: o.c ?? 0.85,
      clearcoatRoughness: o.cr ?? 0.16,
      flatShading: !!o.flat,
      side: o.side ?? T.FrontSide,
      transparent: !!o.t,
      opacity: o.o ?? 1,
      depthWrite: o.t ? false : true
    }));
  }
  return materials.get(key);
}

function mesh(geometry, mat, x = 0, y = 0, z = 0) {
  const item = new T.Mesh(geometry, mat);
  item.position.set(x, y, z);
  return item;
}

// Smooth normals that keep hard edges sharper than `angle` (area weighted).
function crease(source, angle = 0.7) {
  const geometry = source.index ? source.toNonIndexed() : source;
  if (geometry !== source) source.dispose();
  geometry.deleteAttribute('uv');
  const p = geometry.attributes.position.array;
  const faces = p.length / 9;
  const faceNormals = new Float32Array(faces * 3);
  const keys = new Array(faces * 3);
  const buckets = new Map();
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let f = 0; f < faces; f++) {
    a.fromArray(p, f * 9); b.fromArray(p, f * 9 + 3); c.fromArray(p, f * 9 + 6);
    b.sub(a); c.sub(a); b.cross(c);
    b.toArray(faceNormals, f * 3);
    for (let k = 0; k < 3; k++) {
      const i = f * 9 + k * 3;
      const key = Math.round(p[i] * 1e4) + '_' + Math.round(p[i + 1] * 1e4) + '_' + Math.round(p[i + 2] * 1e4);
      keys[f * 3 + k] = key;
      let list = buckets.get(key);
      if (!list) buckets.set(key, list = []);
      list.push(f);
    }
  }
  const limit = Math.cos(angle);
  const normals = new Float32Array(p.length);
  const own = new T.Vector3(), other = new T.Vector3(), sum = new T.Vector3();
  for (let f = 0; f < faces; f++) {
    own.fromArray(faceNormals, f * 3).normalize();
    for (let k = 0; k < 3; k++) {
      sum.set(0, 0, 0);
      for (const o of buckets.get(keys[f * 3 + k])) {
        other.fromArray(faceNormals, o * 3);
        const length = other.length();
        if (length && other.dot(own) / length >= limit) sum.add(other);
      }
      if (!sum.lengthSq()) sum.copy(own);
      sum.normalize().toArray(normals, f * 9 + k * 3);
    }
  }
  geometry.setAttribute('normal', new T.BufferAttribute(normals, 3));
  return geometry;
}

function roundRect(w, h, r) {
  const s = new T.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function extrude(shape, depth, bevel, segments = 5) {
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: Math.max(depth, 0.001), bevelEnabled: true, bevelThickness: bevel,
    bevelSize: bevel, bevelSegments: segments, curveSegments: 14
  });
  geometry.center();
  return crease(geometry);
}

function roundedBox(w, h, d, r) {
  const bevel = Math.min(r * 0.55, d * 0.45, w * 0.45, h * 0.45);
  const W = w - bevel * 2, H = h - bevel * 2;
  const corner = Math.max(0.002, Math.min(r - bevel, W / 2 - 0.001, H / 2 - 0.001));
  return extrude(roundRect(W, H, corner), d - bevel * 2, bevel);
}

const lathe = (points, segments = 56) =>
  new T.LatheGeometry(points.map(([x, y]) => new T.Vector2(x, y)), segments);

/* ---------- object builders ---------- */

function megaphone() {
  const g = new T.Group();
  const bell = lathe([[0.26, -0.55], [0.3, -0.45], [0.42, -0.12], [0.6, 0.24], [0.8, 0.52], [0.86, 0.6]]);
  g.add(mesh(bell, material('ceramic', 'ceramic')));
  g.add(mesh(bell, material('coral-inside', 'coral', { side: T.BackSide, c: 0.25, r: 0.5 })));
  const rim = mesh(new T.TorusGeometry(0.86, 0.06, 18, 72), material('ceramic', 'ceramic'), 0, 0.6, 0);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  g.add(mesh(new T.CylinderGeometry(0.3, 0.3, 0.44, 40), material('coral', 'coral'), 0, -0.76, 0));
  g.add(mesh(new T.SphereGeometry(0.3, 40, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), material('coral', 'coral'), 0, -0.97, 0));
  const handle = mesh(roundedBox(0.5, 0.2, 0.24, 0.09), material('graphite', 'graphite', { r: 0.5, c: 0.3 }), 0.46, -0.72, 0);
  g.add(handle);
  return { model: g, rest: [0, -0.62, -Math.PI / 2 + 0.32] };
}

function bars() {
  const g = new T.Group();
  g.add(mesh(roundedBox(2.1, 0.22, 1.1, 0.1), material('ceramic', 'ceramic'), 0, -0.6, 0));
  for (const [x, h, color] of [[-0.62, 0.72, 'sky'], [0, 1.34, 'indigo'], [0.62, 1, 'mint']]) {
    g.add(mesh(roundedBox(0.46, h, 0.46, 0.13), material(color, color), x, -0.49 + h / 2, 0));
  }
  return { model: g, rest: [0.34, -0.56, 0] };
}

let bubbleGeometry, tailGeometry;
function bubbleParts(color, dots) {
  bubbleGeometry ||= roundedBox(1.9, 1.3, 0.5, 0.5);
  if (!tailGeometry) {
    const tail = new T.Shape();
    tail.moveTo(-0.62, -0.25); tail.lineTo(-0.12, -0.25); tail.lineTo(-0.78, -0.92); tail.lineTo(-0.62, -0.25);
    tailGeometry = extrude(tail, 0.24, 0.12, 4);
  }
  const g = new T.Group();
  g.add(mesh(bubbleGeometry, material(color, color)));
  const tail = mesh(tailGeometry, material(color, color), -0.42, -0.52, 0);
  g.add(tail);
  if (dots) {
    const dot = new T.SphereGeometry(0.13, 28, 16);
    for (const x of [-0.44, 0, 0.44]) {
      const d = mesh(dot, material('ceramic', 'ceramic'), x, 0.04, 0.25);
      d.scale.z = 0.55;
      g.add(d);
    }
  }
  return g;
}
function bubble() {
  return { model: bubbleParts('lilac', true), rest: [0.08, 0.42, 0.04] };
}
function bubbles() {
  const g = new T.Group();
  const back = bubbleParts('sky', false);
  back.scale.set(-0.7, 0.7, 0.7);
  back.position.set(0.82, 0.55, -0.5);
  g.add(back, bubbleParts('lilac', true));
  return { model: g, rest: [0.1, 0.38, 0.03] };
}

function magnifier() {
  const g = new T.Group();
  g.add(mesh(new T.TorusGeometry(0.56, 0.14, 26, 72), material('amber', 'amber')));
  const lens = mesh(new T.CylinderGeometry(0.56, 0.56, 0.05, 56),
    material('glass', 'sky', { t: true, o: 0.32, r: 0.04, c: 1, cr: 0.04 }));
  lens.rotation.x = Math.PI / 2;
  g.add(lens);
  const dir = new T.Vector2(Math.SQRT1_2, -Math.SQRT1_2);
  const collar = mesh(new T.CylinderGeometry(0.17, 0.17, 0.2, 32), material('amber', 'amber'), dir.x * 0.74, dir.y * 0.74, 0);
  collar.rotation.z = Math.PI / 4;
  const handle = mesh(new T.CapsuleGeometry(0.15, 0.72, 10, 24), material('graphite', 'graphite', { r: 0.5, c: 0.3 }), dir.x * 1.2, dir.y * 1.2, 0);
  handle.rotation.z = Math.PI / 4;
  g.add(collar, handle);
  return { model: g, rest: [0.16, -0.48, 0] };
}

function bell() {
  const g = new T.Group();
  g.add(mesh(lathe([[0, -0.55], [0.78, -0.55], [0.82, -0.5], [0.78, -0.44], [0.62, -0.32], [0.5, -0.1],
    [0.44, 0.2], [0.4, 0.52], [0.34, 0.76], [0.24, 0.9], [0.12, 0.96], [0, 0.98]]), material('amber', 'amber')));
  g.add(mesh(new T.TorusGeometry(0.11, 0.045, 14, 32), material('ceramic', 'ceramic'), 0, 1.06, 0));
  g.add(mesh(new T.SphereGeometry(0.17, 32, 20), material('ceramic', 'ceramic'), 0, -0.68, 0));
  return { model: g, rest: [0.12, 0, 0.24] };
}

function pencil() {
  const g = new T.Group();
  g.add(mesh(new T.CylinderGeometry(0.2, 0.2, 1.5, 6), material('amber-flat', 'amber', { flat: true })));
  g.add(mesh(new T.ConeGeometry(0.2, 0.42, 6), material('wood', 'wood', { flat: true, c: 0.2, r: 0.6 }), 0, 0.96, 0));
  g.add(mesh(new T.ConeGeometry(0.072, 0.15, 18), material('graphite', 'graphite', { r: 0.5, c: 0.3 }), 0, 1.096, 0));
  g.add(mesh(new T.CylinderGeometry(0.206, 0.206, 0.2, 36), material('steel', 'steel', { m: 1, r: 0.28, c: 0.4 }), 0, -0.85, 0));
  g.add(mesh(new T.CylinderGeometry(0.2, 0.2, 0.22, 36), material('coral', 'coral'), 0, -1.06, 0));
  g.add(mesh(new T.SphereGeometry(0.2, 36, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), material('coral', 'coral'), 0, -1.17, 0));
  return { model: g, rest: [0.3, 0.25, -0.78] };
}

function heart() {
  const s = new T.Shape();
  s.moveTo(5, 5); s.bezierCurveTo(5, 5, 4, 0, 0, 0); s.bezierCurveTo(-6, 0, -6, 7, -6, 7);
  s.bezierCurveTo(-6, 11, -3, 15.4, 5, 19); s.bezierCurveTo(12, 15.4, 16, 11, 16, 7);
  s.bezierCurveTo(16, 7, 16, 0, 10, 0); s.bezierCurveTo(7, 0, 5, 5, 5, 5);
  const geometry = extrude(s, 3, 3.2, 8);
  geometry.scale(0.1, 0.1, 0.1);
  geometry.rotateZ(Math.PI);
  return { model: mesh(geometry, material('coral', 'coral')), rest: [0.1, -0.36, 0.06] };
}

function hat() {
  const g = new T.Group();
  g.add(mesh(lathe([[0, -0.03], [0.6, -0.03], [0.92, -0.01], [1.1, 0.02], [1.13, 0.07], [1.08, 0.09], [0.95, 0.04],
    [0.66, 0.08], [0.58, 0.13], [0.55, 0.32], [0.52, 0.68], [0.46, 0.82], [0.34, 0.84], [0.18, 0.76], [0, 0.72]], 64),
  material('felt', 'graphite', { r: 0.62, c: 0.12, cr: 0.5 })));
  g.add(mesh(new T.CylinderGeometry(0.562, 0.585, 0.17, 64, 1, true), material('band', 'coral', { side: T.DoubleSide, r: 0.45, c: 0.3 }), 0, 0.215, 0));
  return { model: g, rest: [0.36, 0, -0.12] };
}

const PIPS = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]
};
const FACES = [
  [[0, 0, 1], [1, 0, 0], [0, 1, 0], 5], [[0, 0, -1], [-1, 0, 0], [0, 1, 0], 2],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1], 6], [[0, -1, 0], [1, 0, 0], [0, 0, 1], 1],
  [[1, 0, 0], [0, 0, -1], [0, 1, 0], 3], [[-1, 0, 0], [0, 0, 1], [0, 1, 0], 4]
];
let dieGeometry, pipGeometry;
function cap() {
  const g = new T.Group();
  const dark = material('felt', 'graphite', { r: 0.62, c: 0.12, cr: 0.5 });
  const board = mesh(roundedBox(1.9, 0.1, 1.9, 0.05), material('graphite', 'graphite', { r: 0.5, c: 0.3 }), 0, 0.36, 0);
  board.rotation.y = Math.PI / 4;
  g.add(board, mesh(new T.CylinderGeometry(0.62, 0.68, 0.5, 56), dark, 0, 0.06, 0));
  const gold = material('amber', 'amber');
  g.add(mesh(new T.CylinderGeometry(0.1, 0.1, 0.06, 28), gold, 0, 0.44, 0));
  const cord = mesh(new T.CylinderGeometry(0.024, 0.024, 1.22, 10), gold, 0, 0.44, 0.61);
  cord.rotation.x = Math.PI / 2;
  g.add(cord, mesh(new T.CylinderGeometry(0.024, 0.024, 0.56, 10), gold, 0, 0.16, 1.22));
  g.add(mesh(new T.CylinderGeometry(0.06, 0.12, 0.34, 20), gold, 0, -0.26, 1.22));
  return { model: g, rest: [0.3, -0.55, 0] };
}

function house() {
  const g = new T.Group();
  g.add(mesh(roundedBox(1.9, 0.14, 1.5, 0.07), material('mint', 'mint'), 0, -0.86, 0));
  g.add(mesh(roundedBox(1.34, 1, 1.04, 0.1), material('ceramic', 'ceramic'), 0, -0.29, 0));
  const ridge = new T.Shape();
  ridge.moveTo(-0.86, 0); ridge.lineTo(0.86, 0); ridge.lineTo(0, 0.7); ridge.lineTo(-0.86, 0);
  g.add(mesh(extrude(ridge, 1.04, 0.07, 4), material('coral', 'coral'), 0, 0.53, 0));
  g.add(mesh(roundedBox(0.2, 0.44, 0.2, 0.05), material('graphite', 'graphite', { r: 0.5, c: 0.3 }), 0.44, 0.72, -0.18));
  g.add(mesh(roundedBox(0.32, 0.52, 0.08, 0.07), material('indigo', 'indigo'), 0, -0.53, 0.53));
  const pane = material('glass-window', 'sky', { r: 0.08, c: 1, cr: 0.05 });
  for (const x of [-0.42, 0.42]) g.add(mesh(roundedBox(0.26, 0.26, 0.06, 0.05), pane, x, -0.16, 0.53));
  return { model: g, rest: [0.2, -0.56, 0] };
}

function dice() {
  const g = new T.Group();
  dieGeometry ||= roundedBox(1.2, 1.2, 1.2, 0.28);
  pipGeometry ||= new T.SphereGeometry(0.115, 22, 12);
  g.add(mesh(dieGeometry, material('mint', 'mint')));
  const normal = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3();
  for (const [n, a, b, count] of FACES) {
    normal.fromArray(n); u.fromArray(a); v.fromArray(b);
    for (const [x, y] of PIPS[count]) {
      const pip = mesh(pipGeometry, material(count === 1 ? 'coral' : 'ceramic', count === 1 ? 'coral' : 'ceramic'));
      pip.position.copy(normal).multiplyScalar(0.6).addScaledVector(u, x * 0.3).addScaledVector(v, y * 0.3);
      pip.scale.setScalar(count === 1 ? 1.7 : 1);
      pip.scale.multiply(new T.Vector3(1 - Math.abs(n[0]) * 0.6, 1 - Math.abs(n[1]) * 0.6, 1 - Math.abs(n[2]) * 0.6));
      g.add(pip);
    }
  }
  return { model: g, rest: [0.52, -0.62, 0.1] };
}

function trophy() {
  const g = new T.Group();
  const gold = material('gold', 'amber', { m: 0.55, r: 0.26, c: 0.9 });
  g.add(mesh(lathe([[0, 0.02], [0.3, 0.04], [0.5, 0.16], [0.62, 0.42], [0.66, 0.8], [0.68, 0.86], [0.6, 0.86],
    [0.56, 0.5], [0.44, 0.24], [0.2, 0.12], [0, 0.1]], 64), gold, 0, 0.1, 0));
  for (const side of [-1, 1]) {
    const handle = mesh(new T.TorusGeometry(0.22, 0.055, 16, 40, Math.PI * 1.15), gold, side * 0.64, 0.66, 0);
    handle.rotation.z = side > 0 ? -Math.PI * 0.575 : Math.PI * 0.425;
    g.add(handle);
  }
  g.add(mesh(new T.CylinderGeometry(0.09, 0.13, 0.36, 28), gold, 0, -0.06, 0));
  g.add(mesh(new T.CylinderGeometry(0.3, 0.34, 0.08, 40), gold, 0, -0.27, 0));
  g.add(mesh(roundedBox(0.92, 0.32, 0.62, 0.08), material('graphite', 'graphite', { r: 0.5, c: 0.3 }), 0, -0.48, 0));
  g.add(mesh(roundedBox(0.46, 0.12, 0.04, 0.04), gold, 0, -0.48, 0.32));
  return { model: g, rest: [0.22, -0.4, 0] };
}

function star() {
  const shape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.42 : 1, a = Math.PI / 2 + i * Math.PI / 5;
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  return { model: mesh(extrude(shape, 0.18, 0.14, 5), material('lilac', 'lilac')), rest: [0.16, -0.5, 0.08] };
}

function calendarPage() {
  const g = new T.Group();
  g.add(mesh(roundedBox(1.6, 1.46, 0.34, 0.16), material('ceramic', 'ceramic'), 0, -0.1, 0));
  g.add(mesh(roundedBox(1.6, 0.44, 0.4, 0.16), material('coral', 'coral'), 0, 0.5, 0));
  for (const x of [-0.42, 0.42]) {
    const ring = mesh(new T.TorusGeometry(0.11, 0.045, 14, 32), material('graphite', 'graphite', { r: 0.5, c: 0.3 }), x, 0.76, 0);
    ring.rotation.y = Math.PI / 2;
    g.add(ring);
  }
  const cell = roundedBox(0.3, 0.24, 0.06, 0.06);
  [[-0.44, -0.04], [0, -0.04], [0.44, -0.04], [-0.44, -0.4], [0, -0.4], [0.44, -0.4]].forEach(([x, y], i) =>
    g.add(mesh(cell, i === 4 ? material('indigo', 'indigo') : material('steel-soft', 'steel', { r: 0.4, c: 0.5 }), x, y, 0.18)));
  return { model: g, rest: [0.24, -0.5, 0] };
}

const BUILDERS = { news: megaphone, polls: bars, feedback: bubble, community: bubbles, status: magnifier,
  bell, editor: pencil, heart, hat, cap, house, dice, trophy, star, calendar: calendarPage };
export const KINDS = Object.keys(BUILDERS);

function object(kind) {
  if (objects.has(kind)) return objects.get(kind);
  const { model, rest } = BUILDERS[kind]();
  const fit = new T.Group(), restGroup = new T.Group(), spin = new T.Group(), root = new T.Group();
  const sphere = new T.Box3().setFromObject(model).getBoundingSphere(new T.Sphere());
  model.position.sub(sphere.center);
  fit.add(model);
  fit.scale.setScalar(1.12 / sphere.radius);
  restGroup.rotation.set(...rest);
  restGroup.add(fit);
  spin.add(restGroup);
  const bounds = new T.Box3().setFromObject(spin);
  const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({
    map: shadowTexture, transparent: true, depthWrite: false, toneMapped: false
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = bounds.min.y - 0.06;
  shadow.scale.set((bounds.max.x - bounds.min.x) * 1.05, (bounds.max.z - bounds.min.z) * 0.9 + 0.35, 1);
  root.add(spin, shadow);
  const entry = { root, spin, shadow };
  objects.set(kind, entry);
  return entry;
}

function studio() {
  const room = new T.Scene();
  room.add(new T.Mesh(new T.BoxGeometry(14, 14, 14), new T.MeshBasicMaterial({ color: 0x24262d, side: T.BackSide })));
  const panel = (w, h, power, color, x, y, z) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({
      color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide
    }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  panel(6, 3.4, 5.2, 0xffffff, -3, 4.6, 3.4);
  panel(1.8, 6.5, 2.4, 0xdce6ff, 5.8, 0.8, -1.4);
  panel(9, 2.2, 0.8, 0xfff0dc, 0, -6, 1);
  panel(3, 2.6, 1.3, 0xffffff, 0.6, 1.2, 6.2);
  return room;
}

function disposeTree(root) {
  root.traverse(item => item.geometry?.dispose());
}

function setup() {
  if (renderer) return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = MAX;
  renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power', premultipliedAlpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(MAX, MAX, false);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor(0x000000, 0);
  scene = new T.Scene();
  const pmrem = new T.PMREMGenerator(renderer);
  const room = studio();
  scene.environment = pmrem.fromScene(room, 0.035).texture;
  pmrem.dispose();
  room.traverse(item => { item.geometry?.dispose(); item.material?.dispose(); });
  const key = new T.DirectionalLight(0xffffff, 1.5);
  key.position.set(-3, 5, 4);
  const rim = new T.DirectionalLight(0xc4d6ff, 1);
  rim.position.set(4, 2, -3);
  scene.add(key, rim);
  camera = new T.PerspectiveCamera(26, 1, 0.1, 40);
  camera.position.set(0, 0.6, 6.4);
  camera.lookAt(0, -0.04, 0);
  const shade = document.createElement('canvas');
  shade.width = shade.height = 128;
  const ctx = shade.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(0,0,0,.62)');
  gradient.addColorStop(0.42, 'rgba(0,0,0,.26)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  shadowTexture = new T.CanvasTexture(shade);
}

function teardown() {
  if (!renderer) return;
  for (const { root } of objects.values()) disposeTree(root);
  objects.clear();
  bubbleGeometry = tailGeometry = dieGeometry = pipGeometry = null;
  for (const m of materials.values()) m.dispose();
  materials.clear();
  scene.environment?.dispose();
  shadowTexture?.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  renderer = scene = camera = shadowTexture = null;
}

function paint(kind, width, height, state, target) {
  const entry = object(kind);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  entry.root.position.y = state.lift;
  entry.spin.rotation.set(state.rx, state.ry, 0);
  const squash = state.s;
  entry.spin.scale.set(1 + (1 - squash) * 0.55, squash, 1 + (1 - squash) * 0.55);
  entry.shadow.material.opacity = Math.max(0.2, 1 - state.lift * 4) * (state.dark ? 0.95 : 0.6);
  entry.shadow.scale.x = Math.abs(entry.shadow.scale.x);
  scene.add(entry.root);
  renderer.setViewport(0, 0, width, height);
  renderer.setScissor(0, 0, width, height);
  renderer.setScissorTest(true);
  renderer.render(scene, camera);
  scene.remove(entry.root);
  target.clearRect(0, 0, width, height);
  target.drawImage(renderer.domElement, 0, MAX - height, width, height, 0, 0, width, height);
}

// Used by tools/render_objects.py to pre-render the light-mode images.
export function snapshot(kind, size = 320) {
  setup();
  const out = document.createElement('canvas');
  out.width = out.height = size;
  paint(kind, size, size, { lift: 0, rx: 0, ry: 0, s: 1, dark: true }, out.getContext('2d'));
  return out.toDataURL('image/webp', 0.9);
}

/* ---------- live stage ---------- */

export function start({ reduced = false, onDegrade = () => {}, haptic = () => {} } = {}) {
  setup();
  const slots = new Set();
  let raf = 0, last = 0, clock = 0, dprCap = 2, slowFrames = 0, sampled = 0, alive = true;
  const dark = () => document.documentElement.dataset.scheme !== 'light';

  const visibility = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const slot = entry.target._slot;
      if (!slot) continue;
      slot.visible = entry.isIntersecting;
      if (slot.visible) { slot.dirty = true; wake(); }
    }
  }, { rootMargin: '60px' });
  const sizes = new ResizeObserver(entries => {
    for (const entry of entries) {
      const slot = entry.target._slot;
      if (slot) { measure(slot); wake(); }
    }
  });

  function measure(slot) {
    const rect = slot.el.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, dprCap);
    const w = Math.min(MAX, Math.round(rect.width * ratio));
    const h = Math.min(MAX, Math.round(rect.height * ratio));
    if (w !== slot.w || h !== slot.h) {
      slot.w = slot.canvas.width = w;
      slot.h = slot.canvas.height = h;
    }
    slot.dirty = true;
  }

  function reset(slot) {
    Object.assign(slot, { rx: 0, vx: 0, ry: 0, vy: 0, s: 1, vs: 0, lift: 0, tx: 0, ty: 0, pressed: false, drag: null, dirty: true });
  }

  function mount(el) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    el.append(canvas);
    const slot = { el, canvas, ctx: canvas.getContext('2d'), kind: el.dataset.object, w: 0, h: 0,
      visible: false, live: false, hero: el.hasAttribute('data-interactive'), phase: Math.random() * 6 };
    reset(slot);
    el._slot = slot;
    const host = slot.hero ? el : el.closest('button, a') || el;
    slot.host = host;
    slot.listeners = slot.hero ? heroListeners(slot) : hostListeners(slot);
    for (const [type, fn] of slot.listeners) host.addEventListener(type, fn, { passive: true });
    slots.add(slot);
    visibility.observe(el);
    sizes.observe(el);
    measure(slot);
  }

  function unmount(slot) {
    visibility.unobserve(slot.el);
    sizes.unobserve(slot.el);
    for (const [type, fn] of slot.listeners) slot.host.removeEventListener(type, fn);
    slot.canvas.remove();
    slot.el.classList.remove('is-live');
    delete slot.el._slot;
    slots.delete(slot);
  }

  function hostListeners(slot) {
    const release = () => { if (slot.pressed) { slot.pressed = false; slot.vy += 6; wake(); } };
    return [
      ['pointerdown', () => { slot.pressed = true; wake(); }],
      ['pointerup', release], ['pointercancel', release],
      ['pointerleave', () => { release(); slot.tx = slot.ty = 0; wake(); }],
      ['pointermove', event => {
        if (event.pointerType !== 'mouse') return;
        const r = slot.host.getBoundingClientRect();
        slot.ty = ((event.clientX - r.left) / r.width - 0.5) * 0.7;
        slot.tx = ((event.clientY - r.top) / r.height - 0.5) * 0.4;
        wake();
      }]
    ];
  }

  function heroListeners(slot) {
    return [
      ['pointerdown', event => {
        slot.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: event.clientX, time: event.timeStamp, moved: 0 };
        slot.pressed = true;
        try { slot.el.setPointerCapture(event.pointerId); } catch {}
        haptic('soft');
        wake();
      }],
      ['pointermove', event => {
        const d = slot.drag;
        if (!d || d.id !== event.pointerId) return;
        const dx = event.clientX - d.x, dy = event.clientY - d.y;
        const dt = Math.max(8, event.timeStamp - d.time) / 1000;
        d.x = event.clientX; d.y = event.clientY; d.time = event.timeStamp;
        d.moved += Math.abs(dx) + Math.abs(dy);
        if (d.moved > 6) slot.pressed = false;
        slot.ry += dx * 0.014;
        slot.vy = dx * 0.014 / dt;
        slot.rx = Math.max(-0.5, Math.min(0.5, slot.rx + dy * 0.006));
        wake();
      }],
      ['pointerup', event => finishDrag(slot, event)],
      ['pointercancel', event => finishDrag(slot, event, true)]
    ];
  }

  function finishDrag(slot, event, cancelled) {
    const d = slot.drag;
    if (!d || d.id !== event.pointerId) return;
    slot.drag = null;
    slot.pressed = false;
    slot.ry = Math.atan2(Math.sin(slot.ry), Math.cos(slot.ry));
    if (!cancelled && d.moved <= 6) {
      slot.vs -= 5;
      slot.vy += 9;
      haptic('light');
    }
    wake();
  }

  function spring(slot, key, velocity, target, k, c, dt) {
    const steps = Math.ceil(dt / 0.008);
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      slot[velocity] += (-k * (slot[key] - target) - c * slot[velocity]) * h;
      slot[key] += slot[velocity] * h;
    }
    return Math.abs(slot[key] - target) > 0.0005 || Math.abs(slot[velocity]) > 0.001;
  }

  function step(slot, dt) {
    const idle = (slot.hero || slot.el.hasAttribute('data-idle')) && !reduced;
    let moving = idle;
    if (reduced) {
      // Direct manipulation only: no springs or idle loops.
      slot.vs = slot.vx = 0;
      slot.s = 1;
      if (!slot.drag) { slot.vy = 0; }
      slot.lift = 0;
      return false;
    }
    if (!slot.drag) {
      const targetY = (idle ? Math.sin(clock * 0.55 + slot.phase) * 0.22 : 0) + slot.ty;
      moving = spring(slot, 'ry', 'vy', targetY, 26, 6, dt) || moving;
      moving = spring(slot, 'rx', 'vx', slot.tx, 30, 8, dt) || moving;
    } else moving = true;
    moving = spring(slot, 's', 'vs', slot.pressed ? 0.9 : 1, 620, 20, dt) || moving;
    slot.lift = idle ? Math.sin(clock * 1.15 + slot.phase) * 0.06 : 0;
    return moving;
  }

  function frame(now) {
    raf = 0;
    if (!alive || document.hidden) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    clock += dt;
    let active = false;
    const scheme = dark();
    for (const slot of slots) {
      if (!slot.visible || !slot.w || !slot.h) continue;
      const moving = step(slot, dt);
      if (moving || slot.dirty) {
        try {
          paint(slot.kind, slot.w, slot.h, { lift: slot.lift, rx: slot.rx, ry: slot.ry, s: slot.s, dark: scheme }, slot.ctx);
        } catch (error) { degrade(); return; }
        slot.dirty = false;
        if (!slot.live) { slot.live = true; slot.el.classList.add('is-live'); }
      }
      active ||= moving;
    }
    if (active) {
      watchdog(dt);
      raf = requestAnimationFrame(frame);
    } else last = 0;
  }

  // Falls back to a lower pixel ratio, then to static images, when frames stay slow.
  function watchdog(dt) {
    sampled++;
    if (dt > 1 / 34) slowFrames++;
    if (sampled < 90) return;
    if (slowFrames > 45) {
      if (dprCap > 1) {
        dprCap = 1;
        slots.forEach(measure);
      } else { degrade(); return; }
    }
    sampled = slowFrames = 0;
  }

  function degrade() {
    stop();
    onDegrade();
  }

  function wake() {
    if (alive && !raf && !document.hidden) raf = requestAnimationFrame(frame);
  }

  function sync() {
    if (!alive) return;
    for (const slot of [...slots]) if (!slot.el.isConnected) unmount(slot);
    for (const el of document.querySelectorAll('[data-object]')) {
      const kind = el.dataset.object;
      if (!Object.hasOwn(BUILDERS, kind)) continue;
      const slot = el._slot;
      if (!slot) mount(el);
      else if (slot.kind !== kind) {
        slot.kind = kind;
        slot.live = false;
        slot.el.classList.remove('is-live');
        reset(slot);
      }
    }
    wake();
  }

  let queued = false;
  const watcher = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; sync(); });
  });
  watcher.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-object', 'hidden', 'data-idle'] });
  const onVisible = () => { if (!document.hidden) { slots.forEach(s => s.dirty = true); wake(); } };
  document.addEventListener('visibilitychange', onVisible);
  const lost = event => { event.preventDefault(); degrade(); };
  renderer.domElement.addEventListener('webglcontextlost', lost);
  sync();

  function stop() {
    if (!alive) return;
    alive = false;
    cancelAnimationFrame(raf);
    watcher.disconnect();
    visibility.disconnect();
    sizes.disconnect();
    document.removeEventListener('visibilitychange', onVisible);
    renderer?.domElement.removeEventListener('webglcontextlost', lost);
    for (const slot of [...slots]) unmount(slot);
    teardown();
  }

  return {
    sync,
    repaint() { slots.forEach(s => s.dirty = true); wake(); },
    // A short spin and squash, e.g. when a bottom-nav tab becomes active.
    nudge(el) {
      const slot = el?._slot;
      if (!slot || reduced) return;
      slot.vy += 11;
      slot.vs -= 4;
      wake();
    },
    setReduced(value) { reduced = value; slots.forEach(reset); wake(); },
    stop
  };
}
