import { describe, expect, it } from 'vitest';
import { GENERATORS, numberMatches, pickQuestion, setRandom } from '../src/edu/questions';
import { CatBody, PHYS, type Box } from '../src/physics';
import { lastDays, migrate, migrateProfile, newProfile, recordAnswer, remainingToday, SUBJECTS, todayKey } from '../src/save';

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

describe('sauvegarde et profil parent', () => {
  it('complète une sauvegarde partielle', () => {
    const s = migrate({ catName: 'Moka', lanterns: ['l1'], pos: [1, 2, 'x'] });
    expect(s?.catName).toBe('Moka');
    expect(s?.lanterns).toEqual(['l1']);
    expect(s?.pos).toBeNull();
  });

  it('refuse une sauvegarde invalide', () => {
    expect(migrate(null)).toBeNull();
    expect(migrate({ foo: 1 })).toBeNull();
  });

  it('code parent 1703 par défaut, 1 h par jour, pause toutes les 30 min', () => {
    const p = newProfile();
    expect(p.code).toBe('1703');
    expect(p.dailyLimitMin).toBe(60);
    expect(p.breakMin).toBe(30);
  });

  it('reprend les résultats d\'une ancienne sauvegarde', () => {
    const p = migrateProfile(null, { catName: 'Moka', stats: { maths: { Division: { ok: 2, ko: 1 } } }, playtime: { '2026-12-14': 300 } });
    expect(p.stats.maths.Division).toEqual({ ok: 2, ko: 1 });
    expect(p.playtime['2026-12-14']).toBe(300);
    expect(p.code).toBe('1703');
  });

  it('refuse un code invalide', () => {
    expect(migrateProfile({ code: 'abcd' }).code).toBe('1703');
    expect(migrateProfile({ code: '0042' }).code).toBe('0042');
  });

  it('enregistre les erreurs et limite leur nombre', () => {
    const p = newProfile();
    for (let i = 0; i < 40; i++) recordAnswer(p, 'maths', 'Division', false, 'q', '1', '2');
    recordAnswer(p, 'maths', 'Division', true, 'q', '2', '2');
    expect(p.stats.maths.Division).toEqual({ ok: 1, ko: 40 });
    expect(p.errors.length).toBe(30);
  });

  it('calcule le temps restant avec le bonus parent', () => {
    const p = newProfile();
    const d = new Date(2026, 11, 15, 10);
    p.playtime[todayKey(d)] = 59 * 60;
    expect(remainingToday(p, d)).toBe(60);
    p.playtime[todayKey(d)] = 61 * 60;
    expect(remainingToday(p, d)).toBeLessThan(0);
    p.bonus[todayKey(d)] = 30;
    expect(remainingToday(p, d)).toBe(29 * 60);
    p.dailyLimitMin = 0;
    expect(remainingToday(p, d)).toBe(Infinity);
  });

  it('résume les 7 derniers jours', () => {
    const p = newProfile();
    const d = new Date(2026, 11, 15, 10);
    p.playtime['2026-12-15'] = 1200;
    p.playtime['2026-12-09'] = 600;
    p.playtime['2026-12-08'] = 9999;
    const days = lastDays(p, 7, d);
    expect(days.length).toBe(7);
    expect(days[6]).toMatchObject({ key: '2026-12-15', minutes: 20 });
    expect(days[0]).toMatchObject({ key: '2026-12-09', minutes: 10 });
  });
});
