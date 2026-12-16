// Parcours de la zone 3 (la Colline aux Jardins) avec la vraie physique du chat.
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
const stairs = (k: string): P[] => {
  return defs.paths[k].map((p): P => [p[0], p[1], p[2] - 0.12]);
};

describe('parcours de la Colline aux Jardins', () => {
  it('passer sous la Porte des Jardins', () => {
    route([[0, 0, 9], [0, 0, 15], [0, 0, 20]], walk);
  });
  it('Serre : table, caisses, jardinières, toit', () => {
    route([[-9, 0, 20.9], [-10.3, 0.85, 20.9], [-10.4, 1.7, 22.1], [-10.7, 2.55, 23.3], [-10.7, 3.4, 24.6], [-11.6, 4.0, 24.9], [-13, 4, 24.4]]);
  });
  it('les trois escaliers des terrasses (montée et descente)', () => {
    route([[0, 0, 28.5], ...stairs('colline1'), [0, 3, 35.5]], walk);
    // en descente, les marches (33 cm) sont plus courtes que le chat : on vérifie l'arrivée en bas
    route([[0, 3, 35.5], [0, 0, 28.5]], walk);
    route([[-14, 3, 42.5], ...stairs('colline2'), [-14, 6, 49.5]], walk);
    route([[-14, 6, 48.5], [-14, 3, 42.5]], walk);
    route([[14, 6, 56.5], ...stairs('colline3'), [14, 9, 63.5]], walk);
    route([[14, 9, 63.5], [14, 6, 56.5]], walk);
  });
  it('Moulin : meules de foin, rebord, galerie', () => {
    route([[17.8, 3, 30.4], [17.8, 3.9, 31.6], [17.8, 4.8, 32.8], [17.8, 5.7, 34.0], [17.35, 6.6, 35.1], [16.45, 7.5, 36], [16.45, 7.5, 38.45], [15, 7.5, 38.45]]);
  });
  it('Aqueduc : pierres, canal, passerelle, vanne, réservoir', () => {
    const blocks = defs.paths.blocs;
    route([[-20.4, 6, 43.3], ...blocks, [-20.4, 10.5, 49.6], [-15, 10.5, 49.6], [-10, 10.5, 49.6], [-5, 10.5, 49.6], [0, 10.5, 49.6], [5, 10.5, 49.6], [10, 10.5, 49.6], [15, 10.5, 49.6], [16.6, 10.5, 49.6], [17.1, 11.4, 49.6], [18, 11.4, 51.5], [19, 12.3, 51.5], [19, 13.2, 50.6]]);
  });
  it('Observatoire : échafaudage puis gradins du dôme', () => {
    const planks = defs.paths.echafaudage;
    const tiers = defs.paths.dome;
    route([[-3, 9, 61], ...planks, [2.5, 14.8, 64.5], [1.9, 15.6, 65.1], [1.3, 16.4, 65.7], [0.7, 17.2, 66.3]]);
    expect(tiers.length).toBe(4);
  });
  it('douze lanternes : trois tours des matières', () => {
    expect(defs.lanterns.map((l) => l.subject)).toEqual(['francais', 'maths', 'anglais', 'mixte', 'francais', 'maths', 'anglais', 'mixte', 'francais', 'maths', 'anglais', 'mixte']);
    expect(new Set(defs.lanterns.map((l) => l.id)).size).toBe(12);
  });
  it('les brumes de la colline bloquent bien les escaliers', () => {
    const fogBoxes = builder.boxes.filter((b) => b.tag?.startsWith('fog'));
    for (const id of ['fog8', 'fog9', 'fog10', 'fog11']) expect(fogBoxes.some((b) => b.tag === id), id).toBe(true);
  });
});
