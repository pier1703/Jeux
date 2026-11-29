'use strict';
// Interface : panneau de construction, souris/clavier, infobulles, messages.
const UI = { tool: null, selected: null, hover: null, drag: null, keys: new Set(), pan: null, preview: null };
const $ = (s) => document.querySelector(s);
UI.compact = () => window.matchMedia('(max-height: 560px), (max-width: 760px)').matches;

UI.init = function () {
  // Panneau de construction
  const panel = $('#build');
  for (const cat of CATS) {
    const sec = document.createElement('section');
    sec.innerHTML = `<h3>${cat.name}</h3>`;
    const grid = document.createElement('div'); grid.className = 'tools';
    for (const t of cat.items) {
      const d = DEFS[t];
      const btn = document.createElement('button');
      btn.className = 'tool'; btn.dataset.tool = t; btn.id = 'tool-' + t;
      btn.innerHTML = `<span class="ic">${d.icon}</span><span class="nm">${d.name}</span><span class="ct">${d.cost} Dn</span>${d.key ? `<kbd>${d.key}</kbd>` : ''}`;
      btn.addEventListener('click', () => UI.setTool(UI.tool === t ? null : t));
      btn.addEventListener('mouseenter', () => UI.showDesc(t));
      btn.addEventListener('mouseleave', () => UI.showDesc(UI.tool));
      grid.appendChild(btn);
    }
    sec.appendChild(grid); panel.appendChild(sec);
  }
  const desc = document.createElement('p'); desc.id = 'tooldesc'; panel.appendChild(desc);
  UI.showDesc(null);

  // Barre du haut
  document.querySelectorAll('[data-speed]').forEach(b => b.addEventListener('click', () => UI.setSpeed(+b.dataset.speed)));
  document.querySelectorAll('[data-overlay]').forEach(b => b.addEventListener('click', () => UI.toggleOverlay(b.dataset.overlay)));
  $('#btn-save').addEventListener('click', UI.save);
  $('#btn-load').addEventListener('click', UI.load);
  $('#btn-new').addEventListener('click', () => UI.modal('confirm'));
  $('#btn-help').addEventListener('click', () => UI.modal('help'));
  $('#confirm-yes').addEventListener('click', () => { UI.modal(null); UI.select(null); UI.setView(false); S.newGame((Math.random() * 1e9) | 0); UI.updateUndo(); UI.pushMsg('Nouvelle cité fondée. Bonne chance, gouverneur !', 'good'); });
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => UI.modal(null)));
  const tgl = $('#build-toggle');
  const syncToggle = () => { const c = document.body.classList.contains('build-collapsed'); tgl.textContent = UI.compact() ? (c ? '🔨' : '▾') : 'Construire'; };
  tgl.addEventListener('click', () => { document.body.classList.toggle('build-collapsed'); syncToggle(); });
  window.addEventListener('resize', syncToggle); syncToggle();

  // Mini-carte
  const mm = $('#minimap');
  UI.mmCtx = mm.getContext('2d');
  const mmMove = (e) => { const r = mm.getBoundingClientRect(); R.focus((e.clientX - r.left) / r.width * N, (e.clientY - r.top) / r.height * N); };
  mm.addEventListener('pointerdown', (e) => { mmMove(e); mm.setPointerCapture(e.pointerId); UI.mmDrag = true; });
  mm.addEventListener('pointermove', (e) => { if (UI.mmDrag) mmMove(e); });
  mm.addEventListener('pointerup', () => { UI.mmDrag = false; });

  // Souris
  const cv = $('#game');
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', UI.onDown);
  window.addEventListener('pointermove', UI.onMove);
  window.addEventListener('pointerup', UI.onUp);
  window.addEventListener('pointercancel', (e) => { if (R.fp.on) UI.look = null; else if (e.pointerType === 'touch') UI.touchUp(e); });
  $('#btn-undo').addEventListener('click', UI.undo);
  $('#btn-view').addEventListener('click', () => UI.setView(!R.fp.on));
  $('#btn-ok').addEventListener('click', UI.fpValidate);
  UI.initJoystick();
  UI.updateUndo();

  // Commandes tactiles
  document.querySelectorAll('[data-rot]').forEach(b => b.addEventListener('click', () => R.rotate(+b.dataset.rot)));
  $('#btn-cancel').addEventListener('click', () => UI.setTool(null));
  cv.addEventListener('wheel', (e) => { e.preventDefault(); R.zoomBy(e.deltaY > 0 ? 0.87 : 1.15); }, { passive: false });
  cv.addEventListener('pointerleave', () => { $('#tip').hidden = true; });

  // Clavier
  window.addEventListener('keydown', UI.onKey);
  window.addEventListener('keyup', (e) => UI.keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => UI.keys.clear());
};

UI.showDesc = function (t) {
  const el = $('#tooldesc');
  if (!t) { el.innerHTML = '<b>Inspecter</b> Cliquez sur un bâtiment pour voir son état. Clic droit ou Échap pour annuler un outil.'; return; }
  const d = DEFS[t];
  el.innerHTML = `<b>${d.name}</b> ${d.desc}`;
};
UI.setTool = function (t) {
  UI.tool = t; UI.drag = null;
  document.body.classList.remove('anchoring');
  const badge = $('#toolbadge');
  if (badge) { badge.hidden = !t; if (t) badge.textContent = `${DEFS[t].icon} ${DEFS[t].name} · ${DEFS[t].cost} Dn`; }
  document.querySelectorAll('.tool').forEach(b => b.classList.toggle('active', b.dataset.tool === t));
  document.body.classList.toggle('building', !!t);
  UI.showDesc(t);
  if (t) UI.select(null);
  UI.refreshPreview();
};
UI.setSpeed = function (s) {
  S.speed = s;
  document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('active', +b.dataset.speed === s));
};
UI.toggleOverlay = function (o) {
  const cur = R.setOverlay(o);
  document.querySelectorAll('[data-overlay]').forEach(b => b.classList.toggle('active', b.dataset.overlay === cur));
};
UI.modal = function (id) {
  document.querySelectorAll('.modal').forEach(m => { m.hidden = m.id !== 'modal-' + id; });
  $('#scrim').hidden = !id;
};

// ---------- Souris ----------
UI.onDown = function (e) {
  UI.isTouch = e.pointerType === 'touch';
  if (R.fp.on) return UI.fpDown(e);
  if (UI.isTouch) return UI.touchDown(e);
  if (e.button === 1 || e.button === 2) {
    UI.pan = { x: e.clientX, y: e.clientY, moved: 0, button: e.button };
    return;
  }
  if (e.button !== 0) return;
  const p = R.pick(e.clientX, e.clientY); if (!p) return;
  if (!UI.tool) {
    const b = S.at(p.x, p.z);
    UI.select(b ? b.id : null);
    if (!b) UI.pan = { x: e.clientX, y: e.clientY, moved: 0, button: 0 };
    return;
  }
  if (['road', 'clear', 'house'].includes(UI.tool)) UI.drag = { sx: p.x, sz: p.z, ex: p.x, ez: p.z };
  else UI.commitSingle();
  UI.refreshPreview();
};
UI.onMove = function (e) {
  if (R.fp.on) return UI.fpMove(e);
  if (e.pointerType === 'touch') return UI.touchMove(e);
  UI.mouse = { x: e.clientX, y: e.clientY };
  if (UI.pan) {
    const dx = e.clientX - UI.pan.x, dy = e.clientY - UI.pan.y;
    UI.pan.moved += Math.abs(dx) + Math.abs(dy);
    R.pan(dx, dy);
    UI.pan.x = e.clientX; UI.pan.y = e.clientY;
    return;
  }
  if (e.target !== $('#game')) { UI.hover = null; R.setHover(null); return; }
  const p = R.pick(e.clientX, e.clientY);
  UI.hover = p && W.inB(p.x, p.z) ? p : null;
  if (UI.drag && p) { UI.drag.ex = U.clamp(p.x, 0, N - 1); UI.drag.ez = U.clamp(p.z, 0, N - 1); }
  UI.refreshPreview();
};
UI.onUp = function (e) {
  if (R.fp.on) return UI.fpUp(e);
  if (e.pointerType === 'touch') return UI.touchUp(e);
  if (UI.pan) {
    if (UI.pan.button === 2 && UI.pan.moved < 5) UI.setTool(null);
    UI.pan = null; return;
  }
  if (UI.drag && e.button === 0) { UI.commitDrag(); UI.drag = null; UI.refreshPreview(); }
};

// ---------- Tactile ----------
// 1 doigt : déplacer la vue (sans outil) ou construire (avec outil) · 2 doigts : zoom et déplacement
UI.tp = new Map(); UI.tg = null;
const DRAG_TOOLS = ['road', 'clear', 'house'];
UI.pinch = function () {
  const [a, b] = [...UI.tp.values()];
  return { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
};
UI.touchDown = function (e) {
  e.preventDefault();
  UI.tp.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (UI.tp.size === 2) {
    UI.drag = null; UI.hover = null;
    UI.tg = Object.assign({ mode: 'pinch' }, UI.pinch());
    UI.refreshPreview(); $('#tip').hidden = true;
    return;
  }
  if (UI.tp.size > 2) return;
  UI.mouse = { x: e.clientX, y: e.clientY };
  UI.tg = { mode: UI.tool ? 'build' : 'pan', lx: e.clientX, ly: e.clientY, moved: 0 };
  if (UI.tool) {
    const p = R.pick(e.clientX, e.clientY);
    if (p && W.inB(p.x, p.z)) {
      UI.hover = p;
      if (DRAG_TOOLS.includes(UI.tool)) UI.drag = { sx: p.x, sz: p.z, ex: p.x, ez: p.z };
    }
    UI.refreshPreview();
  }
};
UI.touchMove = function (e) {
  if (!UI.tp.has(e.pointerId)) return;
  UI.tp.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const g = UI.tg; if (!g) return;
  if (g.mode === 'pinch') {
    if (UI.tp.size < 2) return;
    const s = UI.pinch();
    R.zoomGoal = R.zoom = U.clamp(R.zoomGoal * s.dist / g.dist, 0.45, 4);
    R.pan(s.mx - g.mx, s.my - g.my);
    Object.assign(g, s);
    return;
  }
  const dx = e.clientX - g.lx, dy = e.clientY - g.ly;
  g.moved += Math.abs(dx) + Math.abs(dy); g.lx = e.clientX; g.ly = e.clientY;
  if (g.mode === 'pan') { R.pan(dx, dy); return; }
  UI.mouse = { x: e.clientX, y: e.clientY };
  const p = R.pick(e.clientX, e.clientY);
  if (p && W.inB(p.x, p.z)) {
    UI.hover = p;
    if (UI.drag) { UI.drag.ex = p.x; UI.drag.ez = p.z; }
  }
  UI.refreshPreview();
};
UI.touchUp = function (e) {
  if (!UI.tp.has(e.pointerId)) return;
  UI.tp.delete(e.pointerId);
  const g = UI.tg; if (!g) return;
  if (g.mode === 'pinch') { if (!UI.tp.size) UI.tg = null; return; }
  UI.tg = null;
  if (e.type === 'pointercancel') { UI.drag = null; UI.hover = null; UI.refreshPreview(); return; }
  if (g.mode === 'pan') {
    if (g.moved < 12) { const p = R.pick(e.clientX, e.clientY); const b = p && S.at(p.x, p.z); UI.select(b ? b.id : null); }
    return;
  }
  if (UI.drag) { UI.commitDrag(); UI.drag = null; }
  else if (UI.hover) UI.commitSingle();
  UI.hover = null; UI.refreshPreview(); $('#tip').hidden = true;
};

// ---------- Vue immersive (première personne) ----------
// Glisser : regarder autour · toucher/cliquer : agir à l'endroit visé · joystick ou Z Q S D : marcher.
// Routes, logements et dégagement : 1er toucher = point de départ, 2e toucher (ou ✓) = point d'arrivée.
UI.setView = function (fp) {
  UI.drag = null; UI.look = null; UI.hover = null;
  document.body.classList.remove('anchoring');
  R.setFP(fp);
  document.body.classList.toggle('fpv', fp);
  $('#btn-view').textContent = fp ? '🗺️' : '👁️';
  $('#btn-view').title = fp ? 'Vue en plan (V)' : 'Vue immersive (V)';
  UI.refreshPreview();
  if (fp) UI.hint('fpv', UI.isTouch || document.body.classList.contains('touch')
    ? 'Vue immersive : joystick pour marcher, glissez pour regarder, touchez le sol pour construire.'
    : 'Vue immersive : Z Q S D pour marcher, glissez pour regarder, cliquez pour construire.');
};
UI.fpDown = function (e) {
  if (UI.look) return;
  if (e.pointerType === 'mouse' && e.button === 2) { UI.setTool(null); return; }
  UI.look = { id: e.pointerId, lx: e.clientX, ly: e.clientY, moved: 0 };
};
UI.fpMove = function (e) {
  if (e.pointerType === 'mouse') UI.mouse = { x: e.clientX, y: e.clientY };
  const g = UI.look;
  if (g && e.pointerId === g.id) {
    const dx = e.clientX - g.lx, dy = e.clientY - g.ly;
    g.moved += Math.abs(dx) + Math.abs(dy); g.lx = e.clientX; g.ly = e.clientY;
    const k = e.pointerType === 'touch' ? 0.006 : 0.004;
    R.fpLook(-dx * k, -dy * k);
    return;
  }
  if (e.pointerType === 'mouse' && e.target === $('#game')) {
    const p = R.pick(e.clientX, e.clientY);
    UI.hover = p && W.inB(p.x, p.z) ? p : null;
    if (UI.drag && UI.hover) { UI.drag.ex = UI.hover.x; UI.drag.ez = UI.hover.z; }
    UI.refreshPreview();
  }
};
UI.fpUp = function (e) {
  const g = UI.look;
  if (!g || e.pointerId !== g.id) return;
  UI.look = null;
  if (g.moved < 10) UI.fpAction(e.clientX, e.clientY);
};
UI.fpAction = function (cx, cy) {
  UI.mouse = { x: cx, y: cy };
  const p = R.pick(cx, cy);
  if (!UI.tool) {
    const b = R.pickBuilding(cx, cy) || (p && S.at(p.x, p.z));
    UI.select(b ? b.id : null);
    return;
  }
  if (!p || !W.inB(p.x, p.z)) return;
  if (DRAG_TOOLS.includes(UI.tool)) {
    if (!UI.drag) { UI.drag = { sx: p.x, sz: p.z, ex: p.x, ez: p.z }; document.body.classList.add('anchoring'); }
    else { UI.drag.ex = p.x; UI.drag.ez = p.z; UI.commitDrag(); UI.drag = null; document.body.classList.remove('anchoring'); }
  } else { UI.hover = p; UI.commitSingle(); UI.hover = null; }
  UI.refreshPreview();
};
UI.fpValidate = function () {
  if (!UI.drag) return;
  UI.commitDrag(); UI.drag = null; document.body.classList.remove('anchoring'); UI.refreshPreview();
};
UI.centerPick = function () {
  const r = $('#game').getBoundingClientRect();
  return R.pick(r.left + r.width / 2, r.top + r.height / 2);
};
UI.joy = { x: 0, y: 0 };
UI.initJoystick = function () {
  const base = $('#joy'), knob = $('#joy i');
  let id = null;
  const set = (e) => {
    const r = base.getBoundingClientRect(), R0 = r.width / 2;
    let dx = e.clientX - (r.left + R0), dy = e.clientY - (r.top + R0);
    const l = Math.hypot(dx, dy), m = R0 * 0.75;
    if (l > m) { dx *= m / l; dy *= m / l; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    UI.joy = { x: dx / m, y: dy / m };
  };
  base.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; base.setPointerCapture(id); set(e); });
  base.addEventListener('pointermove', (e) => { if (e.pointerId === id) { e.stopPropagation(); set(e); } });
  const end = (e) => { if (e.pointerId !== id) return; e.stopPropagation(); id = null; UI.joy = { x: 0, y: 0 }; knob.style.transform = ''; };
  base.addEventListener('pointerup', end); base.addEventListener('pointercancel', end);
};

// Bouton « retour » d'Android : ferme ce qui est ouvert. Renvoie false s'il n'y avait rien.
UI.back = function () {
  if (!$('#scrim').hidden) { UI.modal(null); return true; }
  if (UI.drag && R.fp.on) { UI.drag = null; document.body.classList.remove('anchoring'); UI.refreshPreview(); return true; }
  if (UI.tool) { UI.setTool(null); return true; }
  if (UI.selected) { UI.select(null); return true; }
  return false;
};

UI.onKey = function (e) {
  const k = e.key.toLowerCase();
  if (e.target.tagName === 'INPUT') return;
  UI.keys.add(k);
  if (k === 'escape') { if (!$('#scrim').hidden) UI.modal(null); else if (UI.tool) UI.setTool(null); else UI.select(null); }
  else if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); UI.undo(); }
  else if (k === 'v') UI.setView(!R.fp.on);
  else if (k === 'a') R.rotate(-1);
  else if (k === 'e') R.rotate(1);
  else if (k === ' ') { e.preventDefault(); UI.setSpeed(S.speed ? 0 : 1); }
  else if (k === '+' || k === '=') R.zoomBy(1.2);
  else if (k === '-') R.zoomBy(1 / 1.2);
  else if (k === 'r') UI.setTool('road');
  else if (k === 'x') UI.setTool('clear');
  else if (k === 'l') UI.setTool('house');
  else if (k === '1') UI.toggleOverlay('water');
  else if (k === '2') UI.toggleOverlay('fire');
  else if (k === '3') UI.toggleOverlay('damage');
};

// ---------- Aperçu et construction ----------
UI.roadPath = function (d) {
  const out = [];
  const horizFirst = Math.abs(d.ex - d.sx) >= Math.abs(d.ez - d.sz);
  const step = (a, b) => (b >= a ? 1 : -1);
  if (horizFirst) {
    for (let x = d.sx; x !== d.ex + step(d.sx, d.ex); x += step(d.sx, d.ex)) out.push([x, d.sz]);
    for (let z = d.sz + step(d.sz, d.ez); z !== d.ez + step(d.sz, d.ez); z += step(d.sz, d.ez)) if (d.sz !== d.ez) out.push([d.ex, z]);
  } else {
    for (let z = d.sz; z !== d.ez + step(d.sz, d.ez); z += step(d.sz, d.ez)) out.push([d.sx, z]);
    for (let x = d.sx + step(d.sx, d.ex); x !== d.ex + step(d.sx, d.ex); x += step(d.sx, d.ex)) if (d.sx !== d.ex) out.push([x, d.ez]);
  }
  return out;
};
UI.rect = function (d) {
  const out = [];
  for (let x = Math.min(d.sx, d.ex); x <= Math.max(d.sx, d.ex); x++) for (let z = Math.min(d.sz, d.ez); z <= Math.max(d.sz, d.ez); z++) out.push([x, z]);
  return out;
};
UI.anchor = function (t, p) { const d = DEFS[t]; return { x: p.x - Math.floor((d.w - 1) / 2), z: p.z - Math.floor((d.d - 1) / 2) }; };

UI.refreshPreview = function () {
  const tip = $('#tip');
  const t = UI.tool, p = UI.hover;
  R.setGhost(null); R.setMarkers([]);
  if (!p && !UI.drag) { R.setHover(null); tip.hidden = true; return; }
  let text = '', bad = false;
  if (!t) {
    tip.hidden = true;
    const b = p && S.at(p.x, p.z);
    if (b) R.setHover(b.x, b.z, b.w, b.d); else if (p) R.setHover(p.x, p.z, 1, 1);
    return;
  }
  const d = DEFS[t];
  if (t === 'road' || t === 'clear' || t === 'house') {
    const drag = UI.drag || { sx: p.x, sz: p.z, ex: p.x, ez: p.z };
    const tiles = t === 'road' ? UI.roadPath(drag) : UI.rect(drag);
    const marks = []; let n = 0, budget = S.money;
    for (const [x, z] of tiles) {
      let ok;
      if (t === 'road') { const pr = S.roadProblem(x, z); if (pr === 'exists') { marks.push({ x, z, color: 0xf0e2b0 }); continue; } ok = !pr; if (pr && tiles.length === 1) text = pr; }
      else if (t === 'house') { const pr = S.tileProblem(x, z); ok = !pr; if (pr && tiles.length === 1) text = pr; }
      else { ok = S.clearable(x, z); if (!ok) { marks.push({ x, z, color: 0xffffff }); continue; } }
      if (ok && budget >= d.cost) { budget -= d.cost; n++; marks.push({ x, z, color: t === 'clear' ? 0xff7a3a : 0x5fe07a }); }
      else marks.push({ x, z, color: 0xff4040 });
    }
    R.setMarkers(marks);
    R.setHover(null);
    const cost = n * d.cost;
    if (!text) text = n ? `${d.name} · ${n} case${n > 1 ? 's' : ''} · ${cost} Dn` : (S.money < d.cost ? 'Fonds insuffisants' : d.name);
    bad = !n;
  } else if (p) {
    const a = UI.anchor(t, p);
    const pr = S.canPlace(t, a.x, a.z);
    R.setGhost(t, a.x, a.z, !pr);
    R.setHover(a.x, a.z, d.w, d.d);
    if (d.radius) {
      const marks = [];
      for (let x = a.x - d.radius; x < a.x + d.w + d.radius; x++) for (let z = a.z - d.radius; z < a.z + d.d + d.radius; z++) if (W.inB(x, z)) marks.push({ x, z, color: 0x4aa8ff });
      R.setMarkers(marks);
    }
    text = pr ? `${d.name} · ${pr}` : `${d.name} · ${d.cost} Dn`;
    bad = !!pr;
  }
  if (UI.mouse) {
    tip.hidden = false; tip.textContent = text; tip.classList.toggle('bad', bad);
    tip.style.transform = UI.isTouch ? `translate(calc(${UI.mouse.x}px - 50%), ${UI.mouse.y - 86}px)` : `translate(${UI.mouse.x + 16}px, ${UI.mouse.y + 18}px)`;
  }
};

UI.commitSingle = function () {
  const p = UI.hover; if (!p) return;
  const t = UI.tool, a = UI.anchor(t, p);
  const pr = S.canPlace(t, a.x, a.z);
  if (pr) { UI.pushMsg(`${DEFS[t].name} : ${pr}`, 'warn'); return; }
  S.beginAction(DEFS[t].name);
  S.place(t, a.x, a.z);
  S.endAction(); UI.updateUndo();
  if (t === 'reservoir') UI.hint('reservoir', 'Les fontaines doivent se trouver à 12 cases maximum du réservoir.');
};
UI.commitDrag = function () {
  const t = UI.tool, d = UI.drag, def = DEFS[t];
  const tiles = t === 'road' ? UI.roadPath(d) : UI.rect(d);
  let poor = false;
  S.beginAction(def.name);
  for (const [x, z] of tiles) {
    if (S.money < def.cost) { poor = true; break; }
    if (t === 'road') S.buildRoad(x, z);
    else if (t === 'house') { if (!S.tileProblem(x, z)) S.place('house', x, z); }
    else if (S.clearable(x, z)) { if (S.clearTile(x, z)) S.money -= def.cost; }
  }
  if (poor) UI.pushMsg('Fonds insuffisants pour terminer.', 'warn');
  if (S.roadsDirty) S.recomputeRoads();
  S.endAction(); UI.updateUndo();
};
UI.undo = function () {
  const r = S.undo();
  if (r) UI.pushMsg(`Annulé : ${r.label}${r.cost ? ` (${U.fmt(r.cost)} Dn remboursés)` : ''}`, 'info');
  else UI.pushMsg('Rien à annuler.', 'info');
  UI.updateUndo(); UI.refreshPreview();
};
UI.updateUndo = function () { const b = $('#btn-undo'); if (b) b.disabled = !S.history.length; };

UI.hints = {};
UI.hint = function (k, text) { if (UI.hints[k]) return; UI.hints[k] = true; UI.pushMsg(text, 'info'); };

// ---------- Sélection / fiche ----------
UI.select = function (id) {
  UI.selected = id;
  const b = id && S.b.get(id);
  R.setSelection(b || null);
  $('#info').hidden = !b;
  if (b) UI.renderInfo();
};
const bar = (v, cls) => `<span class="bar ${cls}"><i style="width:${U.clamp(v, 0, 100)}%"></i></span>`;
const row = (k, v, cls = '') => `<div class="row ${cls}"><span>${k}</span><span>${v}</span></div>`;
UI.renderInfo = function () {
  const b = S.b.get(UI.selected);
  if (!b) { UI.select(null); return; }
  const d = DEFS[b.type];
  let h = `<header><span class="ic">${d.icon || '🪨'}</span><div><h2>${S.nameOf(b)}</h2>`;
  h += `<small>${b.type === 'house' ? 'Habitation · niveau ' + b.level + '/6' : d.name}</small></div><button class="x" data-close-info aria-label="Fermer">×</button></header>`;
  let body = '', note = '';
  if (b.type === 'ruins') {
    note = b.burnt ? 'Les restes calcinés d’un bâtiment. Dégagez-les pour reconstruire.' : 'Un bâtiment effondré, faute d’entretien. Dégagez-le pour reconstruire.';
  } else {
    if (b.burning > 0) note = '<b class="bad">En flammes !</b> Un préfet doit passer à proximité.';
    if (b.type === 'house') {
      const i = W.idx(b.x, b.z), water = S.waterMap[i];
      body += row('Habitants', `${b.pop} / ${HOUSE[Math.max(1, b.level)].cap}`);
      body += row('Eau', ['Aucune', 'Puits', 'Fontaine'][water], water ? 'ok' : 'no');
      body += row('Nourriture', b.food > 0 ? `${b.food} rations` : 'Aucune', b.food > 0 ? 'ok' : 'no');
      body += row('Religion', b.religion > 0 ? 'Oui' : 'Non', b.religion > 0 ? 'ok' : 'no');
      body += row('Divertissement', b.ent > 0 ? 'Oui' : 'Non', b.ent > 0 ? 'ok' : 'no');
      body += row('Cadre agréable', S.beautyMap[i] ? 'Oui' : 'Non', S.beautyMap[i] ? 'ok' : 'no');
      body += row('Impôts', b.taxed > 0 ? `Enregistrée · ${(b.pop * HOUSE[b.level].tax).toFixed(1)} Dn/mois` : 'Non enregistrée', b.taxed > 0 ? 'ok' : 'no');
      if (!note) {
        if (!b.access) note = '<b class="bad">Pas d’accès routier :</b> aucun immigrant ne peut venir.';
        else if (b.level === 0) note = 'En attente d’immigrants.';
        else if (b.down > 0) note = `<b class="bad">Va se dégrader :</b> il manque ${HOUSE_NEEDS[b.level - 1]}.`;
        else if (b.level >= 6) note = 'Niveau maximal atteint.';
        else note = `Pour évoluer, il faut ${HOUSE_NEEDS[b.level]}.`;
      }
    } else {
      if (d.jobs) body += row('Employés', `${Math.round(b.eff * d.jobs)} / ${d.jobs}`, b.eff >= 0.99 ? 'ok' : 'no');
      if (b.type === 'farm') body += row('Récolte', `${Math.floor(b.progress)} %`);
      if (b.type === 'granary') body += row('Blé stocké', `${Math.floor(b.stock)} / ${d.cap}`);
      if (b.type === 'market') body += row('Nourriture en stock', `${Math.floor(b.stock)}`);
      if (b.type === 'fountain') body += row('Alimentation', b.hasSource ? 'Réservoir à portée' : 'Aucun réservoir', b.hasSource ? 'ok' : 'no');
      if (d.walker) { const w = S.walkers.find(x => x.id === b.walker && !x.dead); body += row(WALKERS[d.walker].name, w ? 'En tournée' : 'Au poste'); }
      if (!note) {
        if (!b.access && !['well', 'garden', 'reservoir'].includes(b.type)) note = '<b class="bad">Pas d’accès routier :</b> le bâtiment ne fonctionne pas.';
        else if (d.jobs && S.ratio < 1) note = 'Manque de main-d’œuvre : attirez plus d’habitants.';
        else if (b.type === 'farm' && b.noGranary) note = '<b class="bad">Aucun grenier relié</b> pour livrer la récolte.';
        else if (b.type === 'market' && b.stock <= 0) note = 'Aucun grenier relié avec du blé.';
        else if (b.type === 'fountain' && !b.hasSource) note = '<b class="bad">Construisez un réservoir</b> à 12 cases maximum.';
        else note = d.desc;
      }
    }
    body += `<div class="row"><span>Risque d’incendie</span>${bar(b.fire, 'fire')}</div>`;
    body += `<div class="row"><span>Usure</span>${bar(b.damage, 'dmg')}</div>`;
  }
  h += `<div class="rows">${body}</div><p class="note">${note}</p><button class="demolish" data-demolish>Démolir</button>`;
  const el = $('#info');
  if (el._h === h) return;
  el._h = h; el.innerHTML = h;
  el.querySelector('[data-close-info]').onclick = () => UI.select(null);
  el.querySelector('[data-demolish]').onclick = () => { S.beginAction('Démolition'); S.clearTile(b.x, b.z); S.money -= 2; S.endAction(); UI.updateUndo(); };
};

// ---------- Messages ----------
UI.pushMsg = function (text, kind = 'info', pos = null) {
  const box = $('#messages');
  const el = document.createElement('div');
  el.className = 'msg ' + kind;
  el.textContent = text;
  if (pos) { el.classList.add('link'); el.title = 'Aller voir'; el.onclick = () => R.focus(pos.x, pos.z); }
  box.prepend(el);
  while (box.children.length > 5) box.lastChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 600); }, 12000);
};

// ---------- Statistiques ----------
UI.updateStats = function () {
  $('#st-money').textContent = U.fmt(S.money);
  $('#st-money').parentElement.classList.toggle('neg', S.money < 0);
  $('#st-money').parentElement.title = `Mois dernier : impôts +${U.fmt(S.lastTax)} Dn, salaires −${U.fmt(S.lastWage)} Dn`;
  $('#st-pop').textContent = U.fmt(S.pop);
  const unemp = S.workforce ? Math.round((S.workforce - S.employed) / S.workforce * 100) : 0;
  $('#st-work').textContent = `${U.fmt(S.employed)} / ${U.fmt(S.jobs)}`;
  $('#st-work').parentElement.title = `Main-d’œuvre disponible : ${U.fmt(S.workforce)} · Chômage : ${unemp} %`;
  $('#st-wheat').textContent = U.fmt(S.wheat);
  $('#st-date').textContent = `${MONTHS[S.month]}, An ${S.year}`;
  $('#month-prog').style.width = `${S.monthT / MONTH_SEC * 100}%`;
};

UI.autosave = function () {
  if (!S.b.size) return;
  try { localStorage.setItem('urbsnova-auto', S.serialize()); } catch (e) { /* stockage indisponible */ }
};
UI.save = function () {
  try { localStorage.setItem('urbsnova-save', S.serialize()); UI.pushMsg('Partie sauvegardée.', 'good'); }
  catch (e) { UI.pushMsg('Sauvegarde impossible dans ce navigateur.', 'warn'); }
};
UI.load = function () {
  let data = null;
  try { data = localStorage.getItem('urbsnova-save'); } catch (e) { /* stockage indisponible */ }
  if (!data) { UI.pushMsg('Aucune sauvegarde trouvée.', 'warn'); return; }
  try { UI.select(null); UI.setView(false); S.load(data); UI.updateUndo(); UI.pushMsg('Partie chargée.', 'good'); }
  catch (e) { console.error(e); UI.pushMsg('La sauvegarde est illisible.', 'warn'); }
};

// Appelée à chaque image
UI.frame = function (dt) {
  if (R.fp.on) {
    const k = UI.keys;
    let f = -UI.joy.y, sd = UI.joy.x;
    if (k.has('arrowup') || k.has('z') || k.has('w')) f += 1;
    if (k.has('arrowdown') || k.has('s')) f -= 1;
    if (k.has('arrowleft') || k.has('q')) sd -= 1;
    if (k.has('arrowright') || k.has('d')) sd += 1;
    R.fpMove(f, sd, dt);
    // Au doigt, l'aperçu d'un tracé suit le centre de l'écran
    if (UI.drag && document.body.classList.contains('touch')) {
      UI.cpT = (UI.cpT || 0) + dt;
      if (UI.cpT > 0.08) {
        UI.cpT = 0;
        const p = UI.centerPick();
        if (p && W.inB(p.x, p.z) && (p.x !== UI.drag.ex || p.z !== UI.drag.ez)) {
          const r = $('#game').getBoundingClientRect();
          UI.drag.ex = p.x; UI.drag.ez = p.z; UI.mouse = { x: r.left + r.width / 2, y: r.top + r.height / 2 + 60 };
          UI.refreshPreview();
        }
      }
    }
    return;
  }
  const k = UI.keys, sp = 600 * dt;
  let dx = 0, dy = 0;
  if (k.has('arrowleft') || k.has('q')) dx += sp;
  if (k.has('arrowright') || k.has('d')) dx -= sp;
  if (k.has('arrowup') || k.has('z')) dy += sp;
  if (k.has('arrowdown') || k.has('s')) dy -= sp;
  if (dx || dy) R.pan(dx, dy);
};
