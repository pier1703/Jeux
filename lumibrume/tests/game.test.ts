import { describe, expect, it } from 'vitest';
import { GENERATORS, numberMatches, pickQuestion, setRandom } from '../src/edu/questions';
import { CatBody, PHYS, type Box } from '../src/physics';
import { migrate, newSave, recordAnswer, SUBJECTS } from '../src/save';

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box => ({ min: [x0, y0, z0], max: [x1, y1, z1], solid: true, cam: true });
const ground = box(-50, -1, -50, 50, 0, 50);

describe('questions', () => {
  it('chaque question a une réponse valide et des choix distincts', () => {
    let seed = 1;
    setRandom(() => ((seed = (seed * 16807) % 2147483647) / 2147483647));
    for (const subject of SUBJECTS) {
      for (const [notion, gens] of Object.entries(GENERATORS[subject])) {
        for (const gen of gens) {
          for (let i = 0; i < 30; i++) {
            const q = gen();
            expect(q.notion).toBe(notion);
            expect(q.prompt.length).toBeGreaterThan(5);
            expect(q.explain.length).toBeGreaterThan(3);
            if (q.kind === 'choice') {
              expect(q.choices).toContain(q.answer);
              expect(new Set(q.choices).size).toBe(q.choices!.length);
            } else {
              expect(Number.isFinite(parseFloat(q.answer))).toBe(true);
              expect(parseFloat(q.answer)).toBeGreaterThanOrEqual(0);
            }
          }
        }
      }
    }
    setRandom(Math.random);
  });

  it('accepte la virgule et le point', () => {
    expect(numberMatches('4,25', '4.25')).toBe(true);
    expect(numberMatches('4.25', '4.25')).toBe(true);
    expect(numberMatches('1 000', '1000')).toBe(true);
    expect(numberMatches('4,2', '4.25')).toBe(false);
    expect(numberMatches('', '3')).toBe(false);
  });

  it('privilégie les notions ratées', () => {
    const stats = { 'Homophones': { ok: 0, ko: 20 }, 'Conjugaison': { ok: 20, ko: 0 }, 'Accords': { ok: 20, ko: 0 }, 'Grammaire': { ok: 20, ko: 0 }, 'Vocabulaire': { ok: 20, ko: 0 } };
    let homophones = 0;
    for (let i = 0; i < 400; i++) if (pickQuestion('francais', stats, []).notion === 'Homophones') homophones++;
    expect(homophones / 400).toBeGreaterThan(0.35);
  });
});

describe('physique du chat', () => {
  function simulate(boxes: Box[], start: [number, number, number], steps: (t: number, b: CatBody) => [number, number], seconds: number): CatBody {
    const b = new CatBody(boxes);
    b.pos = { x: start[0], y: start[1], z: start[2] };
    const dt = 1 / 60;
    for (let t = 0; t < seconds; t += dt) {
      const [wx, wz] = steps(t, b);
      b.update(dt, wx, wz);
    }
    return b;
  }

  it('tient debout sur le sol', () => {
    const b = simulate([ground], [0, 0.5, 0], () => [0, 0], 1);
    expect(b.onGround).toBe(true);
    expect(b.pos.y).toBeCloseTo(0, 3);
  });

  it('le mur l\'arrête', () => {
    const b = simulate([ground, box(2, 0, -5, 3, 4, 5)], [0, 0, 0], () => [1, 0], 2);
    expect(b.pos.x).toBeCloseTo(2 - PHYS.radius, 2);
  });

  it('monte une petite marche sans sauter', () => {
    const b = simulate([ground, box(1, 0, -5, 5, 0.25, 5)], [0, 0, 0], () => [1, 0], 1);
    expect(b.pos.y).toBeCloseTo(0.25, 2);
  });

  it('saute sur une caisse de 0,9 m et s\'agrippe à un rebord de 1,9 m', () => {
    for (const h of [0.9, 1.3, 1.9]) {
      let jumped = false;
      const b = simulate([ground, box(1, 0, -2, 20, h, 2)], [0, 0, 0], (t, body) => {
        if (t > 0.1 && !jumped) {
          body.requestJump();
          jumped = true;
        }
        return [1, 0];
      }, 2);
      expect(b.pos.y, `hauteur ${h}`).toBeCloseTo(h, 2);
    }
  });

  it('ne peut pas monter sur un mur de 2,6 m', () => {
    let jumped = false;
    const b = simulate([ground, box(1, 0, -2, 3, 2.6, 2)], [0, 0, 0], (t, body) => {
      if (t > 0.1 && !jumped) {
        body.requestJump();
        jumped = true;
      }
      return [1, 0];
    }, 2);
    expect(b.pos.y).toBeCloseTo(0, 2);
  });

  it('franchit un vide d\'un mètre entre deux toits', () => {
    let jumped = false;
    const b = simulate([ground, box(-3, 0, -2, 0, 3, 2), box(1, 0, -2, 20, 3, 2)], [-1, 3, 0], (_t, body) => {
      if (body.pos.x > -0.35 && !jumped) {
        body.requestJump();
        jumped = true;
      }
      return [1, 0];
    }, 1.2);
    expect(b.pos.y).toBeCloseTo(3, 2);
    expect(b.pos.x).toBeGreaterThan(1);
  });
});

describe('sauvegarde', () => {
  it('complète une sauvegarde partielle', () => {
    const s = migrate({ catName: 'Moka', lanterns: ['l1'], pos: [1, 2, 'x'] });
    expect(s?.catName).toBe('Moka');
    expect(s?.lanterns).toEqual(['l1']);
    expect(s?.pos).toBeNull();
    expect(s?.stats.maths).toEqual({});
  });

  it('refuse une sauvegarde invalide', () => {
    expect(migrate(null)).toBeNull();
    expect(migrate({ foo: 1 })).toBeNull();
  });

  it('enregistre les erreurs et limite leur nombre', () => {
    const s = newSave('Pixel', 'gris');
    for (let i = 0; i < 40; i++) recordAnswer(s, 'maths', 'Division', false, 'q', '1', '2');
    recordAnswer(s, 'maths', 'Division', true, 'q', '2', '2');
    expect(s.stats.maths.Division).toEqual({ ok: 1, ko: 40 });
    expect(s.errors.length).toBe(30);
  });
});
