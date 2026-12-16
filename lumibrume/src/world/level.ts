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
  /** Ailes de moulin animées (centre du moyeu, ailes face à -z). */
  windmills: { x: number; y: number; z: number }[];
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
    at(34, 2.6, -35.4);
    b.oy = 0;

    const lanterns: LanternDef[] = [
      { id: 'l5', subject: 'francais', title: 'Lanterne de la Halle', x: -22, y: 4.4 + Y, z: -33.2, opens: 'fog5' },
      { id: 'l6', subject: 'maths', title: 'Lanterne de la Grue', x: 29, y: 8.7 + Y, z: -47, opens: 'fog6' },
      { id: 'l7', subject: 'anglais', title: 'Lanterne de La Mouette', x: 3.85, y: 2.5 + Y, z: -47.35, opens: 'fog7' },
      { id: 'l8', subject: 'mixte', title: 'Lanterne du Grand Phare', x: PX, y: PH + Y, z: PZ, opens: 'fog8' },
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
      accessories: [{ id: 'bonnet', x: 35.5, y: Y + 0.25, z: -32.4 }],
      puddles: [{ x: -4, z: -33, rx: 0.9, rz: 0.6, y: Y }, { x: 14.6, z: -34.5, rx: 1.1, rz: 0.7, y: Y }, { x: -34, z: -44, rx: 0.8, rz: 0.6, y: Y }],
      steps: steps.map(([x, y, z]): [number, number, number] => [x, y + Y, z]),
      spiral: spiral.map(([x, y, z]): [number, number, number] => [x, y + Y, z]),
    };
  }

  // ═════════════ ZONE 3 : la Colline aux Jardins (terrasses au nord de la ville) ═════════════
  /** Escalier creusé dans une terrasse, montant vers +z. Renvoie le centre de chaque marche. */
  function stairUp(x0: number, x1: number, z0: number, z1: number, yLow: number, yHigh: number, n: number, color: string): [number, number, number][] {
    const d = (z1 - z0) / n, rise = (yHigh - yLow) / n;
    const out: [number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      const top = yLow + rise * (i + 1);
      b.box(x0, yLow - 1, z0 + i * d, x1, top, z0 + (i + 1) * d, i % 2 ? color : shade(color, -0.04));
      out.push([(x0 + x1) / 2, top, z0 + (i + 0.5) * d]);
    }
    return out;
  }

  function hedge(x0: number, z0: number, x1: number, z1: number, h = 0.8) {
    b.box(x0, 0, z0, x1, h, z1, C.leafDark);
    for (let x = x0 + 0.4; x < x1; x += 0.9) for (let z = z0 + 0.4; z < z1; z += 0.9) b.shape(ico, x, h, z, rng() < 0.5 ? C.leaf : C.leafDark, [rng(), rng(), 0], [0.45, 0.25, 0.45]);
  }

  function flowerBed(x: number, z: number, w: number, d: number) {
    b.box(x - w / 2, 0, z - d / 2, x + w / 2, 0.3, z + d / 2, C.brick);
    b.deco(x - w / 2 + 0.08, 0.3, z - d / 2 + 0.08, x + w / 2 - 0.08, 0.32, z + d / 2 - 0.08, '#6b4a33');
    const cols = ['#e86f8a', '#f2c14e', '#ffffff', '#b07cd8', '#ff8f5a'];
    for (let i = 0; i < Math.round(w * d * 3); i++) b.shape(ico, x + (rng() - 0.5) * (w - 0.3), 0.42, z + (rng() - 0.5) * (d - 0.3), cols[Math.floor(rng() * cols.length)], [rng(), rng(), 0], [0.1, 0.1, 0.1]);
  }

  function appleTree(x: number, z: number) {
    b.shape(cyl6, x, 0.8, z, C.wood, [0, 0, 0], [0.12, 1.6, 0.12]);
    b.collider(x - 0.15, 0, z - 0.15, x + 0.15, 1.6, z + 0.15);
    b.shape(ico, x, 2.1, z, C.leaf, [0, rng() * 3, 0], [1.1, 0.9, 1.1]);
    b.shape(ico, x + 0.4, 2.5, z - 0.3, C.leafDark, [rng(), 0, 0], [0.6, 0.55, 0.6]);
    for (let i = 0; i < 6; i++) {
      const a = rng() * Math.PI * 2;
      b.shape(ico, x + Math.cos(a) * 0.9, 1.8 + rng() * 0.6, z + Math.sin(a) * 0.9, C.red, [0, 0, 0], [0.09, 0.09, 0.09]);
    }
  }

  function cypress(x: number, z: number, h = 3) {
    b.shape(cyl6, x, 0.3, z, C.wood, [0, 0, 0], [0.1, 0.6, 0.1]);
    b.shape(new THREE.ConeGeometry(1, 1, 7), x, 0.6 + h / 2, z, C.leafDark, [0, rng() * 3, 0], [0.55, h, 0.55]);
    b.collider(x - 0.3, 0, z - 0.3, x + 0.3, 0.6 + h * 0.6, z + 0.3);
  }

  function hay(x0: number, z0: number, x1: number, z1: number, y0: number, top: number) {
    b.box(x0, y0, z0, x1, top, z1, '#d9b65a');
    for (let y = y0 + 0.3; y < top - 0.1; y += 0.45) b.deco(x0 - 0.02, y, z0 - 0.02, x1 + 0.02, y + 0.05, z1 + 0.02, '#a8873a');
  }

  function buildColline() {
    const fogs: FogDef[] = [];
    const hints: Hint[] = [];
    const signs: SignDef[] = [];
    const croq: number[][] = [];
    const GRASS = '#86ad5e', STONE = '#b9ab92', PATH = '#c9b896';
    const T1 = 3, T2 = 6, T3 = 9;

    // ── Terrasses (murs de soutènement de 3 m, escaliers creusés dedans) ──
    b.box(-22, -1, 30, -1.2, T1, 34, STONE);
    b.box(1.2, -1, 30, 22, T1, 34, STONE);
    b.box(-22, -1, 34, 22, T1, 44, STONE);
    b.box(-22, -1, 44, -15.2, T2, 48, STONE);
    b.box(-12.8, -1, 44, 22, T2, 48, STONE);
    b.box(-22, -1, 48, 22, T2, 58, STONE);
    b.box(-22, -1, 58, 12.8, T3, 62, STONE);
    b.box(15.2, -1, 58, 22, T3, 62, STONE);
    b.box(-22, -1, 62, 22, T3, 74, STONE);
    // pelouses
    b.deco(-22, 0, 18, 22, 0.012, 30, GRASS);
    for (const [z0, z1, y] of [[30, 44, T1], [44, 58, T2], [58, 74, T3]] as const) {
      b.deco(-22, y, z0 + 0.15, 22, y + 0.012, z1, GRASS);
      b.deco(-22, y - 0.25, z0 - 0.06, 22, y, z0, shade(STONE, -0.12)); // couronnement du mur
      for (let x = -21; x < 22; x += 3.2) b.shape(ico, x + rng(), y - 1.2 - rng(), z0 - 0.05, C.leaf, [rng(), rng(), 0], [0.7, 0.9, 0.12]); // lierre
    }
    // allées
    b.deco(-1.5, 0, 12, 1.5, 0.014, 30, PATH);
    b.deco(-15.5, T1, 34, -12.5, T1 + 0.014, 44, PATH);
    b.deco(-15.5, T2, 48, 15.5, T2 + 0.014, 51, PATH);
    b.deco(12.5, T3, 62, 15.5, T3 + 0.014, 64, PATH);
    // murs d'enceinte (et murs invisibles)
    for (const [z0, z1, y] of [[18, 30, 0], [30, 44, T1], [44, 58, T2], [58, 74, T3]] as const) {
      b.box(-23, -1, z0, -22, y + 2.2, z1, STONE);
      b.box(22, -1, z0, 23, y + 2.2, z1, STONE);
    }
    b.box(-23, -1, 74, 23, T3 + 2.2, 75, STONE);
    b.collider(-24, 0, 18, -22, 60, 76, { cam: false });
    b.collider(22, 0, 18, 24, 60, 76, { cam: false });
    b.collider(-24, 0, 74, 24, 60, 76, { cam: false });
    // la colline continue derrière
    for (let i = 0; i < 7; i++) b.shape(ico, -36 + i * 12, 4, 86 + rng() * 6, i % 2 ? C.leaf : C.leafDark, [0, rng() * 3, 0], [9, 10 + rng() * 6, 8]);

    const steps1 = stairUp(-1.2, 1.2, 30, 34, 0, T1, 12, STONE);
    const steps2 = stairUp(-15.2, -12.8, 44, 48, T1, T2, 12, STONE);
    const steps3 = stairUp(12.8, 15.2, 58, 62, T2, T3, 12, STONE);
    fogs.push({ id: 'fog9', x0: -1.6, x1: 1.6, z0: 29.3, z1: 29.9, y: 0 });
    fogs.push({ id: 'fog10', x0: -15.6, x1: -12.4, z0: 43.3, z1: 43.9, y: T1 });
    fogs.push({ id: 'fog11', x0: 12.4, x1: 15.6, z0: 57.3, z1: 57.9, y: T2 });
    const at = (x: number, y: number, z: number) => croq.push([x, y + b.oy, z]); // y relatif à la terrasse

    // ── T0 : le Jardin des Serres ──
    const GL = '#a9d3dc';
    b.collider(-20.5, 0, 19.5, -11, 4, 25.5);
    b.deco(-20.45, 0, 19.55, -11.05, 3.9, 25.45, GL, PAT.lisse);
    b.deco(-20.55, 0, 19.45, -10.95, 0.5, 25.55, C.trim);
    for (let x = -20.5; x <= -10.9; x += 1.2) {
      b.deco(x - 0.05, 0, 19.42, x + 0.05, 4, 19.5, C.white);
      b.deco(x - 0.05, 0, 25.5, x + 0.05, 4, 25.58, C.white);
    }
    for (let z = 19.5; z <= 25.6; z += 1.2) {
      b.deco(-20.58, 0, z - 0.05, -20.5, 4, z + 0.05, C.white);
      b.deco(-11, 0, z - 0.05, -10.92, 4, z + 0.05, C.white);
    }
    b.deco(-20.6, 3.85, 19.4, -10.9, 4.0, 25.6, C.white);
    b.deco(-20.4, 4.0, 19.6, -11.1, 4.01, 25.4, shade(GL, -0.1), PAT.lisse);
    b.shape(makePrism(1.8, 0.9, 6), -16.5, 4, 22.5, GL, [0, Math.PI / 2, 0], [1, 1, 1], PAT.lisse);
    b.collider(-19.5, 4, 21.7, -13.5, 4.8, 23.3);
    for (let i = 0; i < 10; i++) b.shape(ico, -19.8 + rng() * 8.2, 3.3 + rng() * 0.5, 20.1 + rng() * 4.8, C.leaf, [rng(), rng(), 0], [0.4, 0.3, 0.4]);
    // parcours : table de rempotage → caisses → jardinières → toit
    b.box(-10.9, 0.75, 20.2, -9.7, 0.85, 21.6, C.woodLight);
    for (const [px, pz] of [[-10.85, 20.25], [-9.75, 20.25], [-10.85, 21.55], [-9.75, 21.55]]) b.deco(px - 0.04, 0, pz - 0.04, px + 0.04, 0.75, pz + 0.04, C.wood);
    b.collider(-10.9, 0, 20.2, -9.7, 0.75, 21.6, { cam: false });
    for (let i = 0; i < 3; i++) b.shape(cyl8, -10.6 + i * 0.4, 0.97, 20.9, '#c46b3e', [0, 0, 0], [0.12, 0.24, 0.12]);
    crate(-10.9, 21.6, 0, 1, 0.85);
    crate(-10.9, 21.6, 0.85, 1, 0.85);
    for (const [z0, y0] of [[22.7, 2.3], [24.0, 3.15]] as const) {
      b.box(-11, y0, z0, -10.4, y0 + 0.25, z0 + 1.2, C.wood);
      for (let i = 0; i < 3; i++) b.shape(ico, -10.7, y0 + 0.35, z0 + 0.25 + i * 0.35, i % 2 ? '#e86f8a' : C.leaf, [rng(), 0, 0], [0.16, 0.14, 0.16]);
      b.deco(-10.75, y0 - 0.35, z0 + 0.1, -10.7, y0, z0 + 0.15, C.iron);
      b.deco(-10.75, y0 - 0.35, z0 + 1.05, -10.7, y0, z0 + 1.1, C.iron);
    }
    signs.push({ text: 'Jardin des Serres', x: -15.75, y: 3.3, z: 19.4, rotY: Math.PI, w: 2.4, h: 0.48, color: '#9bf0a8', zone: 8 });
    // Kiosque à musique
    b.shape(cyl8, 10, 0.3, 23.5, C.trim, [0, Math.PI / 8, 0], [2.6, 0.6, 2.6]);
    b.collider(7.7, 0, 21.2, 12.3, 0.6, 25.8);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      b.shape(cyl6, 10 + Math.cos(a) * 2.3, 1.85, 23.5 + Math.sin(a) * 2.3, C.white, [0, 0, 0], [0.07, 2.5, 0.07]);
    }
    b.shape(new THREE.ConeGeometry(1, 1, 8), 10, 3.6, 23.5, C.teal, [0, Math.PI / 8, 0], [3.0, 1.1, 3.0]);
    stringLights([7.8, 3.0, 21.3], [12.2, 3.0, 25.7]);
    // bassin, massifs, haies, arbres
    b.shape(cyl8, -6, 0.15, 23, STONE, [0, Math.PI / 8, 0], [1.9, 0.3, 1.9]);
    b.collider(-7.7, 0, 21.3, -4.3, 0.3, 24.7);
    b.shape(cyl8, -6, 0.29, 23, C.water, [0, Math.PI / 8, 0], [1.65, 0.03, 1.65]);
    for (const [lx, lz] of [[-6.6, 22.4], [-5.4, 23.6], [-6.3, 23.9]]) b.shape(cyl8, lx, 0.31, lz, C.leaf, [0, 0, 0], [0.22, 0.01, 0.22]);
    flowerBed(-4, 19.4, 3, 0.8);
    flowerBed(4, 19.4, 3, 0.8);
    flowerBed(-4, 27, 2.4, 1);
    flowerBed(5, 27.2, 3, 1);
    hedge(-21.6, 26.6, -12, 27.4);
    hedge(14, 19, 21.6, 19.8);
    tree(-8.5, 25.5, 0.9);
    tree(16.5, 25.5, 0.9);
    bench(-3, 24.6, false);
    bench(3, 24.6, false);
    lampPost(-2.6, 21, 8);
    lampPost(2.6, 26, 8);
    lampPost(-14, 27, 8);
    at(-6.6, 0.3, 23);
    at(10, 0.6, 23.5);
    at(-10.4, 1.7, 22.1);
    at(-18, 4.0, 24.8);
    at(20.5, 0, 27);

    // ── T1 : le Verger et le Moulin (Lanterne des Nombres de la colline) ──
    b.oy = T1;
    for (const [x, z] of [[-20, 33], [-20, 37], [-20, 41], [-17, 35], [-17, 39], [-9, 33], [-9, 37], [-9, 41], [-6, 35], [-6, 39], [-14, 33], [-14, 37]]) appleTree(x, z);
    for (let i = 0; i < 8; i++) b.shape(ico, -21 + rng() * 16, 0.06, 32 + rng() * 11, C.red, [0, 0, 0], [0.08, 0.08, 0.08]);
    const MX = 14, MZ = 36;
    b.collider(MX - 2, 0, MZ - 2, MX + 2, 8, MZ + 2);
    b.shape(new THREE.CylinderGeometry(0.8, 1, 1, 8), MX, 4, MZ, C.cream, [0, Math.PI / 8, 0], [2.2, 8, 2.2]);
    b.shape(new THREE.ConeGeometry(1, 1, 8), MX, 9.1, MZ, C.roofDark, [0, Math.PI / 8, 0], [2.3, 2.2, 2.3]);
    b.deco(MX - 0.5, 0, MZ - 2.08, MX + 0.5, 1.9, MZ - 2.0, C.wood);
    for (const [wy, wz] of [[3.2, MZ - 2.0], [5.6, MZ + 1.9]] as const) b.deco(MX - 0.3, wy, wz - 0.04, MX + 0.3, wy + 0.7, wz + 0.04, C.glassLit);
    b.shape(cyl8, MX, 8, MZ - 2.5, C.wood, [Math.PI / 2, 0, 0], [0.18, 1.3, 0.18]);
    // galerie en bois autour du moulin
    const G = 4.5;
    b.box(MX - 2.9, G - 0.25, MZ - 2.9, MX + 2.9, G, MZ - 2, C.wood);
    b.box(MX - 2.9, G - 0.25, MZ + 2, MX + 2.9, G, MZ + 2.9, C.wood);
    b.box(MX - 2.9, G - 0.25, MZ - 2, MX - 2, G, MZ + 2, C.wood);
    b.box(MX + 2, G - 0.25, MZ - 2, MX + 2.9, G, MZ + 2, C.wood);
    for (let a = 0; a < 16; a++) {
      const per = (a / 16) * 4;
      const side = Math.floor(per), u = per - side;
      const [px, pz] = side === 0 ? [-2.85 + u * 5.7, -2.85] : side === 1 ? [2.85, -2.85 + u * 5.7] : side === 2 ? [2.85 - u * 5.7, 2.85] : [-2.85, 2.85 - u * 5.7];
      b.deco(MX + px - 0.03, G, MZ + pz - 0.03, MX + px + 0.03, G + 0.45, MZ + pz + 0.03, C.wood);
      b.deco(MX + px - 0.15, G - 1.2, MZ + pz - 0.04, MX + px - 0.1, G - 0.25, MZ + pz + 0.04, C.wood);
    }
    // meules de foin et rebord
    hay(MX + 3.2, MZ - 5.0, MX + 4.4, MZ - 3.8, 0, 0.9);
    hay(MX + 3.2, MZ - 3.8, MX + 4.4, MZ - 2.6, 0, 1.8);
    hay(MX + 3.2, MZ - 2.6, MX + 4.4, MZ - 1.4, 0, 2.7);
    b.box(MX + 2.9, 3.3, MZ - 1.4, MX + 3.8, 3.6, MZ - 0.4, C.wood);
    b.deco(MX + 3.3, 0, MZ - 1.0, MX + 3.4, 3.3, MZ - 0.9, C.wood);
    // charrette
    b.box(MX + 4.6, 0.5, MZ + 1, MX + 6.6, 0.9, MZ + 3.2, C.woodLight);
    for (const [wx, wz] of [[MX + 4.55, MZ + 1.6], [MX + 6.65, MZ + 1.6]]) b.shape(cyl8, wx, 0.45, wz, C.wood, [0, 0, Math.PI / 2], [0.45, 0.08, 0.45]);
    b.collider(MX + 4.6, 0, MZ + 1, MX + 6.6, 0.5, MZ + 3.2);
    hay(MX + 4.8, MZ + 1.3, MX + 6.0, MZ + 2.5, 0.9, 1.7);
    lampPost(-3.6, 33, 9);
    lampPost(4, 41, 9);
    at(MX + 3.8, 0.9, MZ - 4.4);
    at(MX + 2.45, G, MZ - 2.45);
    at(-14, 0, 41.5);
    at(-20, 0, 43);
    at(MX + 5.4, 1.7, MZ + 1.9);
    signs.push({ text: 'Le Moulin', x: MX + 2.95, y: T1 + 1.8, z: MZ + 0.3, rotY: Math.PI / 2, w: 1.5, h: 0.42, color: '#ffd166', zone: 9 });
    b.oy = 0;

    // ── T2 : l'Aqueduc et le Château d'eau (Lanterne des Voyageurs de la colline) ──
    b.oy = T2;
    const AQ0 = -21, AQ1 = 16.8, AZ0 = 49, AZ1 = 50.2, AH = 3.3, AT = 4.5;
    b.box(AQ0, AH, AZ0, AQ1, AT, AZ1, STONE);
    b.deco(AQ0, AT, AZ0 + 0.35, AQ1, AT + 0.012, AZ1 - 0.35, C.water, PAT.lisse);
    b.deco(AQ0, AT, AZ0, AQ1, AT + 0.12, AZ0 + 0.1, shade(STONE, -0.1));
    b.deco(AQ0, AT, AZ1 - 0.1, AQ1, AT + 0.12, AZ1, shade(STONE, -0.1));
    const arch = new THREE.TorusGeometry(1.5, 0.22, 4, 10, Math.PI);
    for (let x = AQ0 + 0.5; x < AQ1; x += 4) {
      b.box(x - 0.5, 0, AZ0, x + 0.5, AH, AZ1, STONE);
      if (x + 4 < AQ1) {
        b.shape(arch, x + 2, AH - 1.5, AZ0 + 0.1, shade(STONE, -0.06));
        b.shape(arch, x + 2, AH - 1.5, AZ1 - 0.1, shade(STONE, -0.06));
      }
    }
    // blocs de pierre écroulés qui montent jusqu'au canal
    const blocks: [number, number, number][] = [];
    for (let i = 0; i < 4; i++) {
      const z0 = 44.4 + i * 1.2, top = 0.9 * (i + 1);
      const z1 = i === 3 ? AZ0 : z0 + 1.2;
      b.box(-21, 0, z0, -19.8, top, z1, i % 2 ? STONE : shade(STONE, -0.05));
      blocks.push([-20.4, top + T2, (z0 + z1) / 2]);
    }
    // château d'eau : pieds, passerelle, vanne, réservoir
    const WX0 = 17.4, WX1 = 20.6, WZ0 = 48, WZ1 = 51.2, WB = 5.1, WT = 7.2;
    for (const [px, pz] of [[WX0 + 0.2, WZ0 + 0.2], [WX1 - 0.2, WZ0 + 0.2], [WX0 + 0.2, WZ1 - 0.2], [WX1 - 0.2, WZ1 - 0.2]]) {
      b.shape(cyl6, px, WB / 2, pz, C.iron, [0, 0, 0], [0.14, WB, 0.14]);
      b.collider(px - 0.15, 0, pz - 0.15, px + 0.15, WB, pz + 0.15);
    }
    b.deco(WX0 + 0.15, 2.2, WZ0 + 0.15, WX1 - 0.15, 2.3, WZ0 + 0.25, C.iron);
    b.deco(WX0 + 0.15, 2.2, WZ1 - 0.25, WX1 - 0.15, 2.3, WZ1 - 0.15, C.iron);
    b.collider(WX0, WB, WZ0, WX1, WT, WZ1);
    b.shape(cyl8, (WX0 + WX1) / 2, (WB + WT) / 2, (WZ0 + WZ1) / 2, '#5f8f8a', [0, Math.PI / 8, 0], [1.72, WT - WB, 1.72], PAT.metal);
    for (const y of [WB + 0.5, WB + 1.4]) b.shape(cyl8, (WX0 + WX1) / 2, y, (WZ0 + WZ1) / 2, C.iron, [0, Math.PI / 8, 0], [1.76, 0.08, 1.76]);
    b.shape(cyl8, (WX0 + WX1) / 2, WT - 0.04, (WZ0 + WZ1) / 2, shade('#5f8f8a', -0.08), [0, Math.PI / 8, 0], [1.74, 0.08, 1.74], PAT.metal);
    const CW = WB + 0.3;
    // passerelle épaisse : le chat ne doit pas pouvoir se glisser dessous depuis le canal
    const CB = WB - 0.55;
    b.box(WX0 - 0.6, CB, WZ0 - 0.6, WX0, CW, WZ1 + 0.6, C.iron);
    b.box(WX1, CB, WZ0 - 0.6, WX1 + 0.6, CW, WZ1 + 0.6, C.iron);
    b.box(WX0, CB, WZ0 - 0.6, WX1, CW, WZ0, C.iron);
    b.box(WX0, CB, WZ1, WX1, CW, WZ1 + 0.6, C.iron);
    b.box(WX0 + 1.0, CW, WZ1, WX0 + 2.2, CW + 0.9, WZ1 + 0.6, '#8a6d4a', { pat: PAT.metal });
    b.shape(cyl8, WX0 + 1.6, CW + 1.0, WZ1 + 0.3, C.red, [Math.PI / 2, 0, 0], [0.25, 0.08, 0.25]);
    b.shape(cyl6, WX0 - 0.3, AT - 0.2, (AZ0 + AZ1) / 2, '#5f8f8a', [0, 0, Math.PI / 2], [0.18, 0.7, 0.18]);
    // potager, épouvantail, ruches
    for (let i = 0; i < 4; i++) {
      b.box(-8 + i * 4, 0, 52.5, -5.5 + i * 4, 0.3, 56.5, '#6b4a33');
      for (let z = 53; z < 56.3; z += 0.6) b.shape(ico, -6.75 + i * 4, 0.42, z, i % 2 ? C.leaf : '#9cc75a', [rng(), rng(), 0], [0.2, 0.16, 0.2]);
    }
    b.shape(cyl6, 10, 1, 54.5, C.wood, [0, 0, 0], [0.06, 2, 0.06]);
    b.deco(9.3, 1.4, 54.46, 10.7, 1.48, 54.54, C.wood);
    b.shape(ico, 10, 2.1, 54.5, '#e8d9a8', [0, 0, 0], [0.22, 0.24, 0.22]);
    b.shape(cone4, 10, 2.38, 54.5, '#d9b65a', [0, 0.4, 0], [0.4, 0.22, 0.4]);
    b.deco(9.7, 1.05, 54.4, 10.3, 1.7, 54.6, '#5b8fc9');
    for (const [hx, hz] of [[-18, 55], [-16.6, 55], [-15.2, 55]]) {
      b.box(hx - 0.4, 0, hz - 0.4, hx + 0.4, 0.75, hz + 0.4, '#f0c14b');
      b.deco(hx - 0.48, 0.75, hz - 0.48, hx + 0.48, 0.85, hz + 0.48, C.roofDark);
    }
    lampPost(-9, 47, 10);
    lampPost(8.5, 51.8, 10);
    at(-20.4, 2.7, 47.4);
    at(-6, AT, 49.6);
    at(10, AT, 49.6);
    at(WX1 + 0.3, CW, (WZ0 + WZ1) / 2);
    at(-16.6, 0.75, 55);
    at(0, 0, 57);
    signs.push({ text: 'Aqueduc', x: -2, y: T2 + 3.7, z: AZ0 - 0.02, rotY: Math.PI, w: 1.4, h: 0.4, color: '#7de0d0', zone: 10 });
    b.oy = 0;

    // ── T3 : l'Observatoire (Lanterne des Étoiles) ──
    b.oy = T3;
    house(-4, 63, 4, 71, 5, { wall: C.cream, faces: ['N', 'E', 'W'], shutters: C.blue, doors: ['N'] });
    b.deco(-4.1, 5, 62.9, 4.1, 5.4, 63.0, C.iron);
    // échafaudage sur la façade sud
    const planks: [number, number, number][] = [];
    for (let i = 0; i < 5; i++) {
      const x0 = -3.6 + i * 1.4, top = 0.9 * (i + 1);
      b.box(x0, top - 0.15, 61.8, x0 + 1.2, top, 62.9, C.woodLight);
      b.deco(x0 + 0.05, 0, 61.85, x0 + 0.12, top - 0.15, 61.92, C.iron);
      b.deco(x0 + 1.08, 0, 62.78, x0 + 1.15, top - 0.15, 62.85, C.iron);
      planks.push([x0 + 0.6, top + T3, 62.35]);
    }
    // dôme à gradins (cuivre vert-de-gris)
    const DOME = '#5f9e8f';
    const tiers: [number, number, number][] = [];
    [[2.8, 0.8], [2.2, 1.6], [1.6, 2.4], [1.0, 3.2]].forEach(([hw, rise], i) => {
      b.box(-hw, 5, 67 - hw, hw, 5 + rise, 67 + hw, i % 2 ? DOME : shade(DOME, 0.05), { pat: PAT.metal });
      tiers.push([hw - 0.3, 5 + rise + T3, 67 - hw + 0.3]);
    });
    // lunette astronomique
    b.shape(cyl8, 0.6, 7.4, 64.2, C.iron, [-0.75, 0, 0], [0.32, 3.6, 0.32]);
    b.shape(cyl8, 0.6, 8.75, 62.9, '#c9a227', [-0.75, 0, 0], [0.38, 0.3, 0.38]);
    // terrasse : garde-corps décoratif
    for (let x = -3.9; x <= 3.9; x += 0.65) {
      b.deco(x - 0.03, 5, 70.88, x + 0.03, 5.45, 70.94, C.iron);
      b.deco(-3.94, 5, 63 + (x + 3.9), -3.88, 5.45, 63.06 + (x + 3.9), C.iron);
    }
    b.deco(-4, 5.42, 70.86, 4, 5.48, 70.96, C.iron);
    // cadran solaire, cyprès, bancs
    b.shape(cyl8, -10, 0.45, 66, STONE, [0, 0, 0], [0.5, 0.9, 0.5]);
    b.collider(-10.45, 0, 65.55, -9.55, 0.9, 66.45);
    b.shape(cone4, -10, 1.1, 66, C.iron, [0, 0.6, 0], [0.05, 0.4, 0.3]);
    for (const [cx, cz] of [[-18, 62], [-18, 66], [-18, 70], [18, 66], [18, 70], [-8, 72.5], [8, 72.5]]) cypress(cx, cz, 3 + rng());
    bench(-10, 63, true);
    bench(9, 68, false);
    lampPost(-6, 61.5, 11);
    lampPost(7, 64, 11);
    at(-10, 0.9, 66);
    at(-3, 0.9, 62.35);
    at(3.4, 5, 70.4);
    at(-2.5, 5.8, 64.5);
    at(19, 0, 72.5);
    signs.push({ text: 'Observatoire', x: 0, y: T3 + 2.2, z: 62.98, rotY: Math.PI, w: 1.8, h: 0.44, color: '#c6a8ff', zone: 11 });
    b.oy = 0;

    const lanterns: LanternDef[] = [
      { id: 'l9', subject: 'francais', title: 'Lanterne de la Serre', x: -13, y: 4, z: 24.4, opens: 'fog9' },
      { id: 'l10', subject: 'maths', title: 'Lanterne du Moulin', x: MX, y: T1 + G, z: MZ + 2.45, opens: 'fog10' },
      { id: 'l11', subject: 'anglais', title: 'Lanterne du Château d\'eau', x: 19, y: T2 + WT, z: 49.6, opens: 'fog11' },
      { id: 'l12', subject: 'mixte', title: 'Lanterne des Étoiles', x: 0, y: T3 + 8.2, z: 67, opens: 'fog12' },
    ];
    hints.push(
      { id: 'h-porte', x: 0, y: 0, z: 10.5, r: 2.6, text: 'La Porte des Jardins est ouverte ! Une colline fleurie se cache derrière la ville.', needLit: 'l8', needUnlit: 'l9' },
      { id: 'h-serre', x: -9, y: 0, z: 21, r: 2.8, text: 'La table, les caisses, les jardinières… et hop, sur le toit de la serre !', needUnlit: 'l9' },
      { id: 'h-fog9', x: 0, y: 0, z: 28.2, r: 2.4, text: 'La brume bloque l\'escalier du verger. La lanterne de la serre pourrait la chasser.', needUnlit: 'l9' },
      { id: 'h-moulin', x: 14, y: T1, z: 31.5, r: 3, text: 'Le moulin ! Les meules de foin font un escalier jusqu\'à sa galerie.', needLit: 'l9', needUnlit: 'l10' },
      { id: 'h-aqueduc', x: -14, y: T2, z: 48.8, r: 2.6, text: 'Ces vieilles pierres montent jusqu\'au canal de l\'aqueduc. Suis l\'eau jusqu\'au château d\'eau !', needLit: 'l10', needUnlit: 'l11' },
      { id: 'h-obs', x: 14, y: T3, z: 62.8, r: 2.6, text: 'L\'Observatoire ! L\'échafaudage, puis les marches du dôme… La dernière lanterne est tout en haut.', needLit: 'l11', needUnlit: 'l12' },
    );
    return {
      lanterns,
      fogs: [{ id: 'fog8', x0: -2.2, x1: 2.2, z0: 12.5, z1: 13.1 }, ...fogs],
      hints,
      signs: [...signs, { text: 'Porte des Jardins', x: 0, y: 3.45, z: 11.96, rotY: Math.PI, w: 2.0, h: 0.42, color: '#2f5fa8', zone: -1 }],
      croquettes: croq,
      accessories: [{ id: 'paille', x: -21, y: T1 + 0.25, z: 43.2 }],
      puddles: [{ x: 0.5, z: 16, rx: 0.8, rz: 0.6 }],
      paths: { colline1: steps1, colline2: steps2, colline3: steps3, blocs: blocks, echafaudage: planks, dome: tiers },
      windmills: [{ x: MX, y: T1 + 8, z: MZ - 3.1 }],
    };
  }

  // ═════════════ ZONE 4 : le Quartier des Canaux (à l'ouest de la ville) ═════════════
  function buildCanaux() {
    const fogs: FogDef[] = [];
    const hints: Hint[] = [];
    const signs: SignDef[] = [];
    const croq: number[][] = [];
    const at = (x: number, y: number, z: number) => croq.push([x, y, z]);
    const STONE = '#b9ab92', WATER_Y = -0.9;
    const CX0 = -40, CX1 = -36; // le canal

    // ── Le canal ──
    b.box(CX0, -2, -28, CX1, -1.6, 18, '#3b5a5e');
    b.deco(CX0, WATER_Y - 0.05, -28, CX1, WATER_Y, 18, C.water, PAT.lisse);
    b.deco(CX0 - 0.02, -1.6, -28, CX0, 0, 18, shade(STONE, -0.15));
    b.deco(CX1, -1.6, -28, CX1 + 0.02, 0, 18, shade(STONE, -0.15));
    b.deco(CX0 - 0.35, 0, -27.85, CX0, 0.02, 18, STONE);
    b.deco(CX1, 0, -27.85, CX1 + 0.35, 0.02, 18, STONE);
    b.deco(CX0, -1.6, 17.9, CX1, 0, 18, shade(STONE, -0.2));
    for (let z = -26; z < 17; z += 3.1) b.shape(cyl8, CX0 + 0.5 + rng() * 3, WATER_Y + 0.01, z + rng(), C.leaf, [0, 0, 0], [0.22, 0.01, 0.22]);
    // canards
    for (const [dx, dz, ry] of [[-38.6, -11, 0.5], [-37.9, -10.2, 2.4], [-38.2, 4, 1.2]]) {
      b.shape(ico, dx, WATER_Y + 0.08, dz, C.white, [0, ry, 0], [0.16, 0.1, 0.22]);
      b.shape(ico, dx + Math.sin(ry) * 0.16, WATER_Y + 0.22, dz + Math.cos(ry) * 0.16, '#3f7a4a', [0, 0, 0], [0.07, 0.07, 0.07]);
    }
    // garde-corps de la falaise (le mur invisible existe déjà)
    b.box(-60, 0, -28, -22, 0.7, -27.85, C.iron);
    for (let x = -59.5; x < -22; x += 1.5) b.deco(x - 0.06, 0, -28, x + 0.06, 0.75, -27.85, C.iron);
    // rue pavée depuis la porte
    b.deco(-36, 0, -7.6, -16, 0.012, -6.2, C.cobbleDark);
    b.deco(-60, 0, -7.6, -40, 0.012, -6.2, C.cobbleDark);

    // ── Pont principal (bloqué par la brume tant que le marché est éteint) ──
    b.box(CX0 - 0.2, -0.35, -8.2, CX1 + 0.2, 0, -5.6, STONE);
    b.shape(new THREE.TorusGeometry(1.6, 0.2, 4, 10, Math.PI), -38, -1.6, -8.25, shade(STONE, -0.08));
    b.shape(new THREE.TorusGeometry(1.6, 0.2, 4, 10, Math.PI), -38, -1.6, -5.55, shade(STONE, -0.08));
    b.box(CX0 - 0.2, 0, -8.2, CX1 + 0.2, 0.55, -8.0, STONE);
    b.box(CX0 - 0.2, 0, -5.8, CX1 + 0.2, 0.55, -5.6, STONE);
    fogs.push({ id: 'fog13', x0: -35.4, x1: -34.8, z0: -8.4, z1: -5.4 });

    // ── Rive est : la place du Marché ──
    // Marché couvert (Lanterne des Mots du canal)
    house(-34, 2, -24, 14, 5.0, { wall: '#9a6b55', faces: ['S', 'E', 'W'], doors: ['S', 'W'], shutters: C.teal, lit: 0.5 });
    b.shape(makePrism(4.2, 1.4, 6.4), -29, 5.0, 11, '#a9d3dc', [0, 0, 0], [1, 1, 1], PAT.lisse);
    b.collider(-31, 5.0, 8, -27, 6.2, 14);
    for (const x of [-32.5, -25.5]) b.shape(cyl6, x, 5.4, 13.2, C.iron, [0, 0, 0], [0.1, 0.8, 0.1]);
    // parcours : caisse → caisses → auvent → balcon → climatiseur → toit
    crate(-25.4, 1.0, 0, 1, 0.9);
    crate(-26.8, 1.0, 0, 1, 0.9);
    crate(-26.8, 1.0, 0.9, 1, 0.9);
    awning(-28.6, 0.9, -27.4, 2.0, 2.7, false, C.red, C.white);
    b.deco(-28.55, 0, 0.92, -28.5, 2.55, 0.97, C.iron);
    b.deco(-27.5, 0, 0.92, -27.45, 2.55, 0.97, C.iron);
    b.box(-30.2, 3.45, 1.0, -29.0, 3.6, 2.0, C.trim);
    b.deco(-30.2, 3.6, 0.98, -29.0, 3.95, 1.02, C.iron);
    acUnit(-31.8, 1.1, -30.6, 2.0, 4.05);
    // étals, terrasse de café, fleurs
    fishStall(-32, -2, C.teal);
    fishStall(-26, -3.5, C.red);
    for (const [tx, tz] of [[-30, -14], [-27, -15.5], [-31, -18], [-26.5, -19]]) {
      b.shape(cyl8, tx, 0.36, tz, C.iron, [0, 0, 0], [0.05, 0.72, 0.05]);
      b.shape(cyl8, tx, 0.74, tz, C.white, [0, 0, 0], [0.45, 0.04, 0.45]);
      b.collider(tx - 0.45, 0, tz - 0.45, tx + 0.45, 0.76, tz + 0.45);
    }
    b.shape(cyl8, -28.5, 2.1, -16.6, C.red, [0, 0, 0], [0.06, 4.2, 0.06]);
    b.shape(new THREE.ConeGeometry(1, 1, 8), -28.5, 3.9, -16.6, C.red, [0, 0, 0], [2.0, 0.7, 2.0]);
    flowerBed(-34.6, -12, 1.2, 3);
    flowerBed(-34.6, 8, 1.2, 4);
    tree(-24.5, -24, 1);
    tree(-33.5, -25, 0.9);
    bench(-34.3, -20, false);
    lampPost(-35.2, -2.5, 12);
    lampPost(-35.2, -15, 12);
    lampPost(-23, 16, 12);
    stringLights([-34, 4.6, 1.9], [-22, 6.5, -4]);
    at(-26.3, 1.8, 1.5);
    at(-29.6, 3.6, 1.5);
    at(-31, 0.76, -18);
    at(-23, 0, 10);
    at(-35, 0, 16.5);
    signs.push({ text: 'Marché couvert', x: -26, y: 3.6, z: 1.96, rotY: Math.PI, w: 2.2, h: 0.46, color: '#ffd166', zone: 12 });

    // ── Rive ouest, sud : l'Écluse et la maison de l'éclusier (Lanterne des Nombres) ──
    house(-48, -20, -42, -14, 4.5, { wall: C.sage, faces: ['N', 'E', 'S'], doors: ['E'], shutters: C.white });
    chimney(-47, -19, 4.5);
    crate(-43.2, -14, 0, 1, 0.9);
    crate(-44.6, -14, 0, 1, 0.9);
    crate(-44.6, -14, 0.9, 1, 0.9);
    b.box(-46.0, 2.55, -14, -45.0, 2.7, -12.9, C.woodLight);
    b.deco(-45.55, 0, -13.0, -45.45, 2.55, -12.9, C.wood);
    b.box(-47.6, 3.45, -14, -46.4, 3.6, -12.9, C.trim);
    b.deco(-47.6, 3.6, -12.92, -46.4, 3.95, -12.88, C.iron);
    // portes de l'écluse, ouvertes le long des murs (décor)
    for (const z of [-21, -13]) {
      b.deco(CX0, WATER_Y - 0.6, z, CX0 + 1.6, 0.25, z + 0.25, C.wood);
      b.deco(CX1 - 1.6, WATER_Y - 0.6, z, CX1, 0.25, z + 0.25, C.wood);
      b.deco(CX0 - 0.6, 0, z - 0.1, CX0 - 0.3, 1.2, z + 0.35, C.iron);
      b.deco(CX1 + 0.3, 0, z - 0.1, CX1 + 0.6, 1.2, z + 0.35, C.iron);
    }
    // roue à aubes contre la maison
    const wheel = new THREE.TorusGeometry(1.5, 0.09, 4, 16);
    b.shape(wheel, -41.4, 1.2, -17, C.wood, [0, Math.PI / 2, 0]);
    b.shape(wheel, -41.0, 1.2, -17, C.wood, [0, Math.PI / 2, 0]);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      b.deco(-41.45, 1.2 + Math.sin(a) * 1.45 - 0.1, -17 + Math.cos(a) * 1.45 - 0.3, -40.95, 1.2 + Math.sin(a) * 1.45 + 0.1, -17 + Math.cos(a) * 1.45 + 0.3, C.woodLight);
    }
    b.collider(-41.6, 0, -18.6, -40.8, 2.8, -15.4);
    barrel(-49.5, -12);
    barrel(-50.4, -12.6);
    crate(-58, -26, 0, 1.2, 1.0);
    tree(-55, -20, 1);
    tree(-57, -10, 0.9);
    bench(-52, -26.6, true);
    lampPost(-41, -10, 13);
    lampPost(-50, -22, 13);
    at(-44.1, 1.8, -13.5);
    at(-49.95, 0.9, -12.3);
    at(-58, 0, -18);
    at(-41.2, 2.8, -17);
    signs.push({ text: 'Écluse', x: -41.96, y: 3.2, z: -15.2, rotY: Math.PI / 2, w: 1.2, h: 0.4, color: '#9bf0a8', zone: 13 });
    fogs.push({ id: 'fog14', x0: -60, x1: -40, z0: -4.6, z1: -4.0 });

    // ── Rive ouest, nord : les toits jusqu'à la Bibliothèque (Lanterne des Voyageurs) ──
    crate(-53.0, -2.2, 0, 1, 0.9);
    crate(-54.2, -2.2, 0, 1, 0.9);
    crate(-54.2, -2.2, 0.9, 1, 0.9);
    house(-56, -1.0, -52, 2.0, 2.6, { wall: C.rose, faces: ['S', 'E'], shutters: C.white });
    house(-56, 2.6, -52, 5.6, 4.2, { wall: C.cream, faces: ['E'], shutters: C.blue });
    house(-56, 6.2, -52, 9.2, 5.8, { wall: C.ochre, faces: ['E'], shutters: C.teal });
    house(-60, 9.8, -52, 17, 7.4, { wall: '#7d8fb3', faces: ['S', 'E'], doors: ['E'], lit: 0.6 });
    b.deco(-60.1, 7.2, 9.7, -51.9, 7.5, 17.1, C.trim);
    for (const [cx, cz] of [[-58.5, 15.5], [-53.5, 15.5]]) b.shape(cone4, cx, 8.2, cz, C.roofDark, [0, Math.PI / 4, 0], [0.9, 1.6, 0.9]);
    chimney(-55, 0, 2.6);
    acUnit(-52, 3.2, -51.55, 4.2, 2.2, false);
    laundry([-56, 3.6, 2.3], [-52, 3.9, 2.3]);
    lampPost(-50.5, -1, 14);
    lampPost(-58.5, 7, 14);
    at(-54, 2.6, 0.5);
    at(-54, 4.2, 4.1);
    at(-53, 5.8, 8);
    at(-58.6, 0, 0);
    signs.push({ text: 'Bibliothèque', x: -56, y: 6.6, z: 9.76, rotY: Math.PI, w: 1.9, h: 0.44, color: '#c6a8ff', zone: 14 });

    // ── La Tour d'amarrage et sa montgolfière (Lanterne des Étoiles filantes) ──
    const TX = -45.5, TZ = 12, TH = 9.0;
    const QW = '#a99a82';
    const wallPieces: [number, number, number, number][] = [[-50, 6, -46.5, 6.4], [-44.5, 6, -41, 6.4], [-50, 6.4, -49.6, 17.5], [-41.4, 6.4, -41, 17.5], [-49.6, 17.1, -41.4, 17.5]];
    for (const [x0, z0, x1, z1] of wallPieces) {
      b.box(x0, 0, z0, x1, 2.6, z1, QW);
      b.deco(x0 - 0.04, 2.6, z0 - 0.04, x1 + 0.04, 2.72, z1 + 0.04, shade(QW, -0.12));
      b.collider(x0, 2.6, z0, x1, 40, z1, { cam: false });
    }
    fogs.push({ id: 'fog15', x0: -46.5, x1: -44.5, z0: 5.7, z1: 6.7 });
    b.collider(TX - 1.6, 0, TZ - 1.6, TX + 1.6, TH, TZ + 1.6);
    b.deco(TX - 1.6, 0, TZ - 1.6, TX + 1.6, TH, TZ + 1.6, C.woodLight);
    for (const [px, pz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) b.deco(TX + px - 0.12, 0, TZ + pz - 0.12, TX + px + 0.12, TH, TZ + pz + 0.12, C.wood);
    for (let y = 1.5; y < TH; y += 2.2) b.deco(TX - 1.64, y, TZ - 1.64, TX + 1.64, y + 0.12, TZ + 1.64, C.wood);
    const RING = 2.05, LAP = 8 * RING, N_ST = 32, S_STEP = LAP / 20;
    const spiral: [number, number, number][] = [];
    for (let i = 0; i < N_ST; i++) {
      const sp = (i * S_STEP) % LAP;
      const side = Math.min(3, Math.floor(sp / (2 * RING) + 1e-6));
      const u = sp - side * 2 * RING - RING;
      const [lx, lz] = side === 0 ? [u, RING] : side === 1 ? [RING, -u] : side === 2 ? [-u, -RING] : [-RING, u];
      const top = (TH * (i + 1)) / N_ST;
      const x = TX + lx, z = TZ + lz;
      b.box(x - 0.45, top - 0.3, z - 0.45, x + 0.45, top, z + 0.45, i % 2 ? C.woodLight : C.wood);
      if (top > 0.8) b.deco(x - 0.06, top - 0.65, z - 0.06, x + 0.06, top - 0.3, z + 0.06, C.iron);
      spiral.push([x, top, z]);
    }
    // nacelle en osier posée sur la tour, et le ballon au-dessus
    const WICKER = '#b8864e';
    b.deco(TX - 1.3, TH, TZ - 1.3, TX + 1.3, TH + 0.55, TZ - 1.2, WICKER);
    b.deco(TX - 1.3, TH, TZ + 1.2, TX + 1.3, TH + 0.55, TZ + 1.3, WICKER);
    b.deco(TX - 1.3, TH, TZ - 1.2, TX - 1.2, TH + 0.55, TZ - 0.3, WICKER);
    b.deco(TX + 1.2, TH, TZ - 1.2, TX + 1.3, TH + 0.55, TZ + 1.2, WICKER);
    const BY = TH + 7.6;
    const gores = ['#e85d4a', '#f2c14e'];
    for (let k = 0; k < 10; k++) {
      b.shape(new THREE.SphereGeometry(1, 4, 12, (k / 10) * Math.PI * 2, Math.PI / 5), TX, BY, TZ, gores[k % 2], [0, 0, 0], [3.0, 3.6, 3.0]);
    }
    b.shape(new THREE.TorusGeometry(1.0, 0.12, 4, 12), TX, BY - 3.45, TZ, C.wood, [Math.PI / 2, 0, 0]);
    for (const [px, pz] of [[-1.25, -1.25], [1.25, -1.25], [-1.25, 1.25], [1.25, 1.25]]) {
      const top: [number, number, number] = [TX + px * 0.8, BY - 3.45, TZ + pz * 0.8];
      cable([TX + px, TH + 0.55, TZ + pz], top, 0.02, '#5a4632', 0.015);
    }
    cable([TX + 1.6, TH - 0.2, TZ], [-41.2, 2.6, TZ], 0.8, '#5a4632', 0.02);
    lampPost(-48.8, 7.5, 15);
    lampPost(-42.2, 16, 15);
    at(...spiral[9]);
    at(...spiral[22]);
    at(-42.5, 0, 8);
    signs.push({ text: 'Tour d\'amarrage', x: -48.3, y: 1.7, z: 5.96, rotY: Math.PI, w: 2.0, h: 0.42, color: '#ff9f6e', zone: 15 });

    const lanterns: LanternDef[] = [
      { id: 'l13', subject: 'francais', title: 'Lanterne du Marché couvert', x: -29, y: 5.0, z: 5, opens: 'fog13' },
      { id: 'l14', subject: 'maths', title: 'Lanterne de l\'Écluse', x: -45, y: 4.5, z: -17, opens: 'fog14' },
      { id: 'l15', subject: 'anglais', title: 'Lanterne de la Bibliothèque', x: -56, y: 7.4, z: 13.4, opens: 'fog15' },
      { id: 'l16', subject: 'mixte', title: 'Lanterne de la Montgolfière', x: TX, y: TH, z: TZ, opens: null },
    ];
    hints.push(
      { id: 'h-canal', x: -19, y: 0, z: -6.9, r: 2.6, text: 'La Porte du Canal est ouverte ! Un quartier de canaux se cachait à l\'ouest de la ville.', needLit: 'l12', needUnlit: 'l13' },
      { id: 'h-marche', x: -27, y: 0, z: -1, r: 3, text: 'Le Marché couvert ! Des caisses, un auvent, un balcon… jusqu\'au toit.', needUnlit: 'l13' },
      { id: 'h-fog13', x: -33.6, y: 0, z: -6.9, r: 2.2, text: 'La brume bloque le pont. La lanterne du marché pourrait la chasser.', needUnlit: 'l13' },
      { id: 'h-ecluse', x: -43, y: 0, z: -10.5, r: 3, text: 'La maison de l\'éclusier : caisses, planche, balcon… et hop, sur le toit !', needLit: 'l13', needUnlit: 'l14' },
      { id: 'h-toits', x: -50, y: 0, z: -3, r: 3, text: 'Les toits montent comme un escalier géant jusqu\'à la Bibliothèque. Saute de toit en toit !', needLit: 'l14', needUnlit: 'l15' },
      { id: 'h-tour', x: -45.5, y: 0, z: 4.5, r: 2.8, text: 'La Tour d\'amarrage ! Son escalier tourne jusqu\'à la nacelle de la montgolfière.', needLit: 'l15', needUnlit: 'l16' },
    );
    return {
      lanterns,
      fogs: [{ id: 'fog12', x0: -16.6, x1: -16.0, z0: -8.2, z1: -5.6 }, ...fogs],
      hints,
      signs: [...signs, { text: 'Porte du Canal', x: -15.96, y: 3.3, z: -6.9, rotY: Math.PI / 2, w: 2.0, h: 0.42, color: '#2f5fa8', zone: -1 }],
      croquettes: croq,
      accessories: [{ id: 'foulard', x: -59, y: 0, z: -26.8 }],
      puddles: [{ x: -30, z: -9, rx: 0.9, rz: 0.6 }, { x: -48, z: -6.5, rx: 0.7, rz: 0.5 }],
      paths: { tour: spiral },
    };
  }

  // ───────────── Sol, falaise, mer ─────────────
  // (le sol est découpé pour laisser passer le canal du quartier ouest)
  b.box(-80, -1, -28, -40, 0, 18, C.cobble);
  b.box(-36, -1, -28, 80, 0, 18, C.cobble);
  b.box(-80, -1, 18, 80, 0, 60, C.cobble);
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
  row('z', -22, -16, -27.6, -8.2, 'E', walls);
  row('z', -22, -16, -5.6, 18, 'E', walls);
  // Porte du Canal : passage sous une maison-pont, vers le quartier ouest
  b.box(-22, 3.0, -8.2, -16, 7.4, -5.6, C.ochre);
  b.deco(-22.1, 2.8, -8.3, -15.9, 3.0, -5.5, C.trim);
  b.shape(makePrism(3.2, 1.3, 6.4), -19, 7.4, -6.9, C.roof, [0, 0, 0]);
  for (const xf of [-22.05, -15.95]) b.deco(xf - 0.03, 4.4, -7.2, xf + 0.03, 5.3, -6.6, C.glassLit);
  // Bords du quartier des Canaux
  row('z', -66, -60, -27.6, 18, 'E', walls);
  row('x', 18, 24, -60, -23, 'N', walls);
  row('z', 16, 22, -27.6, 18, 'W', walls);
  row('x', 12, 18, -16, -2.2, 'N', walls);
  row('x', 12, 18, 2.2, 16, 'N', walls);
  // Porte des Jardins : passage voûté sous une maison-pont
  b.box(-2.2, 3.2, 12, 2.2, 7.6, 18, C.cream);
  b.deco(-2.3, 3.0, 11.9, 2.3, 3.2, 18.1, C.trim);
  b.shape(makePrism(6.6, 1.5, 4.8), 0, 7.6, 15, C.roof, [0, Math.PI / 2, 0]);
  for (const zf of [11.95, 18.05]) b.shape(new THREE.TorusGeometry(2.0, 0.16, 4, 12, Math.PI), 0, 1.2, zf, C.trim);
  for (const zf of [11.9, 18.06]) b.deco(-0.3, 4.6, zf, 0.3, 5.5, zf + 0.04, C.glassLit);

  // Ville lointaine (décor seul, pour l'horizon)
  for (let i = 0; i < 70; i++) {
    const side = i % 3;
    let x: number, z: number;
    if (side === 0) { x = -68 - rng() * 30; z = -26 + rng() * 80; }
    else if (side === 1) { x = 26 + rng() * 40; z = -26 + rng() * 80; }
    else { x = -50 + rng() * 100; z = 96 + rng() * 30; }
    const w = 3 + rng() * 4, d = 3 + rng() * 4, h = 5 + rng() * 9;
    if (side === 0) x = Math.min(x, -31 - w);
    // derrière la colline, les maisons montent avec le terrain
    const y0 = side === 2 ? 10 : z > 18 ? Math.min(9, (z - 18) * 0.25) : 0;
    b.deco(x, y0 - 2, z, x + w, y0 + h, z + d, walls[Math.floor(rng() * walls.length)]);
    b.shape(makePrism(w + 0.4, 1.4, d + 0.4), x + w / 2, y0 + h, z + d / 2, C.roof, [0, Math.PI / 2, 0]);
  }
  // Collines au loin
  for (let i = 0; i < 9; i++) b.shape(ico, -90 + i * 22, 4, 140 + rng() * 15, C.far, [0, rng() * 3, 0], [22, 22 + rng() * 12, 14]);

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
  const hill = buildColline();
  const canal = buildCanaux();

  // Murs de brume (retirés quand la lanterne correspondante est rallumée)
  const fogs: FogDef[] = [
    { id: 'fog1', x0: -16, x1: 16, z0: -7.2, z1: -6.6 },
    { id: 'fog2', x0: -16, x1: 16, z0: -17.6, z1: -17.0 },
    { id: 'fog3', x0: -3.7, x1: 3.7, z0: -25.7, z1: -18.3 },
    ...port.fogs,
    ...hill.fogs,
    ...canal.fogs,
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
      ...hill.lanterns,
      ...canal.lanterns,
    ],
    croquettes: [
      [0.95, 0.5, 0.95], [0, 1.41, 0], [-4.2, 0.8, 3], [-4.4, 2.5, -0.3], [-4.5, 3.4, -3.5], [-6, 4.4, 4.5],
      [-14, 0, 0], [-14, 0, -5], [4.5, 1.8, -2.8], [8, 3.0, -1], [13.4, 0, 0.4], [14.5, 0, -3.4], [8, 0, 2.4],
      [2, 0, 7], [-2.5, 0, -5.4], [-6.4, 0.9, -9.5], [-6.45, 2.6, -12.6], [-14.5, 3.2, -9], [3, 0, -10.5],
      [4.5, 2.2, -12.5], [0, 0, -15.8], [L[3].x, L[3].top, L[3].z], [L[8].x, L[8].top, L[8].z], [6.5, 0, -26.6], [1.3, 11.7, -20.7], [6.62, 3.3, -24.5], [11, 4.0, -20.5],
      ...port.croquettes,
      ...hill.croquettes,
      ...canal.croquettes,
    ].map(([x, y, z], i) => ({ id: `c${i + 1}`, x, y: y + 0.32, z })),
    accessories: [
      { id: 'echarpe', x: 14, y: 0.25, z: -1.5 },
      { id: 'casquette', x: 10.4, y: 3.0, z: -4.6 },
      { id: 'noeud', x: -10.6, y: 0, z: -26.8 },
      ...port.accessories,
      ...hill.accessories,
      ...canal.accessories,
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
      ...hill.hints,
      ...canal.hints,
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
      ...hill.signs,
      ...canal.signs,
    ],
    puddles: [
      { x: 1.2, z: 4.2, rx: 0.9, rz: 0.6 }, { x: -1.8, z: -3.8, rx: 0.7, rz: 1.1 }, { x: 2.5, z: -8.2, rx: 1.2, rz: 0.7 },
      { x: -2.4, z: -13.6, rx: 0.8, rz: 0.6 }, { x: 4.2, z: -23.6, rx: 1.0, rz: 0.8 }, { x: -6.5, z: 2.6, rx: 0.6, rz: 0.9 },
      ...port.puddles,
      ...hill.puddles,
      ...canal.puddles,
    ],
    paths: { escalier: port.steps, phare: port.spiral, ...hill.paths, ...canal.paths },
    windmills: hill.windmills,
  };
}
