// Parcours de la zone 4 (le Quartier des Canaux) avec la vraie physique du chat.
import { describe, expect, it } from 'vitest';
import { CatBody } from '../src/physics';
import { WorldBuilder } from '../src/world/builder';
import { buildLevel } from '../src/world/level';

const builder = new WorldBuilder();
const defs = buildLevel(builder);
const boxes = builder.boxes.filter((b) => !b.tag?.startsWith('fog'));

type P = [number, number, number];

function hop(from: P, to: P): boolean {
  for (let tj = 0; tj <= 0.6; tj += 0.03) {
    const b = new CatBody(boxes);
    b.pos = { x: from[0], y: from[1] + 0.01, z: from[2] };
    const dt = 1 / 60;
    let jumped = false;
    for (let t = 0; t < 2.2; t += dt) {
      const dx = to[0] - b.pos.x, dz = to[2] - b.pos.z;
      const d = Math.hypot(dx, dz);
      if (t >= tj && !jumped && t > 0.05) {
        b.requestJump();
        jumped = true;
      }
      const s = d > 0.15 ? 1 : 0;
      b.update(dt, s ? (dx / d) * Math.min(1, d) : 0, s ? (dz / d) * Math.min(1, d) : 0);
    }
    if (Math.abs(b.pos.y - to[1]) < 0.06 && Math.hypot(b.pos.x - to[0], b.pos.z - to[2]) < 0.6) return true;
  }
  return false;
}

/** Simple marche (sans sauter) : pour les escaliers. */
function walk(from: P, to: P): boolean {
  const b = new CatBody(boxes);
  b.pos = { x: from[0], y: from[1] + 0.01, z: from[2] };
  const dt = 1 / 60;
  for (let t = 0; t < 3; t += dt) {
    const dx = to[0] - b.pos.x, dz = to[2] - b.pos.z;
    const d = Math.hypot(dx, dz);
    const s = d > 0.03 ? 1 : 0;
    b.update(dt, s ? (dx / d) * Math.min(1, d) : 0, s ? (dz / d) * Math.min(1, d) : 0);
  }
  return Math.abs(b.pos.y - to[1]) < 0.06 && Math.hypot(b.pos.x - to[0], b.pos.z - to[2]) < 0.4;
}

const route = (points: P[], step = hop): void => {
  for (let i = 0; i < points.length - 1; i++) {
    expect(step(points[i], points[i + 1]), `étape ${i}: ${points[i]} → ${points[i + 1]}`).toBe(true);
  }
};

describe('parcours du Quartier des Canaux', () => {
  it('passer la Porte du Canal et traverser le pont', () => {
    route([[-14, 0, -6.9], [-19, 0, -6.9], [-25, 0, -6.9], [-30, 0, -6.9], [-34, 0, -6.9], [-38, 0, -6.9], [-42, 0, -6.9]], walk);
  });
  it('Marché couvert : caisses, auvent, balcon, climatiseur, toit', () => {
    route([[-24.9, 0, 0.0], [-24.9, 0.9, 1.5], [-26.3, 1.8, 1.5], [-28.0, 2.7, 1.45], [-29.6, 3.6, 1.5], [-31.2, 4.5, 1.55], [-31.2, 5.0, 3.0], [-29.8, 5.0, 4.4]]);
  });
  it('Écluse : caisses, planche, balcon, toit de l\'éclusier', () => {
    route([[-42.7, 0, -11.5], [-42.7, 0.9, -13.5], [-44.1, 1.8, -13.5], [-45.5, 2.7, -13.45], [-47.0, 3.6, -13.45], [-47.0, 4.5, -15], [-45.7, 4.5, -16.5]]);
  });
  it('de toit en toit jusqu\'à la Bibliothèque', () => {
    route([[-53.5, 0, -3.4], [-52.5, 0.9, -1.7], [-53.7, 1.8, -1.7], [-53.7, 2.6, 0.2], [-53.7, 2.6, 1.6], [-53.7, 4.2, 3.3], [-53.7, 4.2, 5.0], [-53.7, 5.8, 6.9], [-53.7, 5.8, 8.6], [-53.7, 7.4, 10.5], [-55.4, 7.4, 12.6]]);
  });
  it('cour et escalier de la Tour d\'amarrage', () => {
    route([[-45.5, 0, 4.5], [-45.5, 0, 7.5], [-49, 0, 8], [-49, 0, 15.2], [-48.4, 0, 15.2]], walk);
    const spiral = defs.paths.tour;
    expect(spiral.length).toBe(32);
    route([[-48.4, 0, 15.2], ...spiral, [-45.5, 9, 12.6]], walk);
  });
  it('seize lanternes : quatre tours des matières', () => {
    expect(defs.lanterns.length).toBe(16);
    expect(defs.lanterns.slice(12).map((l) => l.subject)).toEqual(['francais', 'maths', 'anglais', 'mixte']);
    const ids = defs.fogs.map((f) => f.id);
    for (const l of defs.lanterns) if (l.opens) expect(ids, l.id).toContain(l.opens);
  });
  it('la brume ferme bien chaque étape', () => {
    const fogBoxes = builder.boxes.filter((b) => b.tag?.startsWith('fog'));
    for (const id of ['fog12', 'fog13', 'fog14', 'fog15']) expect(fogBoxes.some((b) => b.tag === id), id).toBe(true);
    // avec la brume, impossible de passer la porte ou le pont
    const all = builder.boxes;
    const blocked = (from: P, to: P) => {
      const b = new CatBody(all);
      b.pos = { x: from[0], y: from[1] + 0.01, z: from[2] };
      for (let t = 0; t < 4; t += 1 / 60) {
        const dx = to[0] - b.pos.x, dz = to[2] - b.pos.z, d = Math.hypot(dx, dz);
        b.update(1 / 60, d > 0.05 ? dx / d : 0, d > 0.05 ? dz / d : 0);
      }
      return Math.hypot(b.pos.x - to[0], b.pos.z - to[2]) > 1;
    };
    expect(blocked([-14, 0, -6.9], [-25, 0, -6.9])).toBe(true);
    expect(blocked([-30, 0, -6.9], [-42, 0, -6.9])).toBe(true);
  });
});
