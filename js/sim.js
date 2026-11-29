'use strict';
// Simulation : économie, habitations, services, marcheurs, incendies.
const S = {};

S.reset = function () {
  Object.assign(S, {
    money: START_MONEY, month: 0, year: 1, monthT: 0, tickT: 0, speed: 1,
    b: new Map(), nextId: 1, walkers: [], nextW: 1, immT: 2,
    pop: 0, workforce: 0, jobs: 0, employed: 0, ratio: 1, wheat: 0,
    lastTax: 0, lastWage: 0, entryComp: 0, roadsDirty: false,
    waterMap: new Uint8Array(N * N), beautyMap: new Uint8Array(N * N),
    milestones: {}, warnedDebt: false, hintEntry: 0, history: [], rec: null,
  });
};

S.msg = function (text, kind = 'info', pos = null) { if (typeof UI !== 'undefined') UI.pushMsg(text, kind, pos); };

S.newGame = function (seed) {
  if (typeof R !== 'undefined' && R.ready) R.clearDynamic();
  S.reset();
  W.generate(seed);
  if (typeof R !== 'undefined' && R.ready) { R.rebuildStatic(); R.rebuildTrees(); R.focus(W.entry.x + 8, W.entry.z); }
  S.recomputeRoads();
};

S.isService = (b) => !!DEFS[b.type].walker;
S.nameOf = (b) => b.type === 'house' ? HOUSE[b.level].name : DEFS[b.type].name;
S.at = (x, z) => { if (!W.inB(x, z)) return null; const id = W.bld[W.idx(x, z)]; return id ? S.b.get(id) : null; };

// ---------- Placement ----------
S.tileProblem = function (x, z) {
  if (!W.inB(x, z)) return 'Hors de la carte';
  const i = W.idx(x, z), t = W.terrain[i];
  if (t === 1) return 'Impossible sur l’eau';
  if (t === 2) return 'Terrain rocheux';
  if (W.trees[i]) return 'Arbres : dégagez d’abord';
  if (W.road[i]) return 'Une route occupe la case';
  if (W.bld[i]) return 'Case occupée';
  return null;
};
S.touchesWater = function (x, z, w, d) {
  for (let i = -1; i <= w; i++) for (let j = -1; j <= d; j++) {
    if ((i === -1 || i === w || j === -1 || j === d) && !((i === -1 || i === w) && (j === -1 || j === d)) && W.isWater(x + i, z + j)) return true;
  }
  return false;
};
S.canPlace = function (type, x, z) {
  const d = DEFS[type];
  for (let i = 0; i < d.w; i++) for (let j = 0; j < d.d; j++) { const p = S.tileProblem(x + i, z + j); if (p) return p; }
  if (type === 'reservoir' && !S.touchesWater(x, z, 3, 3)) return 'Doit toucher la rivière ou un lac';
  if (S.money < d.cost) return 'Fonds insuffisants';
  return null;
};
S.roadProblem = function (x, z) {
  if (!W.inB(x, z)) return 'Hors de la carte';
  const i = W.idx(x, z);
  if (W.road[i]) return 'exists';
  const t = W.terrain[i];
  if (t === 1) return 'Impossible sur l’eau';
  if (t === 2) return 'Terrain rocheux';
  if (W.trees[i]) return 'Arbres : dégagez d’abord';
  if (W.bld[i]) return 'Case occupée';
  return null;
};

S.newBuilding = function (type, x, z, extra) {
  const d = DEFS[type];
  const b = Object.assign({
    id: S.nextId++, type, x, z, w: d.w || 1, d: d.d || 1, level: 0, pop: 0, food: 0, religion: 0, ent: 0, taxed: 0,
    fire: Math.random() * 10, damage: Math.random() * 10, burning: 0, eff: 0, stock: 0, progress: 0,
    spawnT: 1 + Math.random() * 2, walker: 0, cart: 0, up: 0, down: 0, incoming: 0, access: false, roadTiles: [], comps: [],
    rot: 0, burnt: false, hasSource: false,
  }, extra || {});
  for (let i = 0; i < b.w; i++) for (let j = 0; j < b.d; j++) W.bld[W.idx(x + i, z + j)] = b.id;
  S.b.set(b.id, b);
  S.updateAccess(b);
  b.rot = S.facing(b);
  if (R.ready) R.addBuilding(b);
  return b;
};
S.place = function (type, x, z) {
  if (S.canPlace(type, x, z)) return false;
  S.money -= DEFS[type].cost;
  const b = S.newBuilding(type, x, z);
  if (S.rec) S.rec.built.push(b.id);
  return true;
};
S.buildRoad = function (x, z) {
  if (S.roadProblem(x, z) || S.money < DEFS.road.cost) return false;
  W.road[W.idx(x, z)] = 1; S.money -= DEFS.road.cost; S.roadsDirty = true;
  if (S.rec) S.rec.roads.push(W.idx(x, z));
  return true;
};

S.facing = function (b) {
  const cx = b.x + b.w / 2, cz = b.z + b.d / 2;
  if (b.roadTiles.length) {
    const t = b.roadTiles[0], dx = (t % N) + 0.5 - cx, dz = Math.floor(t / N) + 0.5 - cz;
    if (Math.abs(dx) > Math.abs(dz)) return dx > 0 ? Math.PI / 2 : -Math.PI / 2;
    return dz > 0 ? 0 : Math.PI;
  }
  return b.type === 'house' || b.type === 'ruins' ? Math.floor(U.hash2(b.x, b.z, 7) * 4) * Math.PI / 2 : 0;
};

S.removeBuilding = function (b) {
  for (let i = 0; i < b.w; i++) for (let j = 0; j < b.d; j++) W.bld[W.idx(b.x + i, b.z + j)] = 0;
  S.b.delete(b.id);
  if (R.ready) R.removeBuilding(b);
  for (const w of S.walkers) if (w.home === b.id && w.kind === 'roam') S.finishWalker(w);
  if (UI.selected === b.id) UI.select(null);
};

S.clearTile = function (x, z) {
  if (!W.inB(x, z) || W.isEntry(x, z)) return false;
  const i = W.idx(x, z);
  if (W.bld[i]) { const b = S.b.get(W.bld[i]); if (S.rec) S.rec.cleared.push({ k: 'b', o: S.snap(b) }); S.removeBuilding(b); return true; }
  if (W.road[i]) { if (S.rec) S.rec.cleared.push({ k: 'r', i }); W.road[i] = 0; S.roadsDirty = true; return true; }
  if (W.trees[i]) { if (S.rec) S.rec.cleared.push({ k: 't', i, v: W.trees[i] }); W.trees[i] = 0; R.treesDirty = true; return true; }
  return false;
};
S.clearable = function (x, z) {
  if (!W.inB(x, z) || W.isEntry(x, z)) return false;
  const i = W.idx(x, z);
  return !!(W.bld[i] || W.road[i] || W.trees[i]);
};

// ---------- Annulation ----------
// Chaque action du joueur est enregistrée (S.rec) pour pouvoir être défaite avec remboursement.
const SNAP_KEYS = ['type', 'x', 'z', 'level', 'pop', 'food', 'religion', 'ent', 'taxed', 'fire', 'damage', 'stock', 'progress', 'burnt'];
S.snap = function (b) { const o = {}; for (const k of SNAP_KEYS) o[k] = b[k]; return o; };
S.history = [];
S.beginAction = function (label) { S.rec = { label, money: S.money, built: [], roads: [], cleared: [] }; };
S.endAction = function () {
  const r = S.rec; S.rec = null;
  if (!r || !(r.built.length || r.roads.length || r.cleared.length)) return;
  r.cost = r.money - S.money;
  S.history.push(r);
  if (S.history.length > 30) S.history.shift();
};
S.undo = function () {
  const r = S.history.pop();
  if (!r) return null;
  for (const id of r.built) { const b = S.b.get(id); if (b) S.removeBuilding(b); }
  for (const i of r.roads) if (W.road[i] && !W.isEntry(i % N, (i / N) | 0)) { W.road[i] = 0; S.roadsDirty = true; }
  for (const c of [...r.cleared].reverse()) {
    if (c.k === 't') { if (!W.bld[c.i] && !W.road[c.i]) { W.trees[c.i] = c.v; R.treesDirty = true; } }
    else if (c.k === 'r') { if (!W.bld[c.i] && !W.trees[c.i]) { W.road[c.i] = 1; S.roadsDirty = true; } }
    else {
      const d = DEFS[c.o.type]; let free = true;
      for (let i = 0; i < (d.w || 1); i++) for (let j = 0; j < (d.d || 1); j++) if (S.tileProblem(c.o.x + i, c.o.z + j)) free = false;
      if (free) S.newBuilding(c.o.type, c.o.x, c.o.z, Object.assign({}, c.o));
    }
  }
  S.money += r.cost;
  if (S.roadsDirty) S.recomputeRoads();
  return r;
};

// ---------- Réseau routier ----------
S.recomputeRoads = function () {
  W.comp.fill(0);
  let c = 0; const q = [];
  for (let s = 0; s < N * N; s++) {
    if (!W.road[s] || W.comp[s]) continue;
    c++; W.comp[s] = c; q.length = 0; q.push(s);
    while (q.length) {
      const k = q.pop(), x = k % N, z = (k / N) | 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz; if (!W.inB(nx, nz)) continue;
        const n = W.idx(nx, nz);
        if (W.road[n] && !W.comp[n]) { W.comp[n] = c; q.push(n); }
      }
    }
  }
  S.entryComp = W.comp[W.idx(W.entry.x, W.entry.z)];
  for (const b of S.b.values()) S.updateAccess(b);
  S.roadsDirty = false;
  if (R.ready) R.rebuildRoads();
};
S.updateAccess = function (b) {
  const tiles = [], comps = new Set();
  for (let i = -1; i <= b.w; i++) for (let j = -1; j <= b.d; j++) {
    const edge = (i === -1 || i === b.w) !== (j === -1 || j === b.d);
    if (!edge) continue;
    const x = b.x + i, z = b.z + j;
    if (W.inB(x, z) && W.road[W.idx(x, z)]) { const k = W.idx(x, z); tiles.push(k); comps.add(W.comp[k]); }
  }
  b.roadTiles = tiles; b.comps = [...comps]; b.access = tiles.length > 0;
};
S.connected = (a, b) => a.comps.some(c => b.comps.includes(c));

const _prev = new Int32Array(N * N);
S.findPath = function (starts, goals) {
  _prev.fill(-2);
  const q = [];
  for (const s of starts) { _prev[s] = -1; q.push(s); }
  let head = 0;
  while (head < q.length) {
    const k = q[head++];
    if (goals.has(k)) {
      const path = []; let c = k;
      while (c !== -1) { path.push(c); c = _prev[c]; }
      return path.reverse();
    }
    const x = k % N, z = (k / N) | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz; if (!W.inB(nx, nz)) continue;
      const n = W.idx(nx, nz);
      if (W.road[n] && _prev[n] === -2) { _prev[n] = k; q.push(n); }
    }
  }
  return null;
};

// ---------- Marcheurs ----------
S.spawnWalker = function (o) {
  const w = Object.assign({ id: S.nextW++, t: 0, prev: -1, steps: 0, dead: false, visits: new Map(), px: 0, pz: 0, dir: 0 }, o);
  S.walkers.push(w);
  if (R.ready) R.addWalker(w);
  return w;
};
S.spawnRoamer = function (b) {
  const start = b.roadTiles[Math.floor(Math.random() * b.roadTiles.length)];
  const w = S.spawnWalker({ kind: 'roam', role: DEFS[b.type].walker, home: b.id, cur: start, next: start, maxSteps: 34 + Math.floor(Math.random() * 10) });
  w.visits.set(start, 1);
  S.applyEffect(w);
  w.next = S.chooseNext(w);
  if (w.next < 0) S.finishWalker(w);
  b.walker = w.id;
};
S.spawnPathWalker = function (role, path, home, dest, payload) {
  const w = S.spawnWalker({ kind: 'path', role, home, dest, payload, path, pi: 0, cur: path[0], next: path.length > 1 ? path[1] : path[0] });
  if (path.length < 2) { S.deliver(w); S.finishWalker(w); }
  return w;
};
S.chooseNext = function (w) {
  const x = w.cur % N, z = (w.cur / N) | 0;
  const opts = [];
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, nz = z + dz; if (!W.inB(nx, nz)) continue;
    const n = W.idx(nx, nz);
    if (W.road[n]) opts.push(n);
  }
  if (!opts.length) return -1;
  const fwd = opts.filter(n => n !== w.prev);
  const pool = fwd.length ? fwd : opts;
  let best = Infinity, cands = [];
  for (const n of pool) {
    const v = w.visits.get(n) || 0;
    if (v < best) { best = v; cands = [n]; } else if (v === best) cands.push(n);
  }
  return cands[Math.floor(Math.random() * cands.length)];
};
S.finishWalker = function (w) {
  if (w.dead) return;
  w.dead = true;
  if (R.ready) R.removeWalker(w);
  const h = S.b.get(w.home);
  if (h) {
    if (w.kind === 'roam' && h.walker === w.id) { h.walker = 0; h.spawnT = 1 + Math.random() * 1.5; }
    if (w.role === 'cart' && h.cart === w.id) h.cart = 0;
  }
  if (w.role === 'immigrant') { const d = S.b.get(w.dest); if (d && !w.delivered) d.incoming = Math.max(0, d.incoming - w.payload); }
};
S.deliver = function (w) {
  const d = S.b.get(w.dest);
  if (!d) return;
  if (w.role === 'immigrant' && d.type === 'house') {
    w.delivered = true;
    d.incoming = Math.max(0, d.incoming - w.payload);
    d.pop = Math.min(HOUSE[Math.max(1, d.level)].cap, d.pop + w.payload);
    if (d.level === 0) { d.level = 1; if (R.ready) R.refreshBuilding(d); }
  } else if (w.role === 'cart' && d.type === 'granary') {
    d.stock = Math.min(DEFS.granary.cap, d.stock + w.payload);
  }
};
S.updateWalkers = function (dt) {
  for (const w of S.walkers) {
    if (w.dead) continue;
    let move = WALK_SPEED * dt;
    while (move > 0 && !w.dead) {
      const remain = 1 - w.t;
      if (move < remain) { w.t += move; move = 0; break; }
      move -= remain; w.t = 0;
      w.prev = w.cur; w.cur = w.next;
      if (w.kind === 'roam') {
        w.visits.set(w.cur, (w.visits.get(w.cur) || 0) + 1);
        S.applyEffect(w);
        if (++w.steps >= w.maxSteps || !W.road[w.cur]) { S.finishWalker(w); break; }
        w.next = S.chooseNext(w);
        if (w.next < 0) { S.finishWalker(w); break; }
      } else {
        w.pi++;
        if (w.pi >= w.path.length - 1) { S.deliver(w); S.finishWalker(w); break; }
        w.next = w.path[w.pi + 1];
      }
    }
    const ax = w.cur % N, az = (w.cur / N) | 0, bx = w.next % N, bz = (w.next / N) | 0;
    w.px = ax + 0.5 + (bx - ax) * w.t; w.pz = az + 0.5 + (bz - az) * w.t;
    if (bx !== ax || bz !== az) w.dir = Math.atan2(-(bz - az), bx - ax);
  }
  if (S.walkers.length > 50 && S.walkers.some(w => w.dead)) S.walkers = S.walkers.filter(w => !w.dead);
};
S.applyEffect = function (w) {
  const cx = w.cur % N, cz = (w.cur / N) | 0;
  const seen = new Set();
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const x = cx + dx, z = cz + dz; if (!W.inB(x, z)) continue;
    const id = W.bld[W.idx(x, z)]; if (!id || seen.has(id)) continue;
    seen.add(id);
    const b = S.b.get(id); if (!b) continue;
    const house = b.type === 'house' && b.pop > 0;
    switch (w.role) {
      case 'prefect': b.fire = 0; if (b.burning > 0) S.extinguish(b); break;
      case 'engineer': b.damage = 0; break;
      case 'priest': if (house) b.religion = 12; break;
      case 'actor': if (house) b.ent = 12; break;
      case 'taxman': if (house) b.taxed = 12; break;
      case 'market': if (house) {
        const m = S.b.get(w.home); if (!m) break;
        const need = Math.ceil(b.pop * 1.2) - b.food;
        if (need > 0 && m.stock > 0) { const g = Math.min(need, m.stock); m.stock -= g; b.food += g; }
      } break;
    }
  }
};

// ---------- Incendies et effondrements ----------
S.ignite = function (b) {
  if (b.burning > 0 || b.type === 'ruins') return;
  b.burning = 18;
  S.msg(`Incendie : ${S.nameOf(b)} !`, 'danger', { x: b.x + b.w / 2, z: b.z + b.d / 2 });
};
S.extinguish = function (b) { S.toRuins(b, true); };
S.collapse = function (b) {
  S.msg(`Effondrement : ${S.nameOf(b)} !`, 'danger', { x: b.x + b.w / 2, z: b.z + b.d / 2 });
  S.toRuins(b, false);
};
S.toRuins = function (b, burnt) {
  S.removeBuilding(b);
  for (let i = 0; i < b.w; i++) for (let j = 0; j < b.d; j++) S.newBuilding('ruins', b.x + i, b.z + j, { burnt });
};

// ---------- Boucle logique ----------
S.update = function (dt) {
  if (S.roadsDirty) S.recomputeRoads();
  S.tickT += dt; S.monthT += dt;
  while (S.tickT >= TICK) { S.tickT -= TICK; S.logicTick(); }
  if (S.monthT >= MONTH_SEC) { S.monthT -= MONTH_SEC; S.endMonth(); }
  S.updateWalkers(dt);
};

S.logicTick = function () {
  const all = [...S.b.values()];
  // Main-d'œuvre
  let pop = 0, jobs = 0, wheat = 0;
  for (const b of all) {
    if (b.type === 'house') pop += b.pop;
    else if (b.access && !b.burning) jobs += DEFS[b.type].jobs || 0;
    if (b.type === 'granary') wheat += b.stock;
  }
  S.pop = pop; S.wheat = wheat;
  S.workforce = Math.floor(pop * WORKFORCE_RATIO);
  S.jobs = jobs; S.employed = Math.min(S.workforce, jobs);
  S.ratio = jobs ? S.employed / jobs : 1;
  const reservoirs = all.filter(b => b.type === 'reservoir');
  for (const b of all) {
    const d = DEFS[b.type];
    if (b.type === 'house' || b.type === 'ruins') continue;
    if (b.type === 'well' || b.type === 'garden' || b.type === 'reservoir') b.eff = 1;
    else b.eff = b.access ? (d.jobs ? S.ratio : 1) : 0;
    if (b.type === 'fountain') {
      b.hasSource = reservoirs.some(r => Math.max(Math.abs(r.x + 1 - b.x), Math.abs(r.z + 1 - b.z)) <= 13);
      if (!b.hasSource) b.eff = 0;
    }
    if (b.burning > 0) b.eff = 0;
  }
  // Couverture eau / beauté
  const wm = S.waterMap, bm = S.beautyMap;
  wm.fill(0); bm.fill(0);
  const cover = (b, r, map, val) => {
    for (let x = b.x - r; x < b.x + b.w + r; x++) for (let z = b.z - r; z < b.z + b.d + r; z++) {
      if (!W.inB(x, z)) continue; const i = W.idx(x, z); if (map[i] < val) map[i] = val;
    }
  };
  for (const b of all) {
    if (b.type === 'well') cover(b, 2, wm, 1);
    else if (b.type === 'fountain' && b.eff > 0) cover(b, 3, wm, 2);
    else if (b.type === 'garden') cover(b, 2, bm, 1);
    else if (b.type === 'temple') cover(b, 3, bm, 1);
  }
  for (const b of all) {
    // Bâtiments de service : envoi des marcheurs
    if (S.isService(b) && b.eff > 0 && !b.walker && b.roadTiles.length) {
      b.spawnT -= TICK * b.eff;
      if (b.spawnT <= 0) S.spawnRoamer(b);
    }
    if (b.type === 'farm') S.tickFarm(b);
    else if (b.type === 'market') S.tickMarket(b);
    else if (b.type === 'house') S.tickHouse(b);
    if (b.burning > 0) {
      b.burning -= TICK;
      if (Math.random() < 0.025) {
        const nx = b.x - 1 + Math.floor(Math.random() * (b.w + 2)), nz = b.z - 1 + Math.floor(Math.random() * (b.d + 2));
        const n = S.at(nx, nz);
        if (n && n !== b && n.type !== 'ruins' && n.type !== 'well' && n.type !== 'fountain') S.ignite(n);
      }
      if (b.burning <= 0 && S.b.has(b.id)) S.toRuins(b, true);
    }
  }
  S.tickImmigration();
  S.checkMilestones();
};

S.tickFarm = function (b) {
  if (b.progress < 100) b.progress = Math.min(100, b.progress + 25 * b.eff * TICK / MONTH_SEC);
  b.noGranary = false;
  if (b.progress >= 100 && !b.cart && b.roadTiles.length) {
    const goals = new Map();
    for (const g of S.b.values()) {
      if (g.type !== 'granary' || g.eff <= 0 || DEFS.granary.cap - g.stock < 100 || !S.connected(b, g)) continue;
      for (const t of g.roadTiles) goals.set(t, g.id);
    }
    if (!goals.size) { b.noGranary = true; return; }
    const path = S.findPath(b.roadTiles, new Set(goals.keys()));
    if (!path) { b.noGranary = true; return; }
    const w = S.spawnPathWalker('cart', path, b.id, goals.get(path[path.length - 1]), 100);
    b.cart = w.dead ? 0 : w.id;
    b.progress = 0;
  }
};
S.tickMarket = function (m) {
  if (m.eff <= 0 || m.stock >= 800) return;
  for (const g of S.b.values()) {
    if (g.type !== 'granary' || g.eff <= 0 || g.stock <= 0 || !S.connected(m, g)) continue;
    const t = Math.min(60, g.stock, 800 - m.stock);
    g.stock -= t; m.stock += t;
    return;
  }
};
S.houseTarget = function (h) {
  const i = W.idx(h.x, h.z), water = S.waterMap[i], beauty = S.beautyMap[i];
  let t = 1;
  if (water >= 1) t = 2;
  if (t >= 2 && h.food > 0) t = 3;
  if (t >= 3 && h.religion > 0) t = 4;
  if (t >= 4 && water >= 2 && h.ent > 0) t = 5;
  if (t >= 5 && beauty > 0) t = 6;
  return t;
};
S.tickHouse = function (h) {
  if (h.pop <= 0) { if (h.level > 0 && !h.incoming) { h.level = 0; R.refreshBuilding(h); } return; }
  const t = S.houseTarget(h);
  if (t > h.level) {
    h.down = 0; h.up += TICK;
    if (h.up >= 2) { h.level++; h.up = 0; R.refreshBuilding(h); }
  } else if (t < h.level) {
    h.up = 0; h.down += TICK;
    if (h.down >= 30) {
      h.level--; h.down = 0;
      const cap = HOUSE[h.level].cap;
      if (h.pop > cap) h.pop = cap;
      R.refreshBuilding(h);
    }
  } else { h.up = 0; h.down = 0; }
};
S.tickImmigration = function () {
  S.immT -= TICK;
  if (S.immT > 0) return;
  S.immT = 0.9 + Math.random() * 0.6;
  if (!S.entryComp) return;
  if (S.walkers.filter(w => !w.dead && w.role === 'immigrant').length >= 10) return;
  let mood = 1;
  const unemployment = S.workforce ? (S.workforce - S.employed) / S.workforce : 0;
  if (S.pop > 60 && unemployment > 0.3) mood *= 0.35;
  if (S.money < 0) mood *= 0.5;
  if (Math.random() > mood) return;
  const cands = [];
  for (const h of S.b.values()) {
    if (h.type !== 'house' || !h.access || !h.comps.includes(S.entryComp)) continue;
    const free = HOUSE[Math.max(1, h.level)].cap - h.pop - h.incoming;
    if (free > 0) cands.push([h, free]);
  }
  if (!cands.length) return;
  const [h, free] = cands[Math.floor(Math.random() * cands.length)];
  const size = Math.min(free, 2 + Math.floor(Math.random() * 4));
  const path = S.findPath([W.idx(W.entry.x, W.entry.z)], new Set(h.roadTiles));
  if (!path) return;
  h.incoming += size;
  S.spawnPathWalker('immigrant', path, 0, h.id, size);
};
S.checkMilestones = function () {
  for (const m of [50, 100, 250, 500, 1000, 2000, 3000, 5000]) {
    if (S.pop >= m && !S.milestones[m]) { S.milestones[m] = true; S.msg(`La cité compte ${U.fmt(m)} habitants !`, 'good'); }
  }
};

S.endMonth = function () {
  let tax = 0;
  for (const b of [...S.b.values()]) {
    if (!S.b.has(b.id)) continue;
    if (b.type === 'house') {
      if (b.taxed > 0) tax += b.pop * HOUSE[b.level].tax;
      b.religion = Math.max(0, b.religion - 1); b.ent = Math.max(0, b.ent - 1); b.taxed = Math.max(0, b.taxed - 1);
      b.food = Math.max(0, b.food - Math.ceil(b.pop * 0.2));
    }
    if (b.type === 'ruins' || b.burning > 0) continue;
    const fr = b.type === 'house' ? HOUSE[b.level].fire : DEFS[b.type].fire || 0;
    const dr = b.type === 'house' ? HOUSE[b.level].dmg : DEFS[b.type].dmg || 0;
    b.fire += fr * (0.6 + Math.random() * 0.8);
    b.damage += dr * (0.6 + Math.random() * 0.8);
    if (b.fire >= 100) S.ignite(b);
    else if (b.damage >= 100) S.collapse(b);
  }
  const wage = S.employed * WAGE;
  S.lastTax = tax; S.lastWage = wage;
  S.money += tax - wage;
  if (S.money < 0 && !S.warnedDebt) { S.warnedDebt = true; S.msg('Le trésor est vide : construisez un forum pour lever l’impôt.', 'danger'); }
  if (S.money >= 0) S.warnedDebt = false;
  S.advice();
  S.month++;
  if (S.month >= 12) { S.month = 0; S.year++; S.msg(`Nouvelle année : An ${S.year}`, 'info'); }
  if (!S.entryComp && S.year === 1 && S.month % 3 === 1) S.msg('Reliez une route à l’arche d’entrée (à l’ouest) pour accueillir des immigrants.', 'info', { x: W.entry.x, z: W.entry.z });
};

// Conseils périodiques au joueur
S.adviceT = {};
S.advice = function () {
  const now = S.year * 12 + S.month;
  const say = (k, every, text, kind = 'warn') => { if ((S.adviceT[k] || -99) + every <= now) { S.adviceT[k] = now; S.msg(text, kind); } };
  const list = [...S.b.values()];
  const has = (t) => list.some(b => b.type === t);
  if (S.pop >= 80 && !has('forum')) say('forum', 6, 'Aucun forum : les maisons ne paient pas d’impôts.');
  const hungry = list.filter(b => b.type === 'house' && b.level >= 3 && b.food <= 0).length;
  if (hungry >= 3 && has('market')) say('food', 4, `Pénurie de nourriture dans ${hungry} maisons : construisez des fermes ou un marché de plus.`);
  if (S.jobs > 0 && S.ratio < 0.75) say('labour', 6, `Manque de main-d’œuvre : ${Math.round(S.ratio * 100)} % des postes pourvus. Attirez plus d’habitants.`);
  if (S.pop >= 120 && !has('prefecture')) say('pref', 6, 'Aucune préfecture : les incendies menacent la cité.');
};

// ---------- Sauvegarde ----------
S.serialize = function () {
  const keep = ['type', 'x', 'z', 'level', 'pop', 'food', 'religion', 'ent', 'taxed', 'fire', 'damage', 'stock', 'progress', 'burnt'];
  return JSON.stringify({
    v: 1, seed: W.seed, money: S.money, month: S.month, year: S.year, milestones: S.milestones,
    trees: Array.from(W.trees).join(''),
    roads: Array.from(W.road).map((v, i) => v ? i : -1).filter(i => i >= 0),
    b: [...S.b.values()].map(b => { const o = {}; for (const k of keep) o[k] = b[k]; return o; }),
  });
};
S.load = function (str) {
  const d = JSON.parse(str);
  R.clearDynamic();
  S.reset();
  W.generate(d.seed);
  for (let i = 0; i < N * N; i++) W.trees[i] = +d.trees[i] || 0;
  W.road.fill(0);
  for (const i of d.roads) W.road[i] = 1;
  W.road[W.idx(W.entry.x, W.entry.z)] = 1;
  Object.assign(S, { money: d.money, month: d.month, year: d.year, milestones: d.milestones || {} });
  S.recomputeRoads();
  for (const o of d.b) S.newBuilding(o.type, o.x, o.z, o);
  R.rebuildStatic(); R.rebuildTrees(); R.rebuildRoads();
  S.logicTick();
};
