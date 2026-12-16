// Parcours de la zone 2 (le Port et les Quais) avec la vraie physique du chat.
import { describe, expect, it } from 'vitest';
import { CatBody } from '../src/physics';
import { WorldBuilder } from '../src/world/builder';
import { buildLevel } from '../src/world/level';

const builder = new WorldBuilder();
const defs = buildLevel(builder);
const boxes = builder.boxes.filter((b) => !b.tag?.startsWith('fog'));
const Y = -10;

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

const up = (p: number[]): P => [p[0], p[1] + Y, p[2]];

function route(points: P[], step = hop): void {
  for (let i = 0; i < points.length - 1; i++) {
    expect(step(points[i], points[i + 1]), `étape ${i}: ${points[i]} → ${points[i + 1]}`).toBe(true);
  }
}

describe('parcours du Port et des Quais', () => {
  const stairs = defs.paths.escalier;
  it('descendre l\'escalier de la falaise depuis la brèche', () => {
    route([[-14.7, 0, -27.3], [-14.7, 0, -29.2], ...stairs.map((p): P => [p[0] + 0.12, p[1], p[2]]), up([6.6, 0, -30.6])], walk);
  });
  it('remonter l\'escalier en marchant', () => {
    route([up([6.6, 0, -30.6]), ...[...stairs].reverse().map((p): P => [p[0] + 0.12, p[1], p[2]]), [-14.7, 0, -29.2], [-14.7, 0, -27.3]], walk);
  });
  it('Halle aux Poissons : caisses, auvent, climatiseur, toit', () => {
    route([[-16.9, 0, -29.95], [-16.9, 0.9, -30.9], [-16.9, 1.8, -31.9], [-17.4, 2.7, -33.4], [-17.6, 3.6, -35.45], [-19, 4.4, -35.4], [-21, 4.4, -34.2]].map(up));
  });
  it('Docks : conteneurs, grue et flèche', () => {
    route([
      [17.5, 0, -35.1], [18.7, 0.9, -35.1], [19.6, 1.8, -35.1], [21, 2.6, -35.1], [22.85, 3.5, -34.65], [23.75, 4.4, -34.65],
      [23.75, 5.2, -33.0], [26.4, 5.2, -33.4], [27.55, 6.1, -33.4], [28.6, 7.0, -31.55], [30.45, 7.9, -32.4], [29.6, 8.7, -33.6],
      [29, 8.7, -33.8], [29, 8.7, -37], [29, 8.7, -41], [29, 8.7, -45], [29.4, 8.7, -46.4],
    ].map(up));
  });
  it('Marina : ponton, bateaux, mât de La Mouette', () => {
    route([
      [-3.9, 0, -42.7], [-1.25, -0.5, -42.7], [-0.1, 0.7, -44.4], [3.0, -0.3, -41.2], [2.9, -0.3, -45.6], [3.75, 0.5, -45.75],
      [4.0, 1.5, -44.2], [3.6, 2.5, -46.6],
    ].map(up));
  });
  it('Grand Phare : escalier en spirale jusqu\'au sommet', () => {
    const spiral = defs.paths.phare;
    expect(spiral.length).toBe(45);
    route([up([-36, 0, -63.5]), ...spiral, up([-33, 12.6, -66.9])], walk);
  });
  it('huit lanternes : deux tours des matières', () => {
    expect(defs.lanterns.map((l) => l.subject)).toEqual(['francais', 'maths', 'anglais', 'mixte', 'francais', 'maths', 'anglais', 'mixte']);
  });
  it('chaque lanterne ouvre la brume suivante', () => {
    const ids = defs.fogs.map((f) => f.id);
    for (const l of defs.lanterns) if (l.opens) expect(ids, l.id).toContain(l.opens);
    expect(defs.lanterns.at(-1)!.opens).toBeNull();
  });
});
