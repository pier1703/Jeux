'use strict';
// Rendu Three.js : caméra isométrique, terrain, bâtiments, marcheurs, effets.
const R = {
  ready: false, fr: 12, target: new THREE.Vector3(N / 2, 0, N / 2), azim: Math.PI / 4, azimGoal: Math.PI / 4,
  elev: 0.66, zoom: 1.4, zoomGoal: 1.4, bld: new Map(), walkers: new Map(), fires: new Map(),
  overlay: null, treesDirty: false, time: 0, static: [],
  fp: { on: false, x: 0, z: 0, yaw: 0, yawGoal: 0, pitch: -0.18, bob: 0, eye: 0.26 },
};
R.activeCam = () => (R.fp.on ? R.fp.cam : R.cam);

R.init = function () {
  const canvas = document.getElementById('game');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  R.mobile = window.matchMedia('(pointer: coarse)').matches;
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, R.mobile ? 1.5 : 2));
  r.outputEncoding = THREE.sRGBEncoding;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.92;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  R.renderer = r;
  R.scene = new THREE.Scene();
  R.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 500);

  R.scene.add(new THREE.HemisphereLight(0xfff0d6, 0x6e5f40, 0.85));
  const sun = new THREE.DirectionalLight(0xffdca6, 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(R.mobile ? 1024 : 2048, R.mobile ? 1024 : 2048);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 220;
  R.sun = sun; R.scene.add(sun); R.scene.add(sun.target);

  R.waterMat = new THREE.MeshStandardMaterial({ color: 0x2f6f9c, transparent: true, opacity: 0.88, roughness: 0.18, metalness: 0.15 });
  R.groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });

  // Routes (instanciées)
  const rg = M.roadGeos();
  R.roadBase = new THREE.InstancedMesh(rg.base, M.mat, N * N);
  R.roadCenter = new THREE.InstancedMesh(rg.center, M.mat, N * N);
  R.roadArm = new THREE.InstancedMesh(rg.arm, M.mat, N * N * 4);
  for (const m of [R.roadBase, R.roadCenter, R.roadArm]) { m.receiveShadow = true; m.count = 0; m.frustumCulled = false; R.scene.add(m); }

  // Arbres
  R.trees = [1, 2, 3].map(v => {
    const m = new THREE.InstancedMesh(M.treeGeo(v), M.mat, N * N);
    m.castShadow = true; m.receiveShadow = true; m.count = 0; m.frustumCulled = false; R.scene.add(m); return m;
  });

  // Fantôme de placement, marqueurs, survol
  R.ghostMat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false, emissive: 0x000000 });
  R.ghost = new THREE.Mesh(new THREE.BufferGeometry(), R.ghostMat);
  R.ghost.visible = false; R.scene.add(R.ghost);
  const tileGeo = new THREE.PlaneGeometry(0.94, 0.94); tileGeo.rotateX(-Math.PI / 2);
  R.markers = new THREE.InstancedMesh(tileGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }), N * N);
  R.markers.count = 0; R.markers.frustumCulled = false; R.markers.renderOrder = 2; R.scene.add(R.markers);
  R.markers.setColorAt(0, new THREE.Color());
  R.ovTiles = new THREE.InstancedMesh(tileGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), N * N);
  R.ovTiles.count = 0; R.ovTiles.frustumCulled = false; R.ovTiles.renderOrder = 1; R.scene.add(R.ovTiles);
  R.ovTiles.setColorAt(0, new THREE.Color());
  const colGeo = new THREE.BoxGeometry(0.3, 1, 0.3); colGeo.translate(0, 0.5, 0);
  R.ovCols = new THREE.InstancedMesh(colGeo, new THREE.MeshLambertMaterial(), 4096);
  R.ovCols.count = 0; R.ovCols.frustumCulled = false; R.scene.add(R.ovCols);
  R.ovCols.setColorAt(0, new THREE.Color());

  const sq = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(1, 0, 1), new THREE.Vector3(0, 0, 1)]);
  R.hover = new THREE.LineLoop(sq, new THREE.LineBasicMaterial({ color: 0xffe9a8 }));
  R.hover.visible = false; R.scene.add(R.hover);
  R.sel = new THREE.LineLoop(sq, new THREE.LineBasicMaterial({ color: 0xffffff }));
  R.sel.visible = false; R.scene.add(R.sel);

  // Effets de feu
  R.flameMats = [new THREE.MeshBasicMaterial({ color: 0xff8a1e, transparent: true, opacity: 0.9 }), new THREE.MeshBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.9 })];
  R.smokeMat = new THREE.MeshBasicMaterial({ color: 0x4a4440, transparent: true, opacity: 0.35, depthWrite: false });
  R.flameGeo = new THREE.ConeGeometry(0.14, 0.5, 6); R.flameGeo.translate(0, 0.25, 0);
  R.smokeGeo = new THREE.SphereGeometry(0.18, 8, 6);

  // Vue à la première personne
  R.fp.cam = new THREE.PerspectiveCamera(66, 1, 0.02, 140);
  R.fogFP = new THREE.Fog(0xd9dccd, 9, 36);
  const og = new THREE.PlaneGeometry(1, 1); og.rotateX(-Math.PI / 2);
  R.outer = new THREE.Group();
  const om = new THREE.MeshStandardMaterial({ color: 0x8a9c45, roughness: 1 });
  for (const [x, z, w, d] of [[N / 2, -60, N + 240, 120], [N / 2, N + 60, N + 240, 120], [-60, N / 2, 120, N], [N + 60, N / 2, 120, N]]) {
    const m = new THREE.Mesh(og, om); m.position.set(x, 0, z); m.scale.set(w, 1, d); m.receiveShadow = true; R.outer.add(m);
  }
  R.outer.visible = false; R.scene.add(R.outer);

  R.ready = true;
  R.rebuildStatic();
  R.rebuildTrees();
  R.rebuildRoads();
  R.resize();
  window.addEventListener('resize', R.resize);
};

R.resize = function () {
  const c = R.renderer.domElement, w = c.clientWidth, h = c.clientHeight;
  R.renderer.setSize(w, h, false);
  R.aspect = w / Math.max(1, h);
  if (R.fp.cam) { R.fp.cam.aspect = R.aspect; R.fp.cam.updateProjectionMatrix(); }
  R.updateCamera();
};

R.updateCamera = function () {
  const a = R.aspect || 1, fr = R.fr;
  const cam = R.cam;
  cam.left = -fr * a; cam.right = fr * a; cam.top = fr; cam.bottom = -fr;
  cam.zoom = R.zoom;
  const d = 120;
  cam.position.set(R.target.x + d * Math.cos(R.elev) * Math.sin(R.azim), d * Math.sin(R.elev), R.target.z + d * Math.cos(R.elev) * Math.cos(R.azim));
  cam.lookAt(R.target);
  cam.updateProjectionMatrix();
  // Ombre : cadre adapté à la vue
  const s = fr / R.zoom * Math.max(a, 1) * 1.25 + 4;
  const sc = R.sun.shadow.camera;
  sc.left = -s; sc.right = s; sc.top = s; sc.bottom = -s; sc.updateProjectionMatrix();
  R.sun.position.set(R.target.x - 40, 70, R.target.z - 25);
  R.sun.target.position.copy(R.target);
};

R.updateFP = function (dt) {
  const f = R.fp, cam = f.cam;
  f.yaw += (f.yawGoal - f.yaw) * Math.min(1, dt * 10);
  cam.position.set(f.x, f.eye + Math.sin(f.bob) * 0.012, f.z);
  cam.rotation.set(f.pitch, f.yaw, 0, 'YXZ');
  // Ombres centrées devant le joueur
  const fx = f.x - Math.sin(f.yaw) * 8, fz = f.z - Math.cos(f.yaw) * 8;
  const sc = R.sun.shadow.camera;
  sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.updateProjectionMatrix();
  R.sun.position.set(fx - 40, 70, fz - 25);
  R.sun.target.position.set(fx, 0, fz);
};
R.focus = function (x, z) {
  if (R.fp.on) { const p = R.freeSpot(x, z); R.fp.x = p.x; R.fp.z = p.z; return; }
  R.target.set(U.clamp(x, 0, N), 0, U.clamp(z, 0, N));
};
R.pan = function (dxPix, dyPix) {
  if (R.fp.on) return;
  const h = R.renderer.domElement.clientHeight || 1;
  const wpp = (2 * R.fr / R.zoom) / h;
  const rx = Math.cos(R.azim), rz = -Math.sin(R.azim);
  const fx = -Math.sin(R.azim), fz = -Math.cos(R.azim);
  const k = 1 / Math.sin(R.elev);
  R.target.x += (-dxPix * rx + dyPix * fx * k) * wpp;
  R.target.z += (-dxPix * rz + dyPix * fz * k) * wpp;
  R.target.x = U.clamp(R.target.x, 0, N); R.target.z = U.clamp(R.target.z, 0, N);
};
R.rotate = function (dir) { if (R.fp.on) R.fp.yawGoal += dir * Math.PI / 4; else R.azimGoal += dir * Math.PI / 2; };

// ---------- Première personne ----------
R.fpBlocked = function (x, z) {
  if (x < 0.15 || z < 0.15 || x > N - 0.15 || z > N - 0.15) return true;
  const i = W.idx(Math.floor(x), Math.floor(z)), t = W.terrain[i];
  if (t === 1 || t === 2) return true;
  const id = W.bld[i]; if (!id) return false;
  const b = S.b.get(id);
  return !!b && b.type !== 'garden' && b.type !== 'ruins';
};
R.freeSpot = function (x, z) {
  for (let r = 0; r < 20; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    const px = Math.floor(x) + dx + 0.5, pz = Math.floor(z) + dz + 0.5;
    if (!R.fpBlocked(px, pz)) return { x: px, z: pz };
  }
  return { x, z };
};
R.setFP = function (on) {
  const f = R.fp;
  if (on === f.on) return;
  f.on = on;
  if (on) {
    const p = R.freeSpot(R.target.x, R.target.z);
    f.x = p.x; f.z = p.z; f.yaw = f.yawGoal = R.azim; f.pitch = -0.18;
    R.scene.fog = R.fogFP;
  } else {
    R.target.set(f.x, 0, f.z);
    R.azim = R.azimGoal = Math.round((f.yaw - Math.PI / 4) / (Math.PI / 2)) * (Math.PI / 2) + Math.PI / 4; // vue en diagonale
    R.scene.fog = null;
  }
  R.outer.visible = on;
  for (const o of R.static) if (o.userData.skirt) o.visible = !on;
};
R.fpLook = function (dx, dy) {
  const f = R.fp;
  f.yaw += dx; f.yawGoal += dx;
  f.pitch = U.clamp(f.pitch + dy, -1.35, 0.6);
};
R.fpMove = function (fwd, side, dt) {
  const f = R.fp, len = Math.hypot(fwd, side);
  if (len < 0.05) return;
  if (len > 1) { fwd /= len; side /= len; }
  const v = 2.4 * dt, sy = Math.sin(f.yaw), cy = Math.cos(f.yaw);
  const dx = (-sy * fwd + cy * side) * v, dz = (-cy * fwd - sy * side) * v;
  if (!R.fpBlocked(f.x + dx + Math.sign(dx) * 0.12, f.z)) f.x += dx;
  if (!R.fpBlocked(f.x, f.z + dz + Math.sign(dz) * 0.12)) f.z += dz;
  f.bob += v * 9;
};
R.pickBuilding = (function () {
  const rc = new THREE.Raycaster(), v = new THREE.Vector2();
  return function (cx, cy) {
    const rect = R.renderer.domElement.getBoundingClientRect();
    v.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    rc.setFromCamera(v, R.activeCam());
    const hit = rc.intersectObjects([...R.bld.values()], true)[0];
    if (!hit) return null;
    let o = hit.object; while (o && o.userData.bid == null) o = o.parent;
    return o ? S.b.get(o.userData.bid) || null : null;
  };
})();
R.zoomBy = function (f) { R.zoomGoal = U.clamp(R.zoomGoal * f, 0.45, 4); };

R.pick = (function () {
  const rc = new THREE.Raycaster(), v = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), out = new THREE.Vector3();
  return function (cx, cy) {
    const rect = R.renderer.domElement.getBoundingClientRect();
    v.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    rc.setFromCamera(v, R.activeCam());
    if (!rc.ray.intersectPlane(plane, out)) return null;
    if (R.fp.on && rc.ray.origin.distanceTo(out) > 40) return null;
    return { x: Math.floor(out.x), z: Math.floor(out.z), fx: out.x, fz: out.z };
  };
})();

// ---------- Terrain statique ----------
R.disposeStatic = function () {
  for (const o of R.static) { R.scene.remove(o); o.geometry.dispose(); }
  R.static = [];
};
R.rebuildStatic = function () {
  R.disposeStatic();
  const pos = [], col = [], c = new THREE.Color();
  const pushV = (x, y, z) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); };
  const quad = (a, b, cc, d) => { pushV(...a); pushV(...b); pushV(...cc); pushV(...a); pushV(...cc); pushV(...d); };
  const WY = -0.45, SKIRT = -2.2, WL = -0.16;
  const g1 = new THREE.Color('#93a84a'), g2 = new THREE.Color('#6f8a3a'), sand = new THREE.Color('#d6c18c'), rock = new THREE.Color('#a29b86'), bed = new THREE.Color('#5f7f70');
  const hY = (x, z) => W.isWater(x, z) ? WY : 0;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const t = W.terrain[W.idx(x, z)], j = (U.hash2(x, z, 11) - 0.5) * 0.06;
    if (t === 1) c.copy(bed);
    else if (t === 3) c.copy(sand);
    else if (t === 2) c.copy(rock);
    else c.copy(g1).lerp(g2, U.fbm(x * 0.12, z * 0.12, W.seed + 21, 3));
    c.offsetHSL(0, 0, j);
    const y = hY(x, z);
    quad([x, y, z], [x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z]);
  }
  // Berges
  c.set('#a88d62');
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    if (!W.isWater(x, z)) continue;
    if (x > 0 && !W.isWater(x - 1, z)) quad([x, 0, z], [x, 0, z + 1], [x, WY, z + 1], [x, WY, z]);
    if (x < N - 1 && !W.isWater(x + 1, z)) quad([x + 1, 0, z], [x + 1, 0, z + 1], [x + 1, WY, z + 1], [x + 1, WY, z]);
    if (z > 0 && !W.isWater(x, z - 1)) quad([x, 0, z], [x + 1, 0, z], [x + 1, WY, z], [x, WY, z]);
    if (z < N - 1 && !W.isWater(x, z + 1)) quad([x, 0, z + 1], [x + 1, 0, z + 1], [x + 1, WY, z + 1], [x, WY, z + 1]);
  }
  // Socle (effet diorama)
  for (let k = 0; k < N; k++) {
    for (const [x0, z0, x1, z1, tx, tz] of [[k, 0, k + 1, 0, k, 0], [k, N, k + 1, N, k, N - 1], [0, k, 0, k + 1, 0, k], [N, k, N, k + 1, N - 1, k]]) {
      const top = W.isWater(tx, tz) ? WL : 0;
      c.set('#8a6e4a'); quad([x0, top, z0], [x1, top, z1], [x1, -0.9, z1], [x0, -0.9, z0]);
      c.set('#6b5538'); quad([x0, -0.9, z0], [x1, -0.9, z1], [x1, SKIRT, z1], [x0, SKIRT, z0]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const ground = new THREE.Mesh(g, R.groundMat);
  ground.receiveShadow = true;
  R.scene.add(ground); R.static.push(ground);

  // Eau animée
  const wg = new THREE.PlaneGeometry(N, N, N, N); wg.rotateX(-Math.PI / 2); wg.translate(N / 2, WL, N / 2);
  R.water = new THREE.Mesh(wg, R.waterMat);
  R.water.receiveShadow = true;
  R.scene.add(R.water); R.static.push(R.water);

  // Rochers
  const rocks = [];
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (W.terrain[W.idx(x, z)] === 2) rocks.push([x, z]);
  const rm = new THREE.InstancedMesh(M.rockGeo(), M.mat, Math.max(1, rocks.length * 2));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  let k = 0;
  for (const [x, z] of rocks) for (let r = 0; r < 2; r++) {
    const h = U.hash2(x, z, 50 + r);
    e.set(0, h * 6.28, 0); q.setFromEuler(e); const sc = 0.8 + h * 0.9;
    m4.compose(p.set(x + 0.25 + 0.5 * U.hash2(x, z, 60 + r), 0, z + 0.25 + 0.5 * U.hash2(x, z, 70 + r)), q, s.set(sc, sc * (0.8 + h), sc));
    rm.setMatrixAt(k++, m4);
  }
  rm.count = k; rm.castShadow = rm.receiveShadow = true;
  R.scene.add(rm); R.static.push(rm);

  // Arche d'entrée
  const arch = new THREE.Mesh(M.archGeo(), M.mat);
  arch.position.set(W.entry.x + 0.5, 0, W.entry.z + 0.5);
  arch.castShadow = arch.receiveShadow = true;
  R.scene.add(arch); R.static.push(arch);
};

R.rebuildTrees = function () {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const counts = [0, 0, 0];
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const v = W.trees[W.idx(x, z)]; if (!v) continue;
    const h = U.hash2(x, z, 99);
    e.set(0, h * 6.28, 0); q.setFromEuler(e);
    const sc = 0.85 + U.hash2(x, z, 98) * 0.45;
    m4.compose(p.set(x + 0.5 + (h - 0.5) * 0.3, 0, z + 0.5 + (U.hash2(x, z, 97) - 0.5) * 0.3), q, s.set(sc, sc, sc));
    R.trees[v - 1].setMatrixAt(counts[v - 1]++, m4);
  }
  R.trees.forEach((m, i) => { m.count = counts[i]; m.instanceMatrix.needsUpdate = true; });
  R.treesDirty = false;
};

R.rebuildRoads = function () {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  let nb = 0, na = 0;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    if (!W.road[W.idx(x, z)]) continue;
    m4.makeTranslation(x + 0.5, 0, z + 0.5);
    R.roadBase.setMatrixAt(nb, m4); R.roadCenter.setMatrixAt(nb, m4); nb++;
    const dirs = [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]];
    for (const [dx, dz, ry] of dirs) {
      const nx = x + dx, nz = z + dz;
      const link = (W.inB(nx, nz) && W.road[W.idx(nx, nz)]) || (W.isEntry(x, z) && dx === -1);
      if (!link) continue;
      e.set(0, ry, 0); q.setFromEuler(e);
      m4.compose(p.set(x + 0.5, 0, z + 0.5), q, s);
      R.roadArm.setMatrixAt(na++, m4);
    }
  }
  R.roadBase.count = nb; R.roadCenter.count = nb; R.roadArm.count = na;
  for (const m of [R.roadBase, R.roadCenter, R.roadArm]) m.instanceMatrix.needsUpdate = true;
};

// ---------- Bâtiments ----------
R.addBuilding = function (b) {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(M.get(b), M.mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  g.add(mesh); g.userData.mesh = mesh;
  if (b.type === 'farm') {
    const wm = new THREE.Mesh(M.wheatGeo(), M.mat);
    wm.castShadow = true; wm.position.y = 0.03; g.add(wm); g.userData.wheat = wm;
  }
  g.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
  g.rotation.y = b.rot;
  g.userData.bid = b.id;
  g.userData.born = R.time;
  g.scale.set(1, 0.01, 1);
  R.scene.add(g); R.bld.set(b.id, g);
};
R.refreshBuilding = function (b) {
  const g = R.bld.get(b.id); if (!g) return;
  g.userData.mesh.geometry = M.get(b);
  g.userData.born = R.time; g.scale.y = 0.6;
};
R.removeBuilding = function (b) {
  const g = R.bld.get(b.id); if (!g) return;
  R.scene.remove(g); R.bld.delete(b.id);
  const f = R.fires.get(b.id); if (f) { R.scene.remove(f); R.fires.delete(b.id); }
};

// ---------- Marcheurs ----------
R.addWalker = function (w) {
  const m = new THREE.Mesh(M.walkerGeo(w.role), M.mat);
  m.castShadow = true;
  R.scene.add(m); R.walkers.set(w.id, m);
};
R.removeWalker = function (w) {
  const m = R.walkers.get(w.id); if (!m) return;
  R.scene.remove(m); R.walkers.delete(w.id);
};

R.clearDynamic = function () {
  for (const g of R.bld.values()) R.scene.remove(g);
  for (const m of R.walkers.values()) R.scene.remove(m);
  for (const f of R.fires.values()) R.scene.remove(f);
  R.bld.clear(); R.walkers.clear(); R.fires.clear();
};

// ---------- Aides au placement ----------
R.setGhost = function (type, x, z, ok) {
  if (!type) { R.ghost.visible = false; return; }
  const d = DEFS[type];
  R.ghost.geometry = M.getType(type);
  R.ghost.position.set(x + d.w / 2, 0.01, z + d.d / 2);
  R.ghostMat.emissive.set(ok ? 0x1f5a1f : 0x7a1010);
  R.ghost.visible = true;
};
R.setMarkers = function (list) {
  const m4 = new THREE.Matrix4(), c = new THREE.Color();
  let k = 0;
  for (const t of list) {
    if (k >= N * N) break;
    m4.makeTranslation(t.x + 0.5, 0.07, t.z + 0.5);
    R.markers.setMatrixAt(k, m4); R.markers.setColorAt(k, c.set(t.color)); k++;
  }
  R.markers.count = k;
  R.markers.instanceMatrix.needsUpdate = true;
  if (R.markers.instanceColor) R.markers.instanceColor.needsUpdate = true;
};
R.setHover = function (x, z, w, d) {
  if (x == null) { R.hover.visible = false; return; }
  R.hover.position.set(x, 0.08, z); R.hover.scale.set(w, 1, d); R.hover.visible = true;
};
R.setSelection = function (b) {
  if (!b) { R.sel.visible = false; return; }
  R.sel.position.set(b.x, 0.09, b.z); R.sel.scale.set(b.w, 1, b.d); R.sel.visible = true;
};

// ---------- Calques ----------
R.updateOverlay = function () {
  const m4 = new THREE.Matrix4(), c = new THREE.Color();
  R.ovTiles.count = 0; R.ovCols.count = 0;
  if (!R.overlay) return;
  if (R.overlay === 'water') {
    let k = 0;
    for (let i = 0; i < N * N; i++) {
      const v = S.waterMap[i]; if (!v || W.terrain[i] === 1) continue;
      m4.makeTranslation(i % N + 0.5, 0.09, Math.floor(i / N) + 0.5);
      R.ovTiles.setMatrixAt(k, m4); R.ovTiles.setColorAt(k, c.set(v === 2 ? 0x1e6fd9 : 0x7fc4ff)); k++;
    }
    R.ovTiles.count = k;
    R.ovTiles.instanceMatrix.needsUpdate = true; if (R.ovTiles.instanceColor) R.ovTiles.instanceColor.needsUpdate = true;
  } else {
    let k = 0;
    const key = R.overlay === 'fire' ? 'fire' : 'damage';
    for (const b of S.b.values()) {
      if (b.type === 'ruins') continue;
      const v = U.clamp(b[key], 0, 100) / 100;
      m4.makeScale(1, 0.05 + v * 2.2, 1); m4.setPosition(b.x + b.w / 2, 0, b.z + b.d / 2);
      R.ovCols.setMatrixAt(k, m4);
      R.ovCols.setColorAt(k, c.setHSL(0.16 * (1 - v), 0.85, 0.5)); k++;
    }
    R.ovCols.count = k;
    R.ovCols.instanceMatrix.needsUpdate = true; if (R.ovCols.instanceColor) R.ovCols.instanceColor.needsUpdate = true;
  }
};
R.setOverlay = function (o) {
  R.overlay = R.overlay === o ? null : o;
  for (const g of R.bld.values()) g.visible = !R.overlay || R.overlay === 'water';
  R.updateOverlay();
  return R.overlay;
};

// ---------- Feu ----------
R.makeFire = function (b) {
  const g = new THREE.Group();
  const n = 2 + b.w;
  for (let i = 0; i < n; i++) {
    const f = new THREE.Mesh(R.flameGeo, R.flameMats[i % 2]);
    f.position.set((Math.random() - 0.5) * b.w * 0.7, 0.1, (Math.random() - 0.5) * b.d * 0.7);
    f.userData.ph = Math.random() * 6; g.add(f);
  }
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(R.smokeGeo, R.smokeMat);
    s.userData.ph = i / 4; s.userData.smoke = true; g.add(s);
  }
  g.position.set(b.x + b.w / 2, 0.2, b.z + b.d / 2);
  R.scene.add(g); R.fires.set(b.id, g);
};
R.updateFires = function (t) {
  for (const [id, g] of R.fires) {
    const b = S.b.get(id);
    if (!b || b.burning <= 0) { R.scene.remove(g); R.fires.delete(id); }
  }
  for (const b of S.b.values()) if (b.burning > 0 && !R.fires.has(b.id)) R.makeFire(b);
  for (const g of R.fires.values()) {
    for (const m of g.children) {
      if (m.userData.smoke) {
        const ph = (t * 0.35 + m.userData.ph) % 1;
        m.position.set(Math.sin(ph * 5 + m.userData.ph * 9) * 0.2, 0.5 + ph * 2.2, Math.cos(ph * 4) * 0.2);
        const sc = 0.6 + ph * 1.8; m.scale.set(sc, sc, sc);
      } else {
        const k = 0.7 + Math.sin(t * 14 + m.userData.ph) * 0.3 + Math.sin(t * 23 + m.userData.ph * 2) * 0.15;
        m.scale.set(1, k * 1.6, 1);
      }
    }
  }
};

// ---------- Image ----------
R.frame = function (dt) {
  R.time += dt;
  const t = R.time;
  R.azim += (R.azimGoal - R.azim) * Math.min(1, dt * 8);
  R.zoom += (R.zoomGoal - R.zoom) * Math.min(1, dt * 10);
  if (R.fp.on) R.updateFP(dt); else R.updateCamera();
  if (R.treesDirty) R.rebuildTrees();

  // Vagues
  const wp = R.water.geometry.attributes.position;
  for (let i = 0; i < wp.count; i++) {
    const x = wp.getX(i), z = wp.getZ(i);
    wp.setY(i, -0.16 + Math.sin(x * 0.9 + t * 1.4) * 0.025 + Math.cos(z * 0.7 + t * 1.1) * 0.025);
  }
  wp.needsUpdate = true;
  if ((R._n = (R._n || 0) + 1) % 4 === 0) R.water.geometry.computeVertexNormals();

  // Apparition des bâtiments, blé
  for (const [id, g] of R.bld) {
    if (g.scale.y < 1) g.scale.y = Math.min(1, g.scale.y + dt * 3.5);
    if (g.userData.wheat) { const b = S.b.get(id); if (b) g.userData.wheat.scale.y = 0.08 + 0.92 * b.progress / 100; }
  }
  // Marcheurs
  for (const w of S.walkers) {
    const m = R.walkers.get(w.id); if (!m) continue;
    m.position.set(w.px, 0.045 + (w.role === 'cart' ? 0 : Math.abs(Math.sin(t * 11 + w.id)) * 0.025), w.pz);
    m.rotation.y = w.dir;
    m.visible = !R.overlay || R.overlay === 'water';
  }
  R.updateFires(t);
  R.renderer.render(R.scene, R.activeCam());
};

// ---------- Mini-carte ----------
R.drawMinimap = function (ctx) {
  const s = ctx.canvas.width / N;
  const img = ctx.createImageData(N, N);
  const cBld = { house: [196, 120, 70], ruins: [80, 70, 60] };
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = W.idx(x, z), t = W.terrain[i];
    let c = t === 1 ? [70, 130, 175] : t === 2 ? [150, 144, 125] : t === 3 ? [214, 193, 140] : [150, 166, 84];
    if (W.trees[i]) c = [70, 105, 50];
    if (W.road[i]) c = [225, 212, 175];
    if (W.bld[i]) { const b = S.b.get(W.bld[i]); c = (b && cBld[b.type]) || [235, 225, 205]; if (b && b.burning > 0) c = [255, 90, 30]; }
    const o = i * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
  }
  if (!R._mmc) { R._mmc = document.createElement('canvas'); R._mmc.width = R._mmc.height = N; }
  R._mmc.getContext('2d').putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(R._mmc, 0, 0, ctx.canvas.width, ctx.canvas.height);
  if (R.fp.on) {
    const f = R.fp;
    ctx.fillStyle = '#fff6d8'; ctx.strokeStyle = '#fff6d8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(f.x * s, f.z * s, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(f.x * s, f.z * s); ctx.lineTo((f.x - Math.sin(f.yaw) * 4) * s, (f.z - Math.cos(f.yaw) * 4) * s); ctx.stroke();
    return;
  }
  // Vue courante
  const vw = (R.fr / R.zoom) * (R.aspect || 1), vh = (R.fr / R.zoom) / Math.sin(R.elev);
  ctx.save();
  ctx.translate(R.target.x * s, R.target.z * s);
  ctx.rotate(-R.azim);
  ctx.strokeStyle = '#fff6d8'; ctx.lineWidth = 1.5;
  ctx.strokeRect(-vw * s, -vh * s, vw * 2 * s, vh * 2 * s);
  ctx.restore();
};
