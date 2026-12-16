// Zone 1 : la vieille ville de Lumibrume (Place de la Fontaine → Cour des Horlogers → Tour de l'Horloge).
// Zone 2 : le Port et les Quais, 10 m plus bas (Halle aux Poissons → Docks → Marina → Grand Phare).
import * as THREE from 'three';
import type { LanternSubject } from '../save';
import { PAT, WorldBuilder, makePrism, mulberry32, type Pat } from './builder';

export const PALETTE = {
  cobble: '#a08f7d',
  cobbleDark: '#8a7a6b',
  ochre: '#e3ae66',
  cream: '#efdcb9',
  rose: '#e09482',
  blue: '#8fb0c4',
  sage: '#a9b98f',
  stoneTower: '#b7a99a',
  trim: '#f6ead2',
  roof: '#c4533a',
  roofDark: '#9b3f2d',
  roofFloor: '#b9785a',
  brick: '#a14f3c',
  wood: '#8a5a3b',
  woodLight: '#b98455',
  teal: '#2a9d8f',
  glass: '#3d4a6e',
  glassLit: '#ffd27a',
  iron: '#3b3548',
  water: '#58a9bd',
  leaf: '#5f9e5a',
  leafDark: '#477d48',
  red: '#d9534f',
  white: '#f7eedf',
  cliff: '#8b776a',
  sea: '#2d6d8c',
  far: '#6b6a8f',
  pipe: '#5d6470',
  ac: '#b9bcbf',
  acDark: '#6c7178',
  dumpster: '#3e5c4a',
  bulb: '#ffe2a0',
};
const C = PALETTE;

export interface LanternDef {
  id: string;
  subject: LanternSubject;
  title: string;
  x: number;
  y: number;
  z: number;
  /** Mur de brume dissipé une fois la lanterne rallumée. */
  opens: string | null;
}
export interface Spot { id: string; x: number; y: number; z: number }
export interface Hint { id: string; x: number; y: number; z: number; r: number; text: string; needLit?: string; needUnlit?: string }
export interface FogDef { id: string; x0: number; x1: number; z0: number; z1: number; /** Niveau du sol sous la brume (0 en ville, -10 au port). */ y?: number }
/** Enseigne lumineuse (s'allume quand la lanterne de sa zone est rallumée ; zone -1 = plaque toujours visible). */
export interface SignDef { text: string; x: number; y: number; z: number; rotY: number; w: number; h: number; color: string; zone: number }
export interface Puddle { x: number; z: number; rx: number; rz: number; y?: number }
export interface LevelDefs {
  spawn: { x: number; y: number; z: number; yaw: number };
  lanterns: LanternDef[];
  croquettes: Spot[];
  accessories: Spot[];
  hints: Hint[];
  lamps: { zone: number; x: number; y: number; z: number }[];
  fogs: FogDef[];
  signs: SignDef[];
  puddles: Puddle[];
  /** Points de passage remarquables (utilisés par les tests de parcours). */
  paths: Record<string, [number, number, number][]>;
}

type Face = 'N' | 'S' | 'E' | 'W';
interface HouseOpts {
  wall: string;
  roof?: 'flat' | 'pitched';
  roofH?: number;
  faces?: Face[];
  doors?: Face[];
  shutters?: string;
  lit?: number;
  windows?: boolean;
  balconies?: boolean;
}

function shade(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + k)));
  return '#' + c.getHexString();
}

export function buildLevel(b: WorldBuilder): LevelDefs {
  const rng = mulberry32(1703);
  const patByColor: Record<string, Pat> = {
    [C.cobble]: PAT.paves, [C.cobbleDark]: PAT.paves, [C.roofFloor]: PAT.paves,
    [C.roof]: PAT.tuiles, [C.roofDark]: PAT.tuiles,
    [C.wood]: PAT.bois, [C.woodLight]: PAT.bois, '#6b4a33': PAT.bois,
    [C.brick]: PAT.briques, '#c46b5e': PAT.bois,
    [C.iron]: PAT.metal, [C.pipe]: PAT.metal, [C.ac]: PAT.metal, [C.acDark]: PAT.metal, [C.dumpster]: PAT.metal,
    [C.glassLit]: PAT.lumiere, [C.bulb]: PAT.lumiere,
    [C.glass]: PAT.lisse, [C.water]: PAT.lisse, [C.sea]: PAT.lisse,
  };
  b.patFor = (c) => patByColor[c];
  const cyl8 = new THREE.CylinderGeometry(1, 1, 1, 8);
  const cyl6 = new THREE.CylinderGeometry(1, 1, 1, 6);
  const cone4 = new THREE.ConeGeometry(1, 1, 4);
  const ico = new THREE.IcosahedronGeometry(1, 0);

  /** Élément plaqué sur une façade : u = position le long de la façade, y = bas. */
  function onFace(face: Face, x0: number, z0: number, x1: number, z1: number, u: number, y: number, w: number, h: number, d: number, color: string) {
    switch (face) {
      case 'S': b.deco(u - w / 2, y, z1, u + w / 2, y + h, z1 + d, color); break;
      case 'N': b.deco(u - w / 2, y, z0 - d, u + w / 2, y + h, z0, color); break;
      case 'E': b.deco(x1, y, u - w / 2, x1 + d, y + h, u + w / 2, color); break;
      case 'W': b.deco(x0 - d, y, u - w / 2, x0, y + h, u + w / 2, color); break;
    }
  }

  function house(x0: number, z0: number, x1: number, z1: number, h: number, o: HouseOpts) {
    const roof = o.roof ?? 'flat';
    b.collider(x0, 0, z0, x1, h, z1);
    b.deco(x0, 0, z0, x1, h - 0.2, z1, o.wall);
    b.deco(x0 - 0.03, 0, z0 - 0.03, x1 + 0.03, 0.4, z1 + 0.03, shade(o.wall, -0.12));
    b.deco(x0 - 0.1, h - 0.2, z0 - 0.1, x1 + 0.1, h, z1 + 0.1, C.trim);
    if (roof === 'flat') {
      b.deco(x0 + 0.12, h - 0.2, z0 + 0.12, x1 - 0.12, h + 0.01, z1 - 0.12, C.roofFloor);
    } else {
      const along = x1 - x0 > z1 - z0 ? 'x' : 'z';
      const w = (along === 'x' ? z1 - z0 : x1 - x0) + 0.6;
      const len = (along === 'x' ? x1 - x0 : z1 - z0) + 0.4;
      b.shape(makePrism(w, o.roofH ?? 1.6, len), (x0 + x1) / 2, h, (z0 + z1) / 2, rng() < 0.5 ? C.roof : C.roofDark, [0, along === 'x' ? Math.PI / 2 : 0, 0]);
    }
    if (o.windows === false) return;
    const faces = o.faces ?? ['N', 'S', 'E', 'W'];
    // descentes d'eau aux angles visibles
    for (const f of faces) {
      const pts: [number, number][] = f === 'N' ? [[x0 + 0.12, z0 - 0.1], [x1 - 0.12, z0 - 0.1]] : f === 'S' ? [[x0 + 0.12, z1 + 0.1], [x1 - 0.12, z1 + 0.1]] : f === 'E' ? [[x1 + 0.1, z0 + 0.12], [x1 + 0.1, z1 - 0.12]] : [[x0 - 0.1, z0 + 0.12], [x0 - 0.1, z1 - 0.12]];
      const [px, pz] = pts[rng() < 0.5 ? 0 : 1];
      if (rng() < 0.75) pipe(px, pz, h);
    }
    for (const f of faces) {
      const horiz = f === 'N' || f === 'S';
      const a = horiz ? x0 : z0;
      const L = horiz ? x1 - x0 : z1 - z0;
      const n = Math.max(1, Math.floor((L - 0.8) / 1.7));
      const step = L / n;
      const doorIdx = o.doors?.includes(f) ? Math.floor(n / 2) : -1;
      for (let i = 0; i < n; i++) {
        const u = a + step * (i + 0.5);
        if (i === doorIdx) {
          onFace(f, x0, z0, x1, z1, u, 0, 1.0, 1.9, 0.06, C.wood);
          onFace(f, x0, z0, x1, z1, u, 1.9, 1.2, 0.12, 0.1, C.trim);
        }
        for (let y = 1.35; y + 0.9 < h - 0.35; y += 1.5) {
          if (i === doorIdx && y < 2) continue;
          if (o.balconies && y > 2.5 && rng() < 0.22) balcony(f, x0, z0, x1, z1, u, y - 0.15);
          const lit = rng() < (o.lit ?? 0.25);
          onFace(f, x0, z0, x1, z1, u, y - 0.06, 0.78, 1.02, 0.04, C.trim);
          onFace(f, x0, z0, x1, z1, u, y, 0.6, 0.85, 0.07, lit ? C.glassLit : C.glass);
          if (o.shutters && rng() < 0.7) {
            onFace(f, x0, z0, x1, z1, u - 0.48, y - 0.02, 0.28, 0.9, 0.06, o.shutters);
            onFace(f, x0, z0, x1, z1, u + 0.48, y - 0.02, 0.28, 0.9, 0.06, o.shutters);
          }
        }
      }
    }
  }

  function pipe(x: number, z: number, h: number) {
    b.shape(cyl6, x, h / 2, z, C.pipe, [0, 0, 0], [0.07, h, 0.07]);
    for (let y = 1; y < h; y += 1.6) b.shape(cyl6, x, y, z, C.iron, [0, 0, 0], [0.095, 0.06, 0.095]);
    b.shape(cyl6, x, 0.12, z, C.pipe, [0, 0, 0], [0.11, 0.24, 0.11]);
  }

  /** Petit balcon décoratif avec plantes, plaqué sur une façade. */
  function balcony(f: Face, x0: number, z0: number, x1: number, z1: number, u: number, y: number) {
    const d = 0.45;
    const w = 1.1;
    let bx0: number, bx1: number, bz0: number, bz1: number;
    if (f === 'S') [bx0, bx1, bz0, bz1] = [u - w / 2, u + w / 2, z1, z1 + d];
    else if (f === 'N') [bx0, bx1, bz0, bz1] = [u - w / 2, u + w / 2, z0 - d, z0];
    else if (f === 'E') [bx0, bx1, bz0, bz1] = [x1, x1 + d, u - w / 2, u + w / 2];
    else [bx0, bx1, bz0, bz1] = [x0 - d, x0, u - w / 2, u + w / 2];
    b.deco(bx0, y - 0.08, bz0, bx1, y, bz1, C.trim);
    b.deco(bx0, y, bz0, bx1, y + 0.05, bz1, C.iron);
    b.deco(bx0, y + 0.45, bz0, bx1, y + 0.5, bz1, C.iron);
    if (rng() < 0.7) b.shape(ico, (bx0 + bx1) / 2 + 0.25, y + 0.22, (bz0 + bz1) / 2, rng() < 0.5 ? C.leaf : '#e07a8b', [0, rng() * 3, 0], [0.22, 0.2, 0.2]);
  }

  /** Climatiseur fixé au mur : le chat peut s'en servir comme marche. */
  function acUnit(x0: number, z0: number, x1: number, z1: number, y0: number, solid = true) {
    b.box(x0, y0, z0, x1, y0 + 0.45, z1, C.ac, { solid, pat: PAT.metal });
    const alongZ = z1 - z0 > x1 - x0;
    for (let i = 1; i < 5; i++) {
      const t = i / 5;
      if (alongZ) {
        b.deco(x0 - 0.01, y0 + 0.07, z0 + (z1 - z0) * t - 0.015, x0, y0 + 0.38, z0 + (z1 - z0) * t + 0.015, C.acDark);
        b.deco(x1, y0 + 0.07, z0 + (z1 - z0) * t - 0.015, x1 + 0.01, y0 + 0.38, z0 + (z1 - z0) * t + 0.015, C.acDark);
      } else {
        b.deco(x0 + (x1 - x0) * t - 0.015, y0 + 0.07, z0 - 0.01, x0 + (x1 - x0) * t + 0.015, y0 + 0.38, z0, C.acDark);
      }
      if (!alongZ) b.deco(x0 + (x1 - x0) * t - 0.015, y0 + 0.07, z1, x0 + (x1 - x0) * t + 0.015, y0 + 0.38, z1 + 0.01, C.acDark);
    }
    b.deco(x0 + 0.05, y0 - 0.12, z0 + 0.05, x1 - 0.05, y0, z0 + 0.1, C.iron);
    b.deco(x0 + 0.05, y0 - 0.12, z1 - 0.1, x1 - 0.05, y0, z1 - 0.05, C.iron);
  }

  /** Câble tendu entre deux points (avec un peu de mou). */
  function cable(a: [number, number, number], c: [number, number, number], sag = 0.6, color = '#2a2733', r = 0.02): THREE.Vector3[] {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...c);
    const mid = A.clone().lerp(B, 0.5);
    mid.y -= sag * 2;
    const curve = new THREE.QuadraticBezierCurve3(A, mid, B);
    b.add(new THREE.TubeGeometry(curve, 14, r, 3, false), new THREE.Matrix4(), color, PAT.metal);
    return curve.getSpacedPoints(12);
  }

  function laundry(a: [number, number, number], c: [number, number, number]) {
    const pts = cable(a, c, 0.35, '#d8d2c4', 0.012);
    const colors = ['#e9e4d8', '#d9534f', '#5b8fc9', '#f0c14b', '#8bc0a0', '#f4f1ea'];
    for (let i = 2; i < pts.length - 2; i += 2) {
      const p = pts[i];
      const w = 0.3 + rng() * 0.25, hh = 0.35 + rng() * 0.3;
      const dx = c[0] - a[0], dz = c[2] - a[2];
      const L = Math.hypot(dx, dz);
      b.shape(new THREE.BoxGeometry(1, 1, 1), p.x, p.y - hh / 2, p.z, colors[Math.floor(rng() * colors.length)], [0, Math.atan2(dx, dz) + Math.PI / 2, 0], [w, hh, 0.02]);
      void L;
    }
  }

  /** Guirlande d'ampoules. */
  function stringLights(a: [number, number, number], c: [number, number, number]) {
    const pts = cable(a, c, 0.45);
    for (const p of pts.slice(1, -1)) b.shape(ico, p.x, p.y - 0.08, p.z, C.bulb, [0, 0, 0], [0.06, 0.08, 0.06]);
  }

  function trashBags(x: number, z: number) {
    for (let i = 0; i < 3; i++) b.shape(ico, x + (rng() - 0.5) * 0.6, 0.2, z + (rng() - 0.5) * 0.6, i % 2 ? '#2f3a36' : '#3b3f4a', [rng(), rng(), 0], [0.28, 0.24, 0.26]);
    b.collider(x - 0.4, 0, z - 0.4, x + 0.4, 0.35, z + 0.4);
  }

  function crate(x0: number, z0: number, y0: number, s = 1, h = s * 0.9) {
    b.box(x0, y0, z0, x0 + s, y0 + h, z0 + s, rng() < 0.5 ? C.woodLight : shade(C.woodLight, -0.05), { pat: PAT.bois });
    b.deco(x0 - 0.02, y0 + h * 0.42, z0 - 0.02, x0 + s + 0.02, y0 + h * 0.58, z0 + s + 0.02, C.wood);
  }

  function barrel(x: number, z: number, h = 0.9) {
    b.shape(cyl8, x, h / 2, z, C.wood, [0, 0, 0], [0.4, h, 0.4]);
    b.shape(cyl8, x, h * 0.25, z, C.iron, [0, 0, 0], [0.42, 0.06, 0.42]);
    b.shape(cyl8, x, h * 0.75, z, C.iron, [0, 0, 0], [0.42, 0.06, 0.42]);
    b.collider(x - 0.38, 0, z - 0.38, x + 0.38, h, z + 0.38);
  }

  /** Auvent rayé sur lequel le chat peut sauter. */
  function awning(x0: number, z0: number, x1: number, z1: number, top: number, alongZ: boolean, c1: string, c2: string) {
    b.collider(x0, top - 0.15, z0, x1, top, z1);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      if (alongZ) b.deco(x0, top - 0.15, z0 + (z1 - z0) * t0, x1, top, z0 + (z1 - z0) * t1, i % 2 ? c1 : c2);
      else b.deco(x0 + (x1 - x0) * t0, top - 0.15, z0, x0 + (x1 - x0) * t1, top, z1, i % 2 ? c1 : c2);
    }
  }

  function tree(x: number, z: number, s = 1) {
    b.box(x - 0.45, 0, z - 0.45, x + 0.45, 0.5, z + 0.45, C.brick);
    b.deco(x - 0.38, 0.5, z - 0.38, x + 0.38, 0.55, z + 0.38, '#6b4a33');
    b.shape(cyl6, x, 1.1, z, C.wood, [0, 0, 0], [0.09, 1.2, 0.09]);
    b.collider(x - 0.12, 0.5, z - 0.12, x + 0.12, 1.7, z + 0.12);
    b.shape(ico, x, 2.0 * s, z, C.leaf, [0, rng() * 3, 0], [0.8 * s, 0.75 * s, 0.8 * s]);
    b.shape(ico, x + 0.3, 2.45 * s, z - 0.2, C.leafDark, [rng(), 0, 0], [0.5 * s, 0.5 * s, 0.5 * s]);
  }

  function bench(x: number, z: number, alongX: boolean) {
    const [w, d] = alongX ? [1.4, 0.45] : [0.45, 1.4];
    b.box(x - w / 2, 0.32, z - d / 2, x + w / 2, 0.45, z + d / 2, C.woodLight);
    b.deco(x - w / 2 + 0.05, 0, z - d / 2 + 0.05, x - w / 2 + 0.15, 0.32, z + d / 2 - 0.05, C.iron);
    b.deco(x + w / 2 - 0.15, 0, z - d / 2 + 0.05, x + w / 2 - 0.05, 0.32, z + d / 2 - 0.05, C.iron);
  }

  const lamps: LevelDefs['lamps'] = [];
  function lampPost(x: number, z: number, zone: number) {
    b.shape(cyl6, x, 1.25, z, C.iron, [0, 0, 0], [0.06, 2.5, 0.06]);
    b.shape(cyl6, x, 0.15, z, C.iron, [0, 0, 0], [0.16, 0.3, 0.16]);
    b.collider(x - 0.1, 0, z - 0.1, x + 0.1, 2.5, z + 0.1);
    b.shape(cone4, x, 2.95, z, C.iron, [0, Math.PI / 4, 0], [0.26, 0.2, 0.26]);
    lamps.push({ zone, x, y: 2.7 + b.oy, z });
  }

  function chimney(x: number, z: number, y: number) {
    b.box(x - 0.3, y, z - 0.3, x + 0.3, y + 1.0, z + 0.3, C.brick);
    b.deco(x - 0.36, y + 0.95, z - 0.36, x + 0.36, y + 1.1, z + 0.36, C.iron);
  }

  // ═════════════ ZONE 2 : le Port et les Quais (10 m sous la ville) ═════════════
  function bollard(x: number, z: number) {
    b.shape(cyl8, x, 0.25, z, C.iron, [0, 0, 0], [0.2, 0.5, 0.2]);
    b.shape(cyl8, x, 0.52, z, C.iron, [0, 0, 0], [0.27, 0.08, 0.27]);
    b.collider(x - 0.2, 0, z - 0.2, x + 0.2, 0.56, z + 0.2);
  }

  function gull(x: number, y: number, z: number, ry: number) {
    const sx = Math.sin(ry), sz = Math.cos(ry);
    b.shape(ico, x, y + 0.13, z, C.white, [0, ry, 0], [0.09, 0.085, 0.17]);
    b.shape(ico, x + sx * 0.13, y + 0.24, z + sz * 0.13, C.white, [0, ry, 0], [0.06, 0.06, 0.065]);
    b.shape(cone4, x + sx * 0.2, y + 0.235, z + sz * 0.2, '#f0a030', [Math.PI / 2, ry, 0], [0.018, 0.06, 0.018]);
    b.shape(new THREE.BoxGeometry(1, 1, 1), x, y + 0.17, z - sz * 0.02, '#9aa3ad', [0, ry, 0], [0.2, 0.03, 0.15]);
    b.deco(x - 0.01, y, z - 0.01, x + 0.01, y + 0.07, z + 0.01, '#f0a030');
  }

  function buoy(x: number, z: number, y: number) {
    b.shape(ico, x, y, z, C.red, [0, 0, 0], [0.32, 0.36, 0.32]);
    b.shape(cyl8, x, y + 0.08, z, C.white, [0, 0, 0], [0.31, 0.12, 0.31]);
  }

  /** Étal de poissonnier : table glacée (on peut sauter dessus) et petit auvent. */
  function fishStall(x: number, z: number, c1: string) {
    b.box(x - 0.8, 0, z - 0.4, x + 0.8, 0.88, z + 0.4, C.woodLight);
    b.box(x - 0.76, 0.88, z - 0.36, x + 0.76, 0.94, z + 0.36, '#dcebf0', { pat: PAT.lisse });
    for (let i = 0; i < 5; i++) {
      b.shape(ico, x - 0.56 + i * 0.28, 1.0, z + (rng() - 0.5) * 0.25, i % 2 ? '#9fb4c2' : '#c6cfd6', [0, (rng() - 0.5) * 0.6, 0], [0.07, 0.05, 0.22]);
    }
    awning(x - 1.0, z - 0.75, x + 1.0, z + 0.75, 2.1, false, c1, C.white);
    for (const [px, pz] of [[x - 0.95, z - 0.7], [x + 0.95, z - 0.7], [x - 0.95, z + 0.7], [x + 0.95, z + 0.7]]) b.deco(px - 0.03, 0, pz - 0.03, px + 0.03, 1.95, pz + 0.03, C.iron);
  }

  /** Conteneur maritime (6 m × 2,4 m × 2,6 m) avec ses nervures. */
  function container(x0: number, z0: number, y0: number, color: string, alongX = true) {
    const [x1, z1] = alongX ? [x0 + 6, z0 + 2.4] : [x0 + 2.4, z0 + 6];
    b.box(x0, y0, z0, x1, y0 + 2.6, z1, color, { pat: PAT.metal });
    const dark = shade(color, -0.09);
    if (alongX) {
      for (let x = x0 + 0.3; x < x1 - 0.25; x += 0.5) {
        b.deco(x, y0 + 0.12, z0 - 0.03, x + 0.14, y0 + 2.48, z0, dark, PAT.metal);
        b.deco(x, y0 + 0.12, z1, x + 0.14, y0 + 2.48, z1 + 0.03, dark, PAT.metal);
      }
      for (const zz of [z0 + 0.7, z1 - 0.7]) b.deco(x1, y0 + 0.1, zz - 0.04, x1 + 0.04, y0 + 2.5, zz + 0.04, C.iron);
    } else {
      for (let z = z0 + 0.3; z < z1 - 0.25; z += 0.5) {
        b.deco(x0 - 0.03, y0 + 0.12, z, x0, y0 + 2.48, z + 0.14, dark, PAT.metal);
        b.deco(x1, y0 + 0.12, z, x1 + 0.03, y0 + 2.48, z + 0.14, dark, PAT.metal);
      }
      for (const xx of [x0 + 0.7, x1 - 0.7]) b.deco(xx - 0.04, y0 + 0.1, z1, xx + 0.04, y0 + 2.5, z1 + 0.04, C.iron);
    }
  }

  /** Coque de bateau (proue pointée vers le large, -z). deck = hauteur du pont. */
  function boatHull(x0: number, x1: number, z0: number, z1: number, deck: number, hull: string, trim: string) {
    const bow = Math.min(2.2, (z1 - z0) * 0.3);
    const hh = 1.0;
    b.box(x0, deck - hh, z0 + bow, x1, deck, z1, hull, { pat: PAT.bois });
    b.shape(makePrism(x1 - x0, bow, hh), (x0 + x1) / 2, deck - hh / 2, z0 + bow, hull, [-Math.PI / 2, 0, 0], [1, 1, 1], PAT.bois);
    b.collider(x0 + 0.35, deck - hh, z0 + bow * 0.4, x1 - 0.35, deck, z0 + bow);
    b.deco(x0 + 0.06, deck, z0 + bow, x1 - 0.06, deck + 0.012, z1 - 0.06, C.woodLight);
    b.deco(x0 - 0.02, deck - 0.24, z0 + bow, x1 + 0.02, deck - 0.12, z1 + 0.02, trim);
    b.deco(x0, deck, z0 + bow, x0 + 0.07, deck + 0.2, z1, trim);
    b.deco(x1 - 0.07, deck, z0 + bow, x1, deck + 0.2, z1, trim);
    b.deco(x0, deck, z1 - 0.07, x1, deck + 0.2, z1, trim);
  }

  function buildPort() {
    const Y = -10;
    b.oy = Y;
    const fogs: FogDef[] = [];
    const hints: Hint[] = [];
    const signs: SignDef[] = [];
    const croq: number[][] = [];
    const at = (x: number, y: number, z: number) => croq.push([x, y + Y, z]);

    // ── Quai de pierre, au pied de la falaise ──
    b.box(-38, -2.5, -37, 36, 0, -28.6, C.cobble);
    b.deco(-38.05, -2.4, -37.08, 36.05, -0.05, -36.98, C.stoneTower);
    b.box(-38, 0, -37, 36, 0.1, -36.75, C.trim);
    for (let x = -37; x < 36; x += 1.9) b.deco(x, -1.3, -37.1, x + 1.7, -1.22, -37.06, shade(C.stoneTower, -0.15));
    // pied de la falaise : rochers
    for (let x = -37; x < 36; x += 2.6) b.shape(ico, x + rng(), 0.1, -28.7, C.cliff, [rng(), rng() * 3, 0], [0.7 + rng() * 0.5, 0.45, 0.4]);
    // rochers dans l'eau aux extrémités
    for (const [x, z, s] of [[-39.5, -31, 2.2], [-40.5, -35, 1.6], [37.5, -30.5, 2], [38.4, -35, 1.5]] as const) b.shape(ico, x, -1.2, z, C.cliff, [rng(), rng(), 0], [s, s * 0.8, s]);

    // ── Escalier taillé dans la falaise (de la brèche du garde-corps jusqu'au quai) ──
    const ST_N = 35, ST_RISE = 10 / (ST_N + 1), ST_D = 0.55, ST_X0 = -13.6;
    b.box(-15.8, 0, -29.8, ST_X0, 10, -28.6, C.stoneTower);
    b.box(-15.8, 0, -30, ST_X0, 10.35, -29.8, shade(C.stoneTower, -0.06));
    const steps: [number, number, number][] = [];
    for (let i = 0; i < ST_N; i++) {
      const x0 = ST_X0 + i * ST_D, top = 10 - (i + 1) * ST_RISE;
      b.box(x0, 0, -29.8, x0 + ST_D, top, -28.6, i % 2 ? C.stoneTower : shade(C.stoneTower, -0.03));
      if (top > 1.2) b.box(x0, 0, -30, x0 + ST_D, top + 0.35, -29.8, shade(C.stoneTower, -0.06));
      steps.push([x0 + ST_D / 2, top, -29.2]);
      if (i % 4 === 0 && top > 1.2) b.deco(x0 + 0.2, top + 0.35, -29.94, x0 + 0.26, top + 1.0, -29.86, C.iron);
    }
    for (let i = 0; i + 4 < ST_N - 4; i += 4) {
      const a = steps[i], c = steps[i + 4];
      cable([a[0] - 0.045, a[1] + 1.0, -29.9], [c[0] - 0.045, c[1] + 1.0, -29.9], 0.02, C.iron, 0.025);
    }
    at(...steps[8]);
    at(...steps[24]);

    // ── Ouest : la Halle aux Poissons (Lanterne des Mots du port) ──
    house(-30, -36, -18, -30.5, 4.4, { wall: C.blue, doors: ['N'], faces: ['N', 'W', 'S'], shutters: C.white, lit: 0.35 });
    b.shape(makePrism(2.6, 0.9, 4), -27, 4.4, -33.2, C.glass, [0, Math.PI / 2, 0]);
    b.collider(-29, 4.4, -34.4, -25, 5.1, -32);
    chimney(-19.5, -31.6, 4.4);
    // parcours : caisses → auvent → climatiseur → toit
    crate(-17.4, -31.4, 0, 1, 0.9);
    crate(-17.4, -32.4, 0, 1, 0.9);
    crate(-17.4, -32.4, 0.9, 1, 0.9);
    awning(-18, -34.8, -16.8, -32.6, 2.7, true, C.teal, C.white);
    b.deco(-16.9, 0, -34.75, -16.84, 2.6, -34.69, C.iron);
    b.deco(-16.9, 0, -32.7, -16.84, 2.6, -32.64, C.iron);
    acUnit(-18, -35.9, -17.25, -34.95, 3.15);
    // filets de pêche qui sèchent
    b.deco(-30.1, 0.6, -35.6, -30.04, 3.2, -31, '#3f6b5c');
    for (let z = -35.4; z < -31; z += 0.35) b.deco(-30.14, 0.6, z, -30.1, 3.2, z + 0.03, '#2d4f44');
    fishStall(-13, -34.6, C.blue);
    fishStall(-9.4, -34.6, C.red);
    at(-12.4, 0.94, -34.6);
    at(-9.4, 2.1, -34.6);
    at(-17.4, 2.7, -33.7);
    at(-26, 4.4, -31.4);
    for (let i = 0; i < 3; i++) crate(-14.8 + i * 0.95, -31.2, 0, 0.8, 0.7);
    barrel(-11.6, -31.3);
    barrel(-8.0, -31.6, 0.8);
    bench(-6.0, -32.0, true);
    lampPost(-10.6, -36.3, 4);
    lampPost(-2.8, -31.2, 4);
    lampPost(-23, -36.4, 4);
    gull(-22.5, 4.4, -35.4, 1.2);
    gull(-11.6, 0.9, -31.3, -0.5);
    signs.push({ text: 'Halle aux Poissons', x: -17.96, y: Y + 3.45, z: -31.6, rotY: Math.PI / 2, w: 2.6, h: 0.5, color: '#7fd8ff', zone: 4 });

    // ── Centre : arrivée de l'escalier, entrepôt bas ──
    house(7.2, -31.2, 11.4, -28.6, 2.6, { wall: C.ochre, doors: ['N'], faces: ['N', 'E'], shutters: C.teal });
    crate(7, -32.4, 0, 1, 0.9);
    crate(8, -32.4, 0, 1, 0.9);
    crate(8, -32.4, 0.9, 1, 0.9);
    at(10.2, 2.6, -29.9);
    for (let x = -36; x < 35; x += 6) bollard(x + 0.5, -36.45);
    barrel(3.2, -31.4);
    trashBags(5.4, -31.6);

    // brume vers les docks (est)
    fogs.push({ id: 'fog5', x0: 11.8, x1: 12.4, z0: -37, z1: -28.6, y: Y });

    // ── Est : les Docks (conteneurs et grue, Lanterne des Nombres du port) ──
    const red = '#b8483a', blue = '#2f6d9a', yellow = '#d9a23b', green = '#3f7f5f', orange = '#d9773b';
    container(20, -36.6, 0, red); //            A (sol)
    container(21, -33.8, 0, blue); //           C (sol)
    container(21, -33.8, 2.6, yellow); //      B (sur C)
    container(13.4, -31.2, 0, green);
    container(13.4, -31.2, 2.6, orange);
    container(31, -31.2, 0, blue);
    container(31, -36.6, 0, green, true);
    container(32.6, -34.6, 0, red, false);
    crate(18.2, -35.6, 0, 1, 0.9);
    crate(19.2, -35.6, 0, 0.8, 0.9);
    crate(19.2, -35.6, 0.9, 0.8, 0.9);
    crate(22.4, -35.1, 2.6, 0.9, 0.9);
    crate(23.3, -35.1, 2.6, 0.9, 0.9);
    crate(23.3, -35.1, 3.5, 0.9, 0.9);
    // Grue : tour, corniches en zigzag, cabine et flèche au-dessus de l'eau
    const craneY = '#e0a526';
    b.box(27.6, 0, -34.4, 30.4, 0.4, -31.6, C.iron);
    b.box(28, 0, -34, 30, 8.7, -32, craneY, { pat: PAT.metal });
    for (let y = 1; y < 8.5; y += 1.4) {
      b.deco(27.96, y, -34.04, 30.04, y + 0.1, -31.96, shade(craneY, -0.15), PAT.metal);
    }
    b.box(27.1, 5.8, -33.9, 28, 6.1, -32.9, C.iron);
    b.box(28.1, 6.7, -32, 29.1, 7.0, -31.1, C.iron);
    b.box(30, 7.6, -32.9, 30.9, 7.9, -31.9, C.iron);
    b.box(28, 8.7, -33.2, 29.4, 10.2, -32, craneY, { pat: PAT.metal });
    b.deco(27.96, 9.2, -33.1, 28, 9.9, -32.1, C.glassLit);
    b.deco(28.1, 9.2, -33.24, 29.3, 9.9, -33.2, C.glassLit);
    b.deco(27.9, 10.2, -33.3, 29.5, 10.3, -31.9, C.iron);
    b.box(28.6, 8.4, -46, 29.4, 8.7, -34, craneY, { pat: PAT.metal });
    for (let z = -45.5; z < -34; z += 1.5) b.deco(28.85, 7.7, z, 29.15, 8.4, z + 0.12, shade(craneY, -0.12), PAT.metal);
    b.deco(28.8, 7.65, -46, 29.2, 7.75, -34, shade(craneY, -0.12), PAT.metal);
    b.box(28.1, 8.4, -47.6, 29.9, 8.7, -46, C.iron);
    for (const [px, pz] of [[28.15, -47.55], [29.85, -47.55], [28.15, -46.05], [29.85, -46.05]]) b.deco(px - 0.03, 8.7, pz - 0.03, px + 0.03, 9.15, pz + 0.03, C.iron);
    b.deco(28.1, 9.12, -47.6, 29.9, 9.17, -47.5, C.iron);
    b.deco(28.1, 9.12, -47.6, 28.2, 9.17, -46, C.iron);
    b.deco(29.8, 9.12, -47.6, 29.9, 9.17, -46, C.iron);
    // contre-flèche et câble du crochet
    b.deco(28.75, 9.4, -32, 29.25, 9.8, -29.2, craneY, PAT.metal);
    b.deco(28.4, 8.6, -30.2, 29.6, 9.8, -29.0, '#6c6f75');
    b.shape(cyl6, 29, 6.2, -44, C.iron, [0, 0, 0], [0.025, 4.4, 0.025]);
    b.shape(cone4, 29, 3.9, -44, C.iron, [Math.PI, 0, 0], [0.18, 0.3, 0.18]);
    at(21.5, 2.6, -35.4);
    at(26, 5.2, -32.6);
    at(29, 8.7, -40);
    lampPost(16.2, -36.3, 5);
    lampPost(27.4, -36.3, 5);
    gull(15.8, 5.2, -30.2, 2.2);
    gull(33.5, 2.6, -32, -1.2);
    signs.push({ text: 'Docks', x: 27.96, y: Y + 4.2, z: -33, rotY: -Math.PI / 2, w: 1.5, h: 0.46, color: '#ffd166', zone: 5 });
    // brume vers la marina (sud)
    fogs.push({ id: 'fog6', x0: -10, x1: 14, z0: -38.2, z1: -37.6, y: Y });

    // ── Marina : pontons et bateaux (Lanterne des Voyageurs du port) ──
    const pier = (x0: number, x1: number, z0: number, z1: number) => {
      b.box(x0, -0.3, z0, x1, 0, z1, C.wood);
      const alongZ = z1 - z0 > x1 - x0;
      if (alongZ) for (let z = z0 + 0.3; z < z1; z += 0.6) b.deco(x0 - 0.01, -0.04, z, x1 + 0.01, 0.005, z + 0.03, '#6b4a33');
      else for (let x = x0 + 0.3; x < x1; x += 0.6) b.deco(x, -0.04, z0 - 0.01, x + 0.03, 0.005, z1 + 0.01, '#6b4a33');
      const posts: [number, number][] = [];
      if (alongZ) for (let z = z0 + 0.5; z < z1; z += 3) posts.push([x0, z], [x1, z]);
      else for (let x = x0 + 0.5; x < x1; x += 3) posts.push([x, z0]);
      for (const [px, pz] of posts) b.shape(cyl6, px, -1.0, pz, '#6b4a33', [0, 0, 0], [0.13, 2.2, 0.13]);
    };
    pier(-4.6, -3.2, -52, -37);
    pier(6, 7.4, -52, -37);
    pier(-4.6, 7.4, -53.4, -52);
    boatHull(-1.6, 1.4, -48, -42, -0.5, '#3f7fbf', C.white); //    « Petit Bleu »
    b.box(-0.9, -0.5, -45.4, 0.7, 0.7, -43.4, C.white);
    b.deco(-0.98, 0.7, -45.48, 0.78, 0.8, -43.32, '#3f7fbf');
    b.deco(-0.94, 0.15, -45.1, -0.9, 0.5, -43.7, C.glass);
    b.deco(0.7, 0.15, -45.1, 0.74, 0.5, -43.7, C.glass);
    boatHull(2.6, 5.4, -50, -40, -0.3, '#c0392b', C.white); //       « La Mouette »
    b.box(3.2, -0.3, -45, 4.8, 1.5, -42.6, C.white);
    b.deco(3.12, 1.5, -45.08, 4.88, 1.6, -42.52, '#c0392b');
    b.deco(3.3, 0.8, -45.04, 4.7, 1.25, -45, C.glassLit);
    b.deco(3.16, 0.8, -44.6, 3.2, 1.25, -43, C.glass);
    b.deco(4.8, 0.8, -44.6, 4.84, 1.25, -43, C.glass);
    crate(3.3, -46.2, -0.3, 0.9, 0.8);
    b.shape(cyl6, 4.45, 3.0, -47.85, C.wood, [0, 0, 0], [0.07, 6.6, 0.07]);
    b.box(3.2, 2.2, -48.2, 4.8, 2.5, -46.2, C.wood);
    for (const [px, pz] of [[3.24, -48.16], [4.76, -48.16], [3.24, -46.24], [4.76, -46.24]]) b.deco(px - 0.03, 2.5, pz - 0.03, px + 0.03, 2.85, pz + 0.03, C.iron);
    b.deco(3.2, 2.82, -48.2, 4.8, 2.86, -48.12, C.iron);
    b.deco(3.2, 2.82, -48.2, 3.26, 2.86, -46.2, C.iron);
    b.deco(4.74, 2.82, -48.2, 4.8, 2.86, -46.2, C.iron);
    cable([4.45, 6.2, -47.85], [4.0, 1.6, -42.7], 0.05, '#d8d2c4', 0.012);
    cable([4.45, 6.2, -47.85], [4.0, 0.0, -50.0], 0.03, '#d8d2c4', 0.012);
    stringLights([4.45, 6.0, -47.85], [2.7, 0.1, -40.1]);
    // barque
    boatHull(8.2, 9.6, -47, -43.2, -0.8, '#e8e2d0', '#2a9d8f');
    // cordes d'amarrage, bouées
    cable([-3.2, 0.1, -43], [-1.6, -0.3, -43], 0.1, '#d8d2c4', 0.015);
    cable([6, 0.1, -42], [5.4, -0.1, -42], 0.05, '#d8d2c4', 0.015);
    buoy(-7, -45, -1.15);
    buoy(10.5, -50, -1.15);
    buoy(-2, -56, -1.15);
    at(-0.1, 0.7, -44.4);
    at(-0.1, -0.5, -47.0);
    at(-3.9, 0, -51);
    at(1.2, 0, -52.7);
    lampPost(-4.4, -47, 6);
    lampPost(7.2, -47, 6);
    gull(-3.9, 0, -38.6, 0.4);
    gull(1.2, 0, -53, 2.4);
    b.box(-0.2, 0, -36.62, -0.08, 2.4, -36.5, C.iron);
    b.box(2.08, 0, -36.62, 2.2, 2.4, -36.5, C.iron);
    b.deco(-0.2, 1.7, -36.6, 2.2, 2.4, -36.52, C.wood);
    signs.push({ text: 'Marina', x: 1.0, y: Y + 2.05, z: -36.49, rotY: 0, w: 1.6, h: 0.44, color: '#7de0d0', zone: 6 });
    // brume vers la jetée du phare (ouest)
    fogs.push({ id: 'fog7', x0: -40, x1: -28, z0: -38.4, z1: -37.8, y: Y });

    // ── Jetée et Grand Phare (Grande Lanterne du Phare) ──
    b.box(-36, -2.5, -63, -32, 0, -37, C.stoneTower);
    b.deco(-35.9, 0, -63, -32.1, 0.012, -37, C.cobbleDark);
    b.box(-40, -2.5, -73, -28, 0, -63, C.stoneTower);
    b.deco(-39.9, 0, -72.9, -28.1, 0.012, -63.1, C.cobbleDark);
    for (let z = -60; z > -37; z -= 6) {
      bollard(-35.6, z);
      bollard(-32.4, z - 3);
    }
    for (const [x, z, s] of [[-41.5, -66, 2], [-26.5, -70, 1.7], [-38, -74.5, 1.8], [-30, -74.8, 1.5], [-37.5, -62, 1.2], [-30.5, -61.6, 1.1]] as const) b.shape(ico, x, -1.0, z, C.cliff, [rng(), rng(), 0], [s, s * 0.7, s]);
    const PX = -34, PZ = -68, PH = 12.6;
    b.collider(PX - 1.6, 0, PZ - 1.6, PX + 1.6, PH, PZ + 1.6);
    b.shape(cyl8, PX, 0.25, PZ, shade(C.stoneTower, -0.1), [0, Math.PI / 8, 0], [2.0, 0.5, 2.0]);
    b.shape(cyl8, PX, PH / 2, PZ, C.white, [0, Math.PI / 8, 0], [1.75, PH, 1.75]);
    for (const yb of [2.2, 6.6, 11.0]) b.shape(cyl8, PX, yb, PZ, C.red, [0, Math.PI / 8, 0], [1.78, 1.2, 1.78]);
    for (const [wx, wz, wy] of [[0, 1.63, 3.6], [1.63, 0, 7.6], [0, -1.63, 9.6], [-1.63, 0, 5.2]] as const) {
      const [dx, dz] = wx ? [0.04, 0.3] : [0.3, 0.04];
      b.deco(PX + wx - dx, wy, PZ + wz - dz, PX + wx + dx, wy + 0.7, PZ + wz + dz, C.glassLit);
    }
    // escalier extérieur en spirale (marches de 0,28 m, faciles à monter en marchant)
    // 5 marches par face, une marche pile dans chaque angle (sinon deux marches se chevauchent)
    const RING = 2.05, LAP = 8 * RING, N_ST = 45, S_STEP = LAP / 20;
    const spiral: [number, number, number][] = [];
    for (let i = 0; i < N_ST; i++) {
      const sp = (i * S_STEP) % LAP;
      const side = Math.min(3, Math.floor(sp / (2 * RING) + 1e-6));
      const u = sp - side * 2 * RING - RING;
      const [lx, lz] = side === 0 ? [u, RING] : side === 1 ? [RING, -u] : side === 2 ? [-u, -RING] : [-RING, u];
      const top = (PH * (i + 1)) / N_ST;
      const x = PX + lx, z = PZ + lz;
      b.box(x - 0.45, top - 0.3, z - 0.45, x + 0.45, top, z + 0.45, i % 2 ? C.stoneTower : shade(C.stoneTower, -0.05));
      if (top > 0.8) b.deco(x - 0.08, top - 0.65, z - 0.08, x + 0.08, top - 0.3, z + 0.08, C.iron);
      spiral.push([x, top, z]);
    }
    // sommet : la lanterne du phare, sous un toit rouge
    b.deco(PX - 1.75, PH - 0.12, PZ - 1.75, PX + 1.75, PH, PZ + 1.75, C.trim);
    for (const [cx2, cz2] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) b.deco(PX + cx2 - 0.06, PH, PZ + cz2 - 0.06, PX + cx2 + 0.06, PH + 2.6, PZ + cz2 + 0.06, C.iron);
    b.shape(cyl8, PX, PH + 2.7, PZ, C.iron, [0, Math.PI / 8, 0], [1.6, 0.2, 1.6]);
    b.shape(new THREE.ConeGeometry(1, 1, 8), PX, PH + 3.4, PZ, C.red, [0, Math.PI / 8, 0], [1.75, 1.3, 1.75]);
    b.shape(ico, PX, PH + 4.1, PZ, C.iron, [0, 0, 0], [0.18, 0.18, 0.18]);
    at(...spiral[11]);
    at(...spiral[30]);
    at(-34, 0, -50);
    at(-29.5, 0, -71.5);
    lampPost(-35.5, -45, 7);
    lampPost(-32.5, -56, 7);
    lampPost(-29, -64.5, 7);
    gull(-28.6, 0, -72.4, 2.8);
    gull(-35.6, 0.56, -54, 0.9);
    b.box(-37.95, 0, -36.62, -37.85, 2.3, -36.52, C.iron);
    b.box(-36.35, 0, -36.62, -36.25, 2.3, -36.52, C.iron);
    b.deco(-37.95, 1.6, -36.6, -36.25, 2.3, -36.54, C.wood);
    signs.push({ text: 'Grand Phare', x: -37.1, y: Y + 1.95, z: -36.51, rotY: 0, w: 1.5, h: 0.44, color: '#ffb0a0', zone: 7 });

    // Trésor caché : derrière les conteneurs, au bout du quai est
    at(35, 0, -36);
    b.oy = 0;

    const lanterns: LanternDef[] = [
      { id: 'l5', subject: 'francais', title: 'Lanterne de la Halle', x: -22, y: 4.4 + Y, z: -33.2, opens: 'fog5' },
      { id: 'l6', subject: 'maths', title: 'Lanterne de la Grue', x: 29, y: 8.7 + Y, z: -47, opens: 'fog6' },
      { id: 'l7', subject: 'anglais', title: 'Lanterne de La Mouette', x: 3.85, y: 2.5 + Y, z: -47.35, opens: 'fog7' },
      { id: 'l8', subject: 'mixte', title: 'Lanterne du Grand Phare', x: PX, y: PH + Y, z: PZ, opens: null },
    ];
    fogs.unshift({ id: 'fog4', x0: -16.4, x1: -13.0, z0: -28.5, z1: -28.1 });
    hints.push(
      { id: 'h-gap', x: -14.7, y: 0, z: -26.8, r: 2.6, text: 'Une brèche dans le garde-corps… Un escalier descend le long de la falaise jusqu\'au port !', needLit: 'l4', needUnlit: 'l5' },
      { id: 'h-port', x: 5, y: Y, z: -31.5, r: 3, text: 'Le port ! Tout est éteint ici aussi. La Halle aux Poissons, à l\'ouest, a une lanterne sur son toit.', needUnlit: 'l5' },
      { id: 'h-hall', x: -16, y: Y, z: -31.2, r: 2.4, text: 'Les caisses, l\'auvent, le climatiseur… et hop, sur le toit !', needUnlit: 'l5' },
      { id: 'h-fog5', x: 10.6, y: Y, z: -33.5, r: 3, text: 'La brume cache les docks. Rallumons d\'abord la lanterne de la Halle.', needUnlit: 'l5' },
      { id: 'h-yard', x: 16.5, y: Y, z: -34, r: 3, text: 'Les conteneurs sont des marches de géant ! La lanterne brille au bout de la grue.', needLit: 'l5', needUnlit: 'l6' },
      { id: 'h-crane', x: 29, y: 8.7 + Y, z: -34.6, r: 1.6, text: 'Marche bien droit sur la flèche de la grue. Les chats ont un équilibre parfait !', needUnlit: 'l6' },
      { id: 'h-fog6', x: 1, y: Y, z: -36, r: 4, text: 'Les bateaux dorment dans la brume… La lanterne de la grue, à l\'est, les réveillera.', needUnlit: 'l6' },
      { id: 'h-boats', x: -3.9, y: Y, z: -40.5, r: 2.4, text: 'Saute de bateau en bateau… sans tomber à l\'eau ! La lanterne est en haut du mât de La Mouette.', needLit: 'l6', needUnlit: 'l7' },
      { id: 'h-fog7', x: -34, y: Y, z: -36, r: 3.5, text: 'La jetée du phare est noyée de brume. Les bateaux de la marina gardent la clé…', needUnlit: 'l7' },
      { id: 'h-phare', x: -34, y: Y, z: -62, r: 3, text: 'Le Grand Phare ! Son escalier fait deux fois le tour. Monte jusqu\'en haut !', needLit: 'l7', needUnlit: 'l8' },
    );
    return {
      lanterns,
      fogs,
      hints,
      signs,
      croquettes: croq,
      accessories: [{ id: 'bonnet', x: 34.8, y: Y + 0.25, z: -32.4 }],
      puddles: [{ x: -4, z: -33, rx: 0.9, rz: 0.6, y: Y }, { x: 14.6, z: -34.5, rx: 1.1, rz: 0.7, y: Y }, { x: -34, z: -44, rx: 0.8, rz: 0.6, y: Y }],
      steps: steps.map(([x, y, z]): [number, number, number] => [x, y + Y, z]),
      spiral: spiral.map(([x, y, z]): [number, number, number] => [x, y + Y, z]),
    };
  }

  // ───────────── Sol, falaise, mer ─────────────
  b.box(-80, -1, -28, 80, 0, 60, C.cobble);
  b.box(-80, -14, -28.6, 80, 0, -28, C.cliff);
  b.deco(-400, -11.5, -700, 400, -11.25, -28.6, C.sea);
  // pavés plus sombres (rues)
  b.deco(-2.2, 0, -28, 2.2, 0.012, 12, C.cobbleDark);
  b.deco(-16, 0, -7.6, 16, 0.012, -6.2, C.cobbleDark);

  // ───────────── Rangées de façades qui ferment la zone ─────────────
  function row(axis: 'x' | 'z', fixed0: number, fixed1: number, from: number, to: number, face: Face, wallSet: string[]) {
    let p = from;
    while (p < to - 0.1) {
      const len = Math.min(to - p, 4 + Math.floor(rng() * 3));
      const h = 7 + rng() * 2.5;
      const wall = wallSet[Math.floor(rng() * wallSet.length)];
      if (axis === 'z') house(fixed0, p, fixed1, p + len, h, { wall, roof: 'pitched', faces: [face], shutters: rng() < 0.5 ? C.teal : undefined, lit: 0.3, balconies: true });
      else house(p, fixed0, p + len, fixed1, h, { wall, roof: 'pitched', faces: [face], shutters: rng() < 0.5 ? C.teal : undefined, lit: 0.3, balconies: true });
      p += len;
    }
  }
  const walls = [C.ochre, C.cream, C.rose, C.blue, C.sage];
  row('z', -22, -16, -27.6, 18, 'E', walls);
  row('z', 16, 22, -27.6, 18, 'W', walls);
  row('x', 12, 18, -16, 16, 'N', walls);

  // Ville lointaine (décor seul, pour l'horizon)
  for (let i = 0; i < 70; i++) {
    const side = i % 3;
    let x: number, z: number;
    if (side === 0) { x = -26 - rng() * 40; z = -26 + rng() * 80; }
    else if (side === 1) { x = 26 + rng() * 40; z = -26 + rng() * 80; }
    else { x = -40 + rng() * 80; z = 22 + rng() * 35; }
    const w = 3 + rng() * 4, d = 3 + rng() * 4, h = 5 + rng() * 9;
    b.deco(x, 0, z, x + w, h, z + d, walls[Math.floor(rng() * walls.length)]);
    b.shape(makePrism(w + 0.4, 1.4, d + 0.4), x + w / 2, h, z + d / 2, C.roof, [0, Math.PI / 2, 0]);
  }
  // Collines au loin
  for (let i = 0; i < 9; i++) b.shape(ico, -90 + i * 22, -4, 75 + rng() * 15, C.far, [0, rng() * 3, 0], [18, 14 + rng() * 10, 12]);

  // ───────────── ZONE A : Place de la Fontaine ─────────────
  // Fontaine
  b.shape(cyl8, 0, 0.25, 0, C.trim, [0, 0, 0], [1.35, 0.5, 1.35]);
  b.collider(-1.25, 0, -1.25, 1.25, 0.5, 1.25);
  b.shape(cyl8, 0, 0.47, 0, C.water, [0, 0, 0], [1.15, 0.06, 1.15]);
  b.shape(cyl8, 0, 0.88, 0, C.trim, [0, 0, 0], [0.25, 0.76, 0.25]);
  b.collider(-0.25, 0.5, -0.25, 0.25, 1.25, 0.25);
  b.shape(cyl8, 0, 1.33, 0, C.trim, [0, 0, 0], [0.55, 0.16, 0.55]);
  b.collider(-0.5, 1.25, -0.5, 0.5, 1.41, 0.5);

  // Maison ouest W1 (toit-terrasse, lanterne des Mots)
  house(-12, -6, -5, 6, 4.4, { wall: C.ochre, doors: ['E'], shutters: C.teal, faces: ['E', 'S', 'N', 'W'] });
  chimney(-7, 3, 4.4);
  chimney(-10.5, -4, 4.4);
  // Parcours : caisses → auvent → balcon → toit
  crate(-4.7, 2.5, 0, 1, 0.8);
  crate(-5, 1.3, 0, 1, 0.8);
  crate(-5, 1.3, 0.8, 1, 0.8);
  awning(-5, -1.6, -3.8, 1.0, 2.5, true, C.red, C.white);
  b.shape(cyl6, -3.86, 1.2, -1.5, C.iron, [0, 0, 0], [0.04, 2.4, 0.04]);
  b.shape(cyl6, -3.86, 1.2, 0.9, C.iron, [0, 0, 0], [0.04, 2.4, 0.04]);
  b.box(-5, 3.25, -4.4, -4.0, 3.4, -2.6, C.trim);
  b.deco(-4.08, 3.4, -4.4, -4.0, 3.75, -2.6, C.iron);
  for (let z = -4.35; z <= -2.6; z += 0.25) b.deco(-4.07, 3.4, z, -4.03, 3.75, z + 0.04, C.iron);
  b.deco(-4.2, 0.9, -0.9, -4.12, 1.9, 0.3, C.glassLit); // vitrine de la boutique

  // Ruelle derrière W1
  crate(-15.5, -2, 0, 1, 0.9);
  barrel(-13, 4.5);
  b.box(-15.6, 0, 1.5, -14.6, 0.3, 2.3, '#c46b5e'); // panier du chat

  // Maison est E1 (toit bas, casquette cachée)
  house(5, -6, 11.5, 2, 3.0, { wall: C.rose, doors: ['W'], shutters: C.white, faces: ['W', 'N', 'E', 'S'] });
  chimney(9.3, -4.5, 3.0);
  crate(4.0, -2, 0, 1, 0.9);
  crate(4.0, -3.3, 0, 1, 0.9);
  crate(4.0, -3.3, 0.9, 1, 0.9);

  // Maison E2 (haute) — la ruelle étroite passe entre E1 et E2
  house(5, 2.8, 16, 12, 6.5, { wall: C.blue, roof: 'pitched', faces: ['W', 'N'], shutters: C.white, doors: ['W'] });
  crate(4.0, 3.1, 0, 0.8, 0.8); // cache à moitié l'entrée de la ruelle
  // Cour secrète
  b.box(11.5, 0, -6.6, 16, 4.0, -5.6, C.cream);
  b.box(13.5, 0, -2, 14.5, 0.25, -1, '#c0485a'); // coussin
  tree(14.6, 1.6, 0.8);
  crate(12, -5.4, 0, 0.9, 0.8);
  barrel(15.3, -4.8);

  // Encombrement « ville vécue »
  acUnit(-5.0, 3.4, -4.55, 4.4, 2.7);
  acUnit(4.55, -5.95, 5.0, -5.15, 1.9, false);
  acUnit(-7.0, -10.0, -6.55, -9.0, 2.1, false);
  trashBags(-4.4, 5.3);
  trashBags(12.5, 1.9);
  trashBags(-5.4, -15.4);
  stringLights([-5, 4.1, -1.2], [5, 2.9, -1.2]);
  stringLights([-5, 4.2, 4.5], [5, 5.6, 4.5]);
  cable([-7, 3.1, -9], [7, 5.2, -9.5], 0.4);
  cable([-7, 3.0, -9.3], [7, 5.0, -10], 0.5);
  laundry([-7, 3.0, -14.6], [7, 4.6, -14.6]);
  laundry([11.5, 2.6, -3], [16, 3.4, -1]);
  cable([-2, 9.5, -20.1], [-16, 7.6, -19.5], 1.0);
  cable([2, 9.2, -20.1], [7, 4.3, -20.4], 0.6);
  stringLights([2, 10.5, -21], [16, 7.5, -22]);

  // Mobilier de la place
  bench(2.8, 1.9, true);
  bench(-2.8, -2.2, true);
  tree(3.6, 4.4);
  tree(-3.2, -4.6, 0.9);
  lampPost(-3.2, 6.6, 0);
  lampPost(3.2, -4.6, 0);
  lampPost(3.4, 8.8, 0);
  barrel(-4.2, 10.8);
  crate(3.9, 10.4, 0, 1, 0.9);

  // ───────────── ZONE B : Cour des Horlogers ─────────────
  house(-16, -16, -7, -8, 3.2, { wall: C.cream, doors: ['E'], shutters: C.red, faces: ['E', 'S', 'N'] });
  chimney(-13, -10, 3.2);
  chimney(-9, -14.5, 3.2);
  barrel(-6.4, -9.5);
  crate(-7, -11.4, 0, 1, 0.95);
  crate(-7, -11.4, 0.95, 1, 0.95);
  awning(-7, -13.6, -5.9, -11.7, 2.6, true, C.teal, C.white);
  b.shape(cyl6, -5.96, 1.25, -13.5, C.iron, [0, 0, 0], [0.04, 2.5, 0.04]);

  house(7, -16, 16, -8, 5.5, { wall: C.ochre, roof: 'pitched', faces: ['W', 'N', 'S'], shutters: C.teal, doors: ['W'] });
  // Puits
  b.shape(cyl8, 0, 0.4, -12, C.stoneTower, [0, 0, 0], [0.8, 0.8, 0.8]);
  b.shape(cyl8, 0, 0.79, -12, '#2b4f63', [0, 0, 0], [0.62, 0.03, 0.62]);
  b.collider(-0.75, 0, -12.75, 0.75, 0.8, -11.25);
  b.deco(-0.78, 0.8, -12.06, -0.68, 2.2, -11.94, C.wood);
  b.deco(0.68, 0.8, -12.06, 0.78, 2.2, -11.94, C.wood);
  b.shape(makePrism(1.4, 0.6, 1.9), 0, 2.2, -12, C.roof, [0, Math.PI / 2, 0]);
  // Étal du marché
  b.box(3, 0, -13, 6, 1.0, -12, C.wood);
  awning(2.8, -13.6, 6.2, -11.4, 2.2, false, '#e8a33d', C.white);
  for (const [px, pz] of [[2.9, -13.5], [6.1, -13.5], [2.9, -11.5], [6.1, -11.5]]) b.deco(px - 0.04, 0, pz - 0.04, px + 0.04, 2.05, pz + 0.04, C.iron);
  crate(6.3, -12.5, 0, 0.7, 0.8);
  crate(6.3, -12.5, 0.8, 0.7, 0.8);
  crate(6.3, -11.75, 0, 0.7, 0.8);
  b.shape(ico, 3.6, 1.12, -12.5, '#e2703a', [0, 0, 0], [0.16, 0.12, 0.16]);
  b.shape(ico, 4.1, 1.12, -12.4, '#f0c14b', [0, 0, 0], [0.16, 0.12, 0.16]);
  b.shape(ico, 4.7, 1.12, -12.6, '#8bc34a', [0, 0, 0], [0.16, 0.12, 0.16]);
  bench(-3.2, -14.5, true);
  tree(4.4, -9.6, 0.9);
  lampPost(-3, -9.4, 1);
  lampPost(3, -15.4, 1);
  crate(-5.5, -15.5, 0, 0.9, 0.8);

  // ───────────── ZONE C : Tour de l'Horloge et falaise ─────────────
  house(-2, -24, 2, -20, 11.7, { wall: C.stoneTower, doors: ['S'], windows: false });
  for (let y = 2.5; y < 11; y += 3) b.deco(-2.05, y, -24.05, 2.05, y + 0.15, -19.95, shade(C.stoneTower, -0.1));
  // Cadrans
  for (const face of ['S', 'E'] as const) {
    const [x, z, ry] = face === 'S' ? [0, -19.92, 0] : [2.08, -22, Math.PI / 2];
    b.shape(cyl8, x, 8.8, z, C.white, [Math.PI / 2, ry, 0], [0.8, 0.08, 0.8]);
    b.shape(cyl8, x, 8.8, z, C.iron, [Math.PI / 2, ry, 0], [0.86, 0.04, 0.86]);
    const off = face === 'S' ? [0, 0, 0.06] : [0.06, 0, 0];
    if (face === 'S') {
      b.deco(-0.04, 8.8, z + off[2], 0.04, 9.4, z + 0.1, C.iron);
      b.deco(0, 8.76, z + off[2], 0.45, 8.84, z + 0.1, C.iron);
    } else {
      b.deco(x + off[0], 8.8, -22.04, x + 0.1, 9.35, -21.96, C.iron);
      b.deco(x + off[0], 8.76, -22.4, x + 0.1, 8.84, -22, C.iron);
    }
  }
  // Corniches en spirale autour de la tour
  const ledges: { x: number; z: number; top: number }[] = [];
  const s = 2.6, cz = -22;
  for (let i = 0; i < 12; i++) {
    const t = i * 1.7;
    let x: number, z: number;
    if (t < 5.2) { x = -s + t; z = cz + s; }
    else if (t < 10.4) { x = s; z = cz + s - (t - 5.2); }
    else if (t < 15.6) { x = s - (t - 10.4); z = cz - s; }
    else { x = -s; z = cz - s + (t - 15.6); }
    const top = 0.9 * (i + 1);
    ledges.push({ x, z, top });
    b.box(x - 0.6, top - 0.3, z - 0.6, x + 0.6, top, z + 0.6, i % 2 ? C.woodLight : C.wood);
    b.deco(x - 0.1, top - 0.75, z - 0.1, x + 0.1, top - 0.3, z + 0.1, C.iron);
  }
  // Sommet : piliers et toit pointu
  for (const [px, pz] of [[-1.85, -20.15], [1.85, -20.15], [-1.85, -23.85], [1.85, -23.85]]) {
    b.box(px - 0.15, 11.7, pz - 0.15, px + 0.15, 13.6, pz + 0.15, C.trim);
  }
  b.deco(-2.2, 13.6, -24.2, 2.2, 13.8, -19.8, C.trim);
  b.shape(cone4, 0, 14.9, -22, C.roof, [0, Math.PI / 4, 0], [3.1, 2.2, 3.1]);

  // Garde-corps de la falaise + mur invisible
  // (brèche à l'ouest, x -15,8 … -13,6 : l'escalier du port)
  b.box(-13.6, 0, -28, 16, 0.7, -27.85, C.iron);
  b.box(-16, 0, -28, -15.8, 0.75, -27.85, C.iron);
  for (let x = -13.1; x < 16; x += 1.5) b.deco(x - 0.06, 0, -28, x + 0.06, 0.75, -27.85, C.iron);
  b.collider(-13.6, 0, -28.6, 80, 40, -27.85, { cam: false });
  b.collider(-80, 0, -28.6, -16.4, 40, -27.85, { cam: false });
  // Panneau « Escalier du Port »
  b.box(-13.35, 0, -27.75, -13.2, 1.5, -27.6, C.iron);
  // Longue-vue
  b.shape(cyl6, 5, 0.6, -27.2, C.iron, [0, 0, 0], [0.06, 1.2, 0.06]);
  b.shape(cyl8, 5, 1.3, -27.35, '#c9a227', [Math.PI / 2 - 0.3, 0, 0], [0.09, 0.7, 0.09]);
  b.collider(4.9, 0, -27.3, 5.1, 1.2, -27.1);
  bench(-4.5, -26.6, true);
  bench(-8.6, -24.5, false);
  tree(-8, -21, 1.1);
  tree(14.5, -26.8, 0.9);
  b.box(-7, 0, -27.4, -5.6, 0.5, -26.9, C.brick); // jardinière
  for (let i = 0; i < 4; i++) b.shape(ico, -6.9 + i * 0.4, 0.62, -27.15, i % 2 ? '#e86f8a' : '#f2c14e', [0, i, 0], [0.16, 0.14, 0.16]);
  lampPost(-5, -24.5, 2);
  lampPost(5, -19, 2);
  crate(-10, -18.5, 0, 1, 0.9);

  // Capitainerie (toit-terrasse, Lanterne des Voyageurs) : on y grimpe par la benne et les climatiseurs
  house(7, -26, 13, -19.5, 4.0, { wall: C.sage, faces: ['W', 'N', 'S'], shutters: C.white, doors: ['S'] });
  chimney(11.8, -25, 4.0);
  b.box(5.8, 0, -21.2, 7.0, 1.0, -19.8, C.dumpster, { pat: PAT.metal });
  b.deco(5.75, 1.0, -21.25, 7.0, 1.1, -19.75, shade(C.dumpster, -0.08), PAT.metal);
  b.collider(5.8, 1.0, -21.2, 7.0, 1.1, -19.8);
  acUnit(6.25, -23.0, 7.0, -22.0, 1.75);
  acUnit(6.25, -25.0, 7.0, -24.0, 2.85);
  b.box(7.6, 4.0, -21, 8.6, 4.6, -20, C.brick); // jardinière sur le toit
  b.shape(ico, 8.1, 4.85, -20.5, C.leaf, [0, 1, 0], [0.45, 0.4, 0.45]);
  trashBags(5.2, -22.6);

  const port = buildPort();

  // Murs de brume (retirés quand la lanterne correspondante est rallumée)
  const fogs: FogDef[] = [
    { id: 'fog1', x0: -16, x1: 16, z0: -7.2, z1: -6.6 },
    { id: 'fog2', x0: -16, x1: 16, z0: -17.6, z1: -17.0 },
    { id: 'fog3', x0: -3.7, x1: 3.7, z0: -25.7, z1: -18.3 },
    ...port.fogs,
  ];
  for (const f of fogs) b.collider(f.x0, f.y ?? 0, f.z0, f.x1, (f.y ?? 0) + 40, f.z1, { cam: false, tag: f.id });

  const L = ledges;
  return {
    spawn: { x: 0, y: 0, z: 6, yaw: 0 },
    lanterns: [
      { id: 'l1', subject: 'francais', title: 'Lanterne des Mots', x: -9, y: 4.4, z: 0, opens: 'fog1' },
      { id: 'l2', subject: 'maths', title: 'Lanterne des Nombres', x: -11.5, y: 3.2, z: -12.5, opens: 'fog2' },
      { id: 'l3', subject: 'anglais', title: 'Lanterne des Voyageurs', x: 10.5, y: 4.0, z: -23, opens: 'fog3' },
      { id: 'l4', subject: 'mixte', title: 'Grande Lanterne de l\'Horloge', x: 0, y: 11.7, z: -22, opens: 'fog4' },
      ...port.lanterns,
    ],
    croquettes: [
      [0.95, 0.5, 0.95], [0, 1.41, 0], [-4.2, 0.8, 3], [-4.4, 2.5, -0.3], [-4.5, 3.4, -3.5], [-6, 4.4, 4.5],
      [-14, 0, 0], [-14, 0, -5], [4.5, 1.8, -2.8], [8, 3.0, -1], [13.4, 0, 0.4], [14.5, 0, -3.4], [8, 0, 2.4],
      [2, 0, 7], [-2.5, 0, -5.4], [-6.4, 0.9, -9.5], [-6.45, 2.6, -12.6], [-14.5, 3.2, -9], [3, 0, -10.5],
      [4.5, 2.2, -12.5], [0, 0, -15.8], [L[3].x, L[3].top, L[3].z], [L[8].x, L[8].top, L[8].z], [6.5, 0, -26.6], [1.3, 11.7, -20.7], [6.62, 3.3, -24.5], [11, 4.0, -20.5],
      ...port.croquettes,
    ].map(([x, y, z], i) => ({ id: `c${i + 1}`, x, y: y + 0.32, z })),
    accessories: [
      { id: 'echarpe', x: 14, y: 0.25, z: -1.5 },
      { id: 'casquette', x: 10.4, y: 3.0, z: -4.6 },
      { id: 'noeud', x: -10.6, y: 0, z: -26.8 },
      ...port.accessories,
    ],
    hints: [
      { id: 'h-crates', x: -4, y: 0, z: 3.5, r: 2.6, text: 'Saute sur les caisses, puis sur l\'auvent rayé : c\'est le chemin vers le toit !', needUnlit: 'l1' },
      { id: 'h-fog1', x: 0, y: 0, z: -5.6, r: 3.5, text: 'Brrr… La brume est trop épaisse ici. Rallumons d\'abord la lanterne sur le toit, à l\'ouest.', needUnlit: 'l1' },
      { id: 'h-alley', x: 5.4, y: 0, z: 2.4, r: 1.6, text: 'Un passage étroit… Parfait pour un chat !' },
      { id: 'h-secret', x: 13.5, y: 0, z: 0, r: 3, text: 'Une cour secrète ! Les chats connaissent tous les recoins.' },
      { id: 'h-courB', x: 0, y: 0, z: -9.5, r: 3.5, text: 'La Cour des Horlogers ! La Lanterne des Nombres doit être sur un toit… Cherche un chemin.', needUnlit: 'l2' },
      { id: 'h-fog3', x: 0, y: 0, z: -17.2, r: 3, text: 'La brume s\'enroule autour de la tour… La lanterne de la Capitainerie, à l\'est, pourrait la chasser.', needUnlit: 'l3' },
      { id: 'h-capit', x: 5.2, y: 0, z: -20.5, r: 2.4, text: 'La benne, puis les climatiseurs… Ce sont des marches pour un chat !', needUnlit: 'l3' },
      { id: 'h-tower', x: -2.6, y: 0, z: -17.9, r: 2.6, text: 'Les corniches font le tour de la tour. Grimpe en spirale jusqu\'en haut !', needLit: 'l3', needUnlit: 'l4' },
      ...port.hints,
    ],
    lamps,
    fogs,
    signs: [
      { text: 'Café du Port', x: -4.96, y: 2.95, z: -0.3, rotY: Math.PI / 2, w: 1.9, h: 0.45, color: '#ff8f5a', zone: 0 },
      { text: 'Boulangerie', x: 4.96, y: 2.3, z: -4.3, rotY: -Math.PI / 2, w: 1.6, h: 0.4, color: '#7de0d0', zone: 0 },
      { text: 'Rue des Chats', x: -6.2, y: 2.7, z: 6.04, rotY: 0, w: 1.1, h: 0.3, color: '#2f5fa8', zone: -1 },
      { text: 'Horlogerie', x: -6.96, y: 2.2, z: -15.1, rotY: Math.PI / 2, w: 1.5, h: 0.4, color: '#ffd166', zone: 1 },
      { text: 'Poissonnerie', x: 6.96, y: 2.6, z: -9.6, rotY: -Math.PI / 2, w: 1.8, h: 0.42, color: '#ff6fa3', zone: 1 },
      { text: 'Capitainerie', x: 6.96, y: 3.35, z: -21.4, rotY: -Math.PI / 2, w: 1.8, h: 0.42, color: '#8fd3ff', zone: 2 },
      { text: 'Escalier du Port', x: -13.27, y: 1.15, z: -27.56, rotY: 0, w: 1.3, h: 0.34, color: '#2f5fa8', zone: -1 },
      ...port.signs,
    ],
    puddles: [
      { x: 1.2, z: 4.2, rx: 0.9, rz: 0.6 }, { x: -1.8, z: -3.8, rx: 0.7, rz: 1.1 }, { x: 2.5, z: -8.2, rx: 1.2, rz: 0.7 },
      { x: -2.4, z: -13.6, rx: 0.8, rz: 0.6 }, { x: 4.2, z: -23.6, rx: 1.0, rz: 0.8 }, { x: -6.5, z: 2.6, rx: 0.6, rz: 0.9 },
      ...port.puddles,
    ],
    paths: { escalier: port.steps, phare: port.spiral },
  };
}
