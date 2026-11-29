'use strict';
// Modèles 3D procéduraux : chaque bâtiment est fusionné en une seule géométrie à couleurs de sommets.
THREE.ColorManagement.legacyMode = false; // couleurs sRGB, éclairage linéaire
const M = {};
M.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.0 });
M.cache = new Map();

const COL = {
  stone: '#d9cdb0', stone2: '#c4b696', marble: '#efe9dc', plaster: '#e3cf9f', plaster2: '#d8b98a', white: '#efe6d2',
  terra: '#b4532e', terra2: '#9e4527', wood: '#7d5433', dwood: '#5a3a22', thatch: '#c8a55a', cloth: '#e6dcc0',
  stripe: '#b0473a', dirt: '#a88a5e', paving: '#cbbd98', water: '#4b8fbf', bronze: '#a77b3a', leaf: '#4f7a35',
  dleaf: '#3f5f2a', wheat: '#d9b44a', red: '#a8322a', blue: '#3b5f8f', dark: '#3f2a1a', skin: '#d9a27a', char: '#3e3630',
};

const GEO = (() => {
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
  const cyl8 = new THREE.CylinderGeometry(1, 1, 1, 8); cyl8.translate(0, 0.5, 0);
  const cyl16 = new THREE.CylinderGeometry(1, 1, 1, 16); cyl16.translate(0, 0.5, 0);
  const pyr = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4); pyr.rotateY(Math.PI / 4); pyr.translate(0, 0.5, 0);
  const cone8 = new THREE.ConeGeometry(1, 1, 8); cone8.translate(0, 0.5, 0);
  const sph = new THREE.SphereGeometry(1, 10, 7);
  const dodeca = new THREE.DodecahedronGeometry(1, 0);
  const sh = new THREE.Shape(); sh.moveTo(-0.5, 0); sh.lineTo(0.5, 0); sh.lineTo(0, 1); sh.lineTo(-0.5, 0);
  const gable = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false });
  gable.translate(0, 0, -0.5); gable.rotateY(Math.PI / 2);
  return { box, cyl8, cyl16, pyr, cone8, sph, dodeca, gable };
})();

// --- Assemblage ---
function part(parts, geo, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) {
  parts.push({ geo, color, x, y, z, sx, sy, sz, ry, rx, rz });
}
const Bx = (p, w, h, d, c, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => part(p, GEO.box, c, x, y, z, w, h, d, ry, rx, rz);
const Cy = (p, r, h, c, x = 0, y = 0, z = 0, seg = 8) => part(p, seg > 8 ? GEO.cyl16 : GEO.cyl8, c, x, y, z, r, h, r);
const Py = (p, w, h, d, c, x = 0, y = 0, z = 0) => part(p, GEO.pyr, c, x, y, z, w, h, d);
const Ga = (p, len, h, wid, c, x = 0, y = 0, z = 0, ry = 0) => part(p, GEO.gable, c, x, y, z, len, h, wid, ry);
const Sp = (p, r, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => part(p, GEO.sph, c, x, y, z, r * sx, r * sy, r * sz);

M.merge = function (parts) {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), pv = new THREE.Vector3(), c = new THREE.Color();
  const gs = []; let total = 0;
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    e.set(p.rx, p.ry, p.rz); q.setFromEuler(e);
    m4.compose(pv.set(p.x, p.y, p.z), q, s.set(p.sx, p.sy, p.sz));
    g.applyMatrix4(m4);
    gs.push([g, p.color]); total += g.attributes.position.count;
  }
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let o = 0;
  for (const [g, color] of gs) {
    c.set(color);
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    for (let i = 0; i < n; i++) { col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b; }
    o += n; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
};

// Secteur annulaire (gradins du théâtre), ouvert vers +z
function annulus(ri, ro, h) {
  const s = new THREE.Shape();
  s.absarc(0, 0, ro, 0, Math.PI, false);
  s.lineTo(-ri, 0);
  s.absarc(0, 0, ri, Math.PI, 0, true);
  s.lineTo(ro, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 20 });
  g.rotateX(-Math.PI / 2);
  return g;
}

// --- Bâtiments ---
const BUILD = {};

BUILD.house = function (level) {
  const p = [];
  switch (level) {
    case 0:
      Bx(p, 0.9, 0.02, 0.9, COL.dirt);
      Bx(p, 0.04, 0.32, 0.04, COL.dwood, 0.28, 0, 0.28);
      Bx(p, 0.22, 0.12, 0.03, '#c8a878', 0.28, 0.2, 0.3);
      for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) Bx(p, 0.03, 0.08, 0.03, COL.wood, x, 0, z);
      break;
    case 1:
      Bx(p, 0.86, 0.02, 0.86, COL.dirt);
      Py(p, 0.6, 0.48, 0.6, COL.cloth, -0.05, 0.02, -0.05);
      Bx(p, 0.12, 0.2, 0.01, COL.dark, -0.05, 0.02, 0.25);
      Cy(p, 0.07, 0.03, COL.char, 0.28, 0.02, 0.3);
      Bx(p, 0.12, 0.08, 0.1, COL.wood, 0.3, 0.02, -0.28);
      break;
    case 2:
      Bx(p, 0.9, 0.02, 0.9, COL.dirt);
      Py(p, 0.74, 0.58, 0.74, COL.cloth, -0.04, 0.02, -0.04);
      Py(p, 0.34, 0.27, 0.34, COL.stripe, -0.04, 0.335, -0.04);
      Bx(p, 0.14, 0.24, 0.01, COL.dark, -0.04, 0.02, 0.33);
      Py(p, 0.3, 0.26, 0.3, '#d6c7a0', 0.3, 0.02, 0.3);
      Cy(p, 0.05, 0.12, COL.terra, -0.36, 0.02, 0.34);
      break;
    case 3:
      Bx(p, 0.92, 0.02, 0.92, COL.dirt);
      Bx(p, 0.66, 0.38, 0.6, '#8a6a45', 0, 0.02, -0.04);
      Py(p, 0.82, 0.32, 0.76, COL.thatch, 0, 0.4, -0.04);
      Bx(p, 0.16, 0.24, 0.02, COL.dark, 0.05, 0.02, 0.27);
      Bx(p, 0.1, 0.08, 0.02, COL.dark, -0.2, 0.2, 0.27);
      for (let i = 0; i < 3; i++) Cy(p, 0.035, 0.28, COL.wood, -0.36 + i * 0.07, 0.02, 0.38);
      break;
    case 4:
      Bx(p, 0.94, 0.02, 0.94, COL.paving);
      Bx(p, 0.76, 0.5, 0.7, COL.plaster, 0, 0.02, -0.04);
      Bx(p, 0.78, 0.05, 0.72, COL.plaster2, 0, 0.02, -0.04);
      Py(p, 0.9, 0.28, 0.84, COL.terra, 0, 0.52, -0.04);
      Bx(p, 0.16, 0.3, 0.02, COL.dwood, 0, 0.02, 0.32);
      Bx(p, 0.1, 0.1, 0.02, COL.dark, -0.24, 0.3, 0.32);
      Bx(p, 0.1, 0.1, 0.02, COL.dark, 0.24, 0.3, 0.32);
      Bx(p, 0.02, 0.1, 0.1, COL.dark, 0.39, 0.3, -0.04);
      Bx(p, 0.02, 0.1, 0.1, COL.dark, -0.39, 0.3, -0.04);
      break;
    case 5:
      Bx(p, 0.96, 0.02, 0.96, COL.paving);
      Bx(p, 0.84, 0.95, 0.84, COL.plaster2, 0, 0.02, 0);
      Bx(p, 0.86, 0.05, 0.86, '#b98f5e', 0, 0.47, 0);
      Py(p, 0.96, 0.3, 0.96, COL.terra2, 0, 0.97, 0);
      for (let f = 0; f < 4; f++) {
        const a = f * Math.PI / 2, sx = Math.sin(a), cz = Math.cos(a);
        for (const y of [0.25, 0.65]) for (const o of [-0.2, 0.2]) {
          Bx(p, 0.11, 0.13, 0.11, COL.dark, sx * 0.375 + cz * o, y, cz * 0.375 - sx * o);
        }
      }
      Bx(p, 0.5, 0.04, 0.12, COL.wood, 0, 0.48, 0.48);
      Bx(p, 0.18, 0.2, 0.02, COL.red, 0, 0.02, 0.43);
      break;
    default: // 6 Domus
      Bx(p, 0.98, 0.03, 0.98, '#cfc4a6');
      Bx(p, 0.9, 0.44, 0.26, COL.white, 0, 0.03, -0.32);
      Bx(p, 0.9, 0.44, 0.26, COL.white, 0, 0.03, 0.32);
      Bx(p, 0.26, 0.44, 0.38, COL.white, -0.32, 0.03, 0);
      Bx(p, 0.26, 0.44, 0.38, COL.white, 0.32, 0.03, 0);
      Ga(p, 0.96, 0.2, 0.32, COL.terra, 0, 0.47, -0.32);
      Ga(p, 0.96, 0.2, 0.32, COL.terra, 0, 0.47, 0.32);
      Ga(p, 0.4, 0.18, 0.3, COL.terra, -0.32, 0.47, 0, Math.PI / 2);
      Ga(p, 0.4, 0.18, 0.3, COL.terra, 0.32, 0.47, 0, Math.PI / 2);
      Bx(p, 0.2, 0.03, 0.2, COL.water, 0, 0.035, 0);
      Bx(p, 0.18, 0.28, 0.02, COL.red, 0, 0.03, 0.46);
      Bx(p, 0.26, 0.04, 0.03, COL.marble, 0, 0.32, 0.46);
      break;
  }
  return p;
};

BUILD.well = function () {
  const p = [];
  Bx(p, 0.8, 0.02, 0.8, COL.paving);
  Cy(p, 0.2, 0.22, '#bfb197', 0, 0.02, 0, 16);
  Cy(p, 0.15, 0.2, '#3d6f99', 0, 0.025, 0, 16);
  Bx(p, 0.04, 0.46, 0.04, COL.wood, -0.18, 0.02, 0);
  Bx(p, 0.04, 0.46, 0.04, COL.wood, 0.18, 0.02, 0);
  Bx(p, 0.42, 0.03, 0.03, COL.wood, 0, 0.44, 0);
  Ga(p, 0.5, 0.14, 0.32, COL.terra, 0, 0.48, 0);
  Cy(p, 0.05, 0.07, COL.wood, 0.28, 0.02, 0.26);
  return p;
};

BUILD.fountain = function () {
  const p = [];
  Bx(p, 0.88, 0.02, 0.88, '#d6cbb0');
  Bx(p, 0.72, 0.16, 0.72, COL.stone, 0, 0.02, 0);
  Bx(p, 0.6, 0.155, 0.6, COL.water, 0, 0.025, 0);
  Cy(p, 0.06, 0.42, COL.marble, 0, 0.02, 0);
  Cy(p, 0.15, 0.05, COL.marble, 0, 0.42, 0, 16);
  Cy(p, 0.12, 0.052, '#6fb0dc', 0, 0.425, 0, 16);
  Sp(p, 0.05, COL.marble, 0, 0.5, 0);
  return p;
};

BUILD.reservoir = function () {
  const p = [];
  Bx(p, 2.9, 0.03, 2.9, COL.paving);
  Bx(p, 2.7, 0.85, 2.7, COL.stone2, 0, 0.03, 0);
  for (let f = 0; f < 4; f++) {
    const a = f * Math.PI / 2, sx = Math.sin(a), cz = Math.cos(a);
    for (const o of [-0.8, 0, 0.8]) {
      Bx(p, 0.42, 0.5, 0.03, '#8b7d62', sx * 1.35 + cz * o, 0.08, cz * 1.35 - sx * o, a);
      Cy(p, 0.21, 0.03, '#8b7d62', sx * 1.35 + cz * o, 0.56, cz * 1.35 - sx * o, 16);
    }
  }
  Bx(p, 2.82, 0.14, 0.26, COL.stone, 0, 0.85, 1.28);
  Bx(p, 2.82, 0.14, 0.26, COL.stone, 0, 0.85, -1.28);
  Bx(p, 0.26, 0.14, 2.3, COL.stone, 1.28, 0.85, 0);
  Bx(p, 0.26, 0.14, 2.3, COL.stone, -1.28, 0.85, 0);
  Bx(p, 2.32, 0.09, 2.32, COL.water, 0, 0.86, 0);
  for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) {
    Cy(p, 0.2, 1.15, COL.stone, x, 0.03, z, 16);
    Py(p, 0.36, 0.2, 0.36, COL.terra, x, 1.18, z);
  }
  return p;
};

BUILD.farm = function () {
  const p = [];
  Bx(p, 2.92, 0.03, 2.92, '#8a6a3f');
  Bx(p, 0.82, 0.42, 0.7, COL.plaster, -0.95, 0.03, -0.95);
  Ga(p, 0.92, 0.26, 0.8, COL.terra, -0.95, 0.45, -0.95);
  Bx(p, 0.14, 0.24, 0.02, COL.dwood, -0.95, 0.03, -0.59);
  Bx(p, 0.4, 0.22, 0.3, COL.wood, -1.2, 0.03, -0.35);
  for (let i = -1.4; i <= 1.41; i += 0.35) {
    Bx(p, 0.04, 0.14, 0.04, COL.dwood, i, 0.03, 1.42);
    Bx(p, 0.04, 0.14, 0.04, COL.dwood, 1.42, 0.03, i);
  }
  Bx(p, 2.9, 0.03, 0.02, COL.wood, 0, 0.12, 1.42);
  Bx(p, 0.02, 0.03, 2.9, COL.wood, 1.42, 0.12, 0);
  return p;
};
M.wheatGeo = function () {
  if (M._wheat) return M._wheat;
  const p = [];
  const rows = [[-0.25, -1.35, 1.35], [0.15, -1.35, 1.35], [0.55, -1.35, 1.35], [0.95, -1.35, 1.35], [1.3, -1.35, 1.35], [-1.25, -0.35, 1.35], [-0.85, -0.35, 1.35]];
  rows.forEach(([z, x0, x1], i) => Bx(p, x1 - x0, 0.32, 0.22, i % 2 ? '#d9b44a' : '#cfa83e', (x0 + x1) / 2, 0, z));
  M._wheat = M.merge(p);
  return M._wheat;
};

BUILD.granary = function () {
  const p = [];
  Bx(p, 2.92, 0.16, 2.92, COL.paving);
  Bx(p, 2.4, 0.82, 1.6, COL.plaster2, 0, 0.16, -0.2);
  Ga(p, 2.62, 0.6, 1.86, COL.terra2, 0, 0.98, -0.2);
  for (const x of [-0.9, -0.3, 0.3, 0.9]) {
    Bx(p, 0.12, 0.62, 0.12, COL.stone2, x, 0.16, 0.62);
    Bx(p, 0.12, 0.62, 0.12, COL.stone2, x, 0.16, -1.02);
  }
  Bx(p, 0.42, 0.52, 0.04, COL.dark, 0, 0.16, 0.61);
  for (let i = 0; i < 5; i++) Sp(p, 0.1, '#d9c79a', -1.1 + i * 0.22, 0.24, 1.05, 1, 0.8, 1);
  for (let i = 0; i < 3; i++) Sp(p, 0.1, '#cdb987', 0.8 + i * 0.2, 0.24, 1.05, 1, 0.8, 1);
  Bx(p, 0.5, 0.18, 0.3, COL.wood, 0.95, 0.16, 1.1);
  return p;
};

BUILD.market = function () {
  const p = [];
  Bx(p, 1.92, 0.03, 1.92, COL.paving);
  const cols = ['#b0473a', '#3b5f8f', '#c9963a', '#e6dcc0'];
  const goods = ['#c7402d', '#e0a030', '#7a9a3a', '#8a4a8a'];
  [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]].forEach(([x, z], i) => {
    Bx(p, 0.6, 0.2, 0.32, COL.wood, x, 0.03, z);
    for (const [dx, dz] of [[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.2], [0.3, 0.2]]) Bx(p, 0.03, 0.48, 0.03, COL.dwood, x + dx, 0.03, z + dz);
    Bx(p, 0.72, 0.03, 0.52, cols[i], x, 0.5, z, 0, 0.22);
    for (let k = 0; k < 4; k++) Sp(p, 0.05, goods[(i + k) % 4], x - 0.2 + k * 0.13, 0.26, z);
    Cy(p, 0.06, 0.18, COL.terra, x + 0.36, 0.03, z + 0.24);
  });
  Cy(p, 0.1, 0.25, COL.marble, 0, 0.03, 0);
  return p;
};

BUILD.temple = function () {
  const p = [];
  Bx(p, 1.92, 0.02, 1.92, COL.paving);
  Bx(p, 1.6, 0.3, 1.6, '#e8e0cc', 0, 0.02, -0.1);
  Bx(p, 1.0, 0.1, 0.12, '#e8e0cc', 0, 0.02, 0.76);
  Bx(p, 1.0, 0.2, 0.08, '#e8e0cc', 0, 0.02, 0.69);
  Bx(p, 0.9, 0.7, 0.9, COL.marble, 0, 0.32, -0.3);
  for (const x of [-0.62, -0.21, 0.21, 0.62]) Cy(p, 0.06, 0.7, COL.marble, x, 0.32, 0.55, 16);
  for (const z of [-0.75, -0.3, 0.12]) { Cy(p, 0.06, 0.7, COL.marble, -0.62, 0.32, z, 16); Cy(p, 0.06, 0.7, COL.marble, 0.62, 0.32, z, 16); }
  Bx(p, 1.5, 0.1, 1.55, '#f4efe4', 0, 1.02, -0.1);
  Ga(p, 1.62, 0.38, 1.6, COL.terra, 0, 1.12, -0.1, Math.PI / 2);
  Ga(p, 0.03, 0.34, 1.44, '#f4efe4', 0, 1.13, 0.71, Math.PI / 2);
  Bx(p, 0.18, 0.16, 0.14, COL.stone2, -0.75, 0.02, 0.82);
  Sp(p, 0.05, '#e07b30', -0.75, 0.2, 0.82);
  return p;
};

BUILD.prefecture = function () {
  const p = [];
  Bx(p, 0.92, 0.02, 0.92, COL.paving);
  Bx(p, 0.72, 0.48, 0.6, COL.plaster, 0, 0.02, -0.08);
  Ga(p, 0.8, 0.24, 0.7, COL.terra, 0, 0.5, -0.08);
  Bx(p, 0.22, 0.3, 0.02, COL.dwood, -0.1, 0.02, 0.23);
  Bx(p, 0.74, 0.06, 0.62, COL.red, 0, 0.36, -0.08);
  Cy(p, 0.015, 0.95, COL.dwood, 0.34, 0.02, 0.34);
  Bx(p, 0.02, 0.18, 0.24, '#c0392b', 0.34, 0.75, 0.47 - 0.01);
  for (let i = 0; i < 3; i++) Cy(p, 0.04, 0.07, COL.bronze, 0.1 + i * 0.1, 0.02, 0.36);
  return p;
};

BUILD.engineer = function () {
  const p = [];
  Bx(p, 0.92, 0.02, 0.92, COL.paving);
  Bx(p, 0.6, 0.44, 0.52, '#cdb48a', -0.12, 0.02, -0.14);
  Py(p, 0.7, 0.26, 0.62, COL.terra2, -0.12, 0.46, -0.14);
  Bx(p, 0.16, 0.26, 0.02, COL.dwood, -0.12, 0.02, 0.13);
  Bx(p, 0.05, 1.0, 0.05, COL.wood, 0.32, 0.02, 0.3);
  Bx(p, 0.6, 0.04, 0.04, COL.wood, 0.14, 0.96, 0.3, 0, 0, -0.35);
  Bx(p, 0.01, 0.4, 0.01, COL.dark, -0.1, 0.62, 0.3);
  Bx(p, 0.16, 0.12, 0.16, COL.stone2, -0.1, 0.5, 0.3);
  Bx(p, 0.2, 0.14, 0.2, COL.stone2, 0.3, 0.02, -0.3);
  Bx(p, 0.16, 0.12, 0.16, COL.stone, 0.3, 0.16, -0.3);
  return p;
};

BUILD.forum = function () {
  const p = [];
  Bx(p, 1.94, 0.12, 1.94, '#e8e0cc');
  Bx(p, 1.2, 0.01, 1.2, COL.paving, 0, 0.12, 0);
  const pts = [];
  for (let t = -0.8; t <= 0.81; t += 0.4) { pts.push([t, -0.8], [t, 0.8]); if (Math.abs(t) < 0.79) pts.push([-0.8, t], [0.8, t]); }
  for (const [x, z] of pts) Cy(p, 0.05, 0.62, COL.marble, x, 0.12, z, 16);
  Ga(p, 1.96, 0.24, 0.42, COL.terra, 0, 0.8, -0.8);
  Ga(p, 1.96, 0.24, 0.42, COL.terra, 0, 0.8, 0.8);
  Ga(p, 1.18, 0.24, 0.42, COL.terra, -0.8, 0.8, 0, Math.PI / 2);
  Ga(p, 1.18, 0.24, 0.42, COL.terra, 0.8, 0.8, 0, Math.PI / 2);
  Bx(p, 1.96, 0.06, 0.44, '#f4efe4', 0, 0.74, -0.8);
  Bx(p, 1.96, 0.06, 0.44, '#f4efe4', 0, 0.74, 0.8);
  Bx(p, 0.44, 0.06, 1.16, '#f4efe4', -0.8, 0.74, 0);
  Bx(p, 0.44, 0.06, 1.16, '#f4efe4', 0.8, 0.74, 0);
  Bx(p, 0.22, 0.3, 0.22, COL.marble, 0, 0.12, 0);
  Cy(p, 0.06, 0.28, COL.bronze, 0, 0.42, 0);
  Sp(p, 0.05, COL.bronze, 0, 0.75, 0);
  return p;
};

BUILD.theatre = function () {
  const p = [];
  Bx(p, 2.92, 0.03, 2.92, COL.paving);
  const cz = 0.2;
  for (let i = 0; i < 5; i++) {
    const g = annulus(0.5 + i * 0.19, 1.42, 0.13 * (i + 1));
    part(p, g, i % 2 ? COL.stone2 : COL.stone, 0, 0.03, cz);
  }
  Cy(p, 0.48, 0.02, '#e1d6bb', 0, 0.03, cz, 16);
  Bx(p, 2.5, 0.22, 0.42, COL.wood, 0, 0.03, cz + 0.42);
  Bx(p, 2.7, 0.95, 0.16, '#d8c39a', 0, 0.03, cz + 0.98);
  for (const x of [-1.1, -0.65, -0.2, 0.2, 0.65, 1.1]) Cy(p, 0.045, 0.7, COL.marble, x, 0.25, cz + 0.8, 16);
  Bx(p, 2.7, 0.06, 0.34, COL.terra, 0, 0.98, cz + 0.9);
  return p;
};

BUILD.garden = function () {
  const p = [];
  Bx(p, 0.98, 0.04, 0.98, '#6f9a45');
  Bx(p, 0.98, 0.14, 0.08, '#3f6b2f', 0, 0.04, 0.45);
  Bx(p, 0.98, 0.14, 0.08, '#3f6b2f', 0, 0.04, -0.45);
  Bx(p, 0.08, 0.14, 0.82, '#3f6b2f', 0.45, 0.04, 0);
  Bx(p, 0.08, 0.14, 0.82, '#3f6b2f', -0.45, 0.04, 0);
  Bx(p, 0.82, 0.01, 0.14, '#d9c9a0', 0, 0.04, 0);
  Bx(p, 0.14, 0.01, 0.82, '#d9c9a0', 0, 0.04, 0);
  Cy(p, 0.1, 0.1, COL.marble, 0, 0.04, 0, 16);
  Cy(p, 0.07, 0.102, COL.water, 0, 0.045, 0, 16);
  const fl = ['#c7402d', '#e8c23a', '#8a4a9a', '#e88aa0'];
  [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]].forEach(([x, z], i) => {
    Sp(p, 0.1, '#4f7a35', x, 0.1, z, 1, 0.6, 1);
    Sp(p, 0.035, fl[i], x + 0.04, 0.16, z + 0.03);
    Sp(p, 0.035, fl[(i + 1) % 4], x - 0.05, 0.15, z - 0.02);
  });
  part(p, GEO.cone8, COL.dleaf, -0.38, 0.1, -0.38, 0.08, 0.6, 0.08);
  part(p, GEO.cone8, COL.dleaf, 0.38, 0.1, 0.38, 0.08, 0.6, 0.08);
  return p;
};

BUILD.ruins = function (burnt) {
  const p = [];
  const c1 = burnt ? COL.char : '#a59a80', c2 = burnt ? '#5a4e44' : '#bdb196';
  Bx(p, 0.9, 0.02, 0.9, burnt ? '#5d5247' : '#9c8f72');
  Bx(p, 0.3, 0.14, 0.22, c1, -0.2, 0.02, -0.15, 0.4);
  Bx(p, 0.22, 0.1, 0.3, c2, 0.18, 0.02, 0.12, -0.3);
  Bx(p, 0.16, 0.22, 0.16, c1, 0.25, 0.02, -0.25, 0.2);
  Bx(p, 0.5, 0.05, 0.06, burnt ? '#2e2620' : COL.wood, -0.05, 0.1, 0.2, 0.9, 0, 0.2);
  Bx(p, 0.14, 0.08, 0.14, c2, -0.3, 0.02, 0.3);
  return p;
};

M.get = function (b) {
  const key = b.type === 'house' ? 'house' + b.level : b.type === 'ruins' ? 'ruins' + (b.burnt ? 1 : 0) : b.type;
  if (!M.cache.has(key)) {
    const parts = b.type === 'house' ? BUILD.house(b.level) : b.type === 'ruins' ? BUILD.ruins(b.burnt) : BUILD[b.type]();
    M.cache.set(key, M.merge(parts));
  }
  return M.cache.get(key);
};
M.getType = function (type) { return M.get({ type, level: 0 }); };

// --- Arbres, rochers, routes ---
M.treeGeo = function (v) {
  const p = [];
  if (v === 1) { // cyprès
    Cy(p, 0.04, 0.12, '#5a3a22');
    part(p, GEO.cone8, '#3f5f2a', 0, 0.08, 0, 0.15, 0.8, 0.15);
    part(p, GEO.cone8, '#46682f', 0, 0.3, 0, 0.12, 0.62, 0.12);
  } else if (v === 2) { // pin parasol
    Cy(p, 0.04, 0.55, '#6a4a2e');
    Sp(p, 0.36, '#4f7a35', 0, 0.62, 0, 1, 0.42, 1);
    Sp(p, 0.26, '#5c8a3e', 0.06, 0.72, -0.04, 1, 0.35, 1);
  } else { // olivier
    Cy(p, 0.05, 0.22, '#6a5a44');
    Sp(p, 0.24, '#8a9a5b', 0, 0.34, 0, 1, 0.75, 1);
    Sp(p, 0.17, '#9aaa68', 0.14, 0.3, 0.08, 1, 0.8, 1);
    Sp(p, 0.15, '#7e8f52', -0.13, 0.28, -0.07, 1, 0.8, 1);
  }
  return M.merge(p);
};
M.rockGeo = function () {
  const p = [];
  part(p, GEO.dodeca, '#a09a88', 0, 0.05, 0, 0.32, 0.22, 0.28);
  part(p, GEO.dodeca, '#8f8977', 0.2, 0.03, 0.15, 0.18, 0.14, 0.16);
  return M.merge(p);
};
M.roadGeos = function () {
  const base = []; Bx(base, 1, 0.02, 1, '#b39a70');
  const center = []; Bx(center, 0.62, 0.045, 0.62, '#d3c6a3');
  const arm = []; Bx(arm, 0.62, 0.045, 0.2, '#cdbf9b', 0, 0, 0.41);
  return { base: M.merge(base), center: M.merge(center), arm: M.merge(arm) };
};
M.archGeo = function () {
  const p = [];
  Bx(p, 0.18, 1.1, 0.18, COL.stone, 0, 0, -0.42);
  Bx(p, 0.18, 1.1, 0.18, COL.stone, 0, 0, 0.42);
  Bx(p, 0.26, 0.22, 1.12, COL.marble, 0, 1.1, 0);
  Bx(p, 0.28, 0.04, 1.16, COL.terra, 0, 1.32, 0);
  Bx(p, 0.02, 0.3, 0.2, '#b0473a', 0.1, 0.8, -0.42);
  Bx(p, 0.02, 0.3, 0.2, '#b0473a', 0.1, 0.8, 0.42);
  return M.merge(p);
};

// --- Marcheurs (orientés vers +x) ---
M.walkerGeo = function (role) {
  const key = 'w_' + role;
  if (M.cache.has(key)) return M.cache.get(key);
  const p = [];
  const col = WALKERS[role].color;
  const person = (x) => {
    Cy(p, 0.065, 0.17, col, x, 0, 0);
    Cy(p, 0.07, 0.03, col, x, 0, 0);
    Sp(p, 0.048, COL.skin, x, 0.22, 0);
  };
  if (role === 'cart') {
    Bx(p, 0.36, 0.1, 0.24, COL.wood, -0.05, 0.09, 0);
    for (const z of [-0.13, 0.13]) part(p, GEO.cyl16, '#4a3020', -0.05, 0.08, z - 0.015 * Math.sign(z), 0.08, 0.03, 0.08, 0, Math.PI / 2);
    Sp(p, 0.07, '#d9c79a', -0.12, 0.22, -0.05); Sp(p, 0.07, '#cdb987', 0.02, 0.22, 0.04); Sp(p, 0.065, '#d9c79a', -0.1, 0.22, 0.07);
    Bx(p, 0.2, 0.02, 0.02, COL.wood, 0.2, 0.12, 0.07); Bx(p, 0.2, 0.02, 0.02, COL.wood, 0.2, 0.12, -0.07);
    Cy(p, 0.055, 0.15, '#7a6a55', 0.3, 0, 0); Sp(p, 0.042, COL.skin, 0.3, 0.19, 0);
  } else {
    person(0);
    if (role === 'immigrant') Sp(p, 0.06, '#a08560', -0.07, 0.15, 0);
    if (role === 'prefect') Sp(p, 0.05, COL.bronze, 0, 0.245, 0, 1, 0.6, 1);
    if (role === 'engineer') Bx(p, 0.02, 0.2, 0.02, COL.wood, 0.03, 0.06, 0.08);
    if (role === 'market') Cy(p, 0.05, 0.06, COL.thatch, 0, 0.27, 0);
    if (role === 'priest') Bx(p, 0.03, 0.16, 0.12, '#e8c23a', 0, 0.05, 0);
    if (role === 'actor') Sp(p, 0.03, '#e8c23a', 0.05, 0.24, 0);
    if (role === 'taxman') Bx(p, 0.06, 0.06, 0.04, COL.bronze, 0.03, 0.08, 0.07);
  }
  const g = M.merge(p);
  M.cache.set(key, g);
  return g;
};
