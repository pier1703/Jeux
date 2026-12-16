// Vérifie que les parcours prévus sont réellement faisables avec la physique du chat.
import { describe, expect, it } from 'vitest';
import { CatBody } from '../src/physics';
import { WorldBuilder } from '../src/world/builder';
import { buildLevel } from '../src/world/level';

const builder = new WorldBuilder();
const defs = buildLevel(builder);
const boxes = builder.boxes.filter((b) => !b.tag?.startsWith('fog'));

type P = [number, number, number];

/** Essaie plusieurs instants de saut ; vrai si le chat finit sur la plateforme visée. */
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

function route(points: P[]): void {
  for (let i = 0; i < points.length - 1; i++) {
    expect(hop(points[i], points[i + 1]), `étape ${i}: ${points[i]} → ${points[i + 1]}`).toBe(true);
  }
}

describe('parcours du Vieux Port', () => {
  it('chemin vers la Lanterne des Mots (toit ouest)', () => {
    route([[-3, 0, 4], [-4.2, 0.8, 3], [-4.5, 1.6, 1.8], [-4.4, 2.5, -0.3], [-4.5, 3.4, -3.5], [-6.5, 4.4, -3.2], [-8, 4.4, 0]]);
  });
  it('toit est (casquette)', () => {
    route([[3, 0, -1.5], [4.5, 0.9, -1.5], [4.5, 1.8, -2.8], [6.5, 3.0, -2.8], [10.4, 3.0, -3.6]]);
  });
  it('ruelle étroite vers la cour secrète', () => {
    route([[4, 0, 2.4], [8, 0, 2.4], [11, 0, 2.4], [13.5, 0, 0]]);
  });
  it('fontaine', () => {
    route([[0, 0, 2.2], [0, 0.5, 0.95], [0, 1.41, 0]]);
  });
  it('chemin vers la Lanterne des Nombres', () => {
    route([[-5, 0, -9.5], [-6.4, 0.9, -9.5], [-6.5, 1.9, -10.9], [-6.45, 2.6, -12.6], [-8, 3.2, -12.6], [-10.5, 3.2, -12.5]]);
  });
  it('auvent du marché', () => {
    route([[6.65, 0, -10.4], [6.65, 0.8, -11.4], [6.65, 1.6, -12.15], [4.5, 2.2, -12.5]]);
  });
  it('spirale de la Tour de l\'Horloge jusqu\'au sommet', () => {
    const ledgeTops: P[] = [];
    // corniches = boîtes de 1,2 × 1,2 posées autour de la tour (dessus multiple de 0,9)
    for (const b of builder.boxes) {
      const w = b.max[0] - b.min[0], d = b.max[2] - b.min[2];
      if (Math.abs(w - 1.2) < 1e-6 && Math.abs(d - 1.2) < 1e-6 && b.min[2] > -26 && b.max[2] < -18 && Math.abs(b.max[0]) < 4) {
        ledgeTops.push([(b.min[0] + b.max[0]) / 2, b.max[1], (b.min[2] + b.max[2]) / 2]);
      }
    }
    ledgeTops.sort((a, b) => a[1] - b[1]);
    expect(ledgeTops.length).toBe(12);
    const last = ledgeTops[11];
    route([[-2.6, 0, -17.9], ...ledgeTops, [last[0] + 1.6, 11.7, last[2]], [0, 11.7, -21]]);
  });
  it('Capitainerie : benne, climatiseurs, toit (Lanterne des Voyageurs)', () => {
    route([[5.2, 0, -19.2], [6.4, 1.1, -20.5], [6.6, 2.2, -22.5], [6.6, 3.3, -24.5], [8.2, 4.0, -24.5], [10, 4.0, -22.5]]);
  });
  it('la ville a quatre lanternes, une par matière plus une mélangée', () => {
    expect(defs.lanterns.slice(0, 4).map((l) => l.subject)).toEqual(['francais', 'maths', 'anglais', 'mixte']);
  });
  it('les lanternes sont posées sur une surface', () => {
    for (const l of defs.lanterns) {
      const support = builder.boxes.some((b) => Math.abs(b.max[1] - l.y) < 0.02 && l.x > b.min[0] && l.x < b.max[0] && l.z > b.min[2] && l.z < b.max[2]);
      expect(support, l.id).toBe(true);
    }
  });
  it('chaque croquette et chaque accessoire est posé sur une surface, hors des murs', () => {
    const solids = builder.boxes.filter((b) => b.solid !== false && !b.tag?.startsWith('fog'));
    const spots = [...defs.croquettes, ...defs.accessories];
    for (const c of spots) {
      const inside = solids.find((b) => c.x > b.min[0] + 0.05 && c.x < b.max[0] - 0.05 && c.z > b.min[2] + 0.05 && c.z < b.max[2] - 0.05 && c.y > b.min[1] + 0.02 && c.y < b.max[1] - 0.02);
      expect(inside, `${c.id} (${c.x}, ${c.y}, ${c.z}) dans ${JSON.stringify(inside)}`).toBeUndefined();
      const support = solids.some((b) => b.max[1] > c.y - 0.37 && b.max[1] < c.y + 0.02 && c.x > b.min[0] - 0.1 && c.x < b.max[0] + 0.1 && c.z > b.min[2] - 0.1 && c.z < b.max[2] + 0.1);
      expect(support, `${c.id} (${c.x}, ${c.y}, ${c.z}) flotte`).toBe(true);
    }
  });
});
