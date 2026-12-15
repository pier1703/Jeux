import './style.css';
import { Game } from './game';
import { params } from './params';

try {
  const game = new Game();
  if (params.debug) game.installDebug();
  (window as unknown as { lumibrume: Game }).lumibrume = game;
} catch (err) {
  const el = document.getElementById('loading');
  if (el) el.textContent = 'Impossible de lancer le jeu : la 3D (WebGL) n\'est pas disponible sur cet appareil.';
  console.error(err);
}
