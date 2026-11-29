'use strict';
// Démarrage et boucle principale.
(function () {
  S.reset();
  W.generate((Math.random() * 1e9) | 0);
  R.init();
  UI.init();
  S.recomputeRoads();
  R.focus(W.entry.x + 10, W.entry.z);
  UI.setSpeed(1);
  if (window.matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
  // Reprise automatique de la dernière partie
  let resumed = false;
  try { const auto = localStorage.getItem('urbsnova-auto'); if (auto) { S.load(auto); resumed = true; } } catch (e) { console.error(e); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) UI.autosave(); });
  window.addEventListener('pagehide', UI.autosave);
  setInterval(UI.autosave, 30000);
  let seen = resumed;
  try { seen = seen || localStorage.getItem('urbsnova-help') === '1'; localStorage.setItem('urbsnova-help', '1'); } catch (e) { /* stockage indisponible */ }
  if (!seen) UI.modal('help');
  if (resumed) { UI.updateUndo(); UI.pushMsg('Partie reprise là où vous l’aviez laissée.', 'good'); R.focus(W.entry.x + 10, W.entry.z); }
  else UI.pushMsg('Tracez une route depuis l’arche d’entrée, à l’ouest, puis posez des logements.', 'info', { x: W.entry.x, z: W.entry.z });

  let last = performance.now(), acc1 = 0, acc2 = 0;
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    UI.frame(dt);
    if (S.speed > 0) S.update(dt * S.speed);
    R.frame(dt);
    acc1 += dt; acc2 += dt;
    if (acc1 > 0.25) { acc1 = 0; UI.updateStats(); if (UI.selected) UI.renderInfo(); }
    if (acc2 > 0.6) { acc2 = 0; R.drawMinimap(UI.mmCtx); R.updateOverlay(); }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  window.GAME = { S, W, R, UI };
})();
