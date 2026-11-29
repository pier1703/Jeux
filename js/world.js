'use strict';
// Carte : terrain (0 herbe, 1 eau, 2 rochers, 3 sable), arbres, routes, occupation.
const W = { n: N, seed: 0, terrain: null, trees: null, road: null, bld: null, comp: null, entry: null };
W.idx = (x, z) => z * N + x;
W.inB = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
W.isWater = (x, z) => W.inB(x, z) && W.terrain[W.idx(x, z)] === 1;
W.isLand = (x, z) => { if (!W.inB(x, z)) return false; const t = W.terrain[W.idx(x, z)]; return t === 0 || t === 3; };
W.isEntry = (x, z) => W.entry && x === W.entry.x && z === W.entry.z;

W.generate = function (seed) {
  W.seed = seed;
  const n = N;
  W.terrain = new Uint8Array(n * n); W.trees = new Uint8Array(n * n); W.road = new Uint8Array(n * n);
  W.bld = new Int32Array(n * n); W.comp = new Int32Array(n * n);
  const rnd = U.mulberry32(seed);

  // Rivière qui serpente du nord au sud, à l'est de la carte
  let cx = 46 + rnd() * 4;
  for (let z = 0; z < n; z++) {
    cx += (U.noise(z * 0.09, 1.7, seed) - 0.5) * 1.6;
    cx = U.clamp(cx, 42, 55);
    const half = 1.6 + U.noise(z * 0.12, 9.3, seed) * 1.8;
    for (let x = 0; x < n; x++) if (Math.abs(x + 0.5 - cx) < half) W.terrain[W.idx(x, z)] = 1;
  }
  // Lac
  const lx = 10 + rnd() * 12, lz = 46 + rnd() * 8, lr = 3 + rnd() * 2.5;
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x + 0.5 - lx, z + 0.5 - lz) + (U.noise(x * 0.3, z * 0.3, seed + 5) - 0.5) * 2.5;
    if (d < lr) W.terrain[W.idx(x, z)] = 1;
  }
  // Rochers
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const i = W.idx(x, z);
    if (W.terrain[i] === 0 && U.fbm(x * 0.07, z * 0.07, seed + 40, 3) > 0.68) W.terrain[i] = 2;
  }
  // Entrée de la carte (bord ouest)
  const ez = 28 + Math.floor(rnd() * 8);
  W.entry = { x: 0, z: ez };
  const nearEntry = (x, z) => x < 7 && Math.abs(z - ez) <= 3;
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const i = W.idx(x, z);
    if (nearEntry(x, z) && W.terrain[i] !== 1) W.terrain[i] = 0;
  }
  // Sable au bord de l'eau
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const i = W.idx(x, z);
    if (W.terrain[i] !== 0) continue;
    let near = false;
    for (let dz = -1; dz <= 1 && !near; dz++) for (let dx = -1; dx <= 1; dx++) if (W.isWater(x + dx, z + dz)) { near = true; break; }
    if (near) W.terrain[i] = 3;
  }
  // Arbres
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const i = W.idx(x, z);
    if (!(W.terrain[i] === 0 || W.terrain[i] === 3) || nearEntry(x, z)) continue;
    const f = U.fbm(x * 0.09, z * 0.09, seed + 80, 3), r = U.hash2(x, z, seed + 3);
    if ((f > 0.58 && r < 0.75) || r < 0.025) W.trees[i] = 1 + Math.floor(U.hash2(x, z, seed + 9) * 3);
  }
  W.road[W.idx(W.entry.x, W.entry.z)] = 1;
};
