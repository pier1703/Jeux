// Zone 1 : le Vieux Port de Lumibrume (Place de la Fontaine → Cour des Horlogers → Tour de l'Horloge).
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
export interface FogDef { id: string; x0: number; x1: number; z0: number; z1: number }
/** Enseigne lumineuse (s'allume quand la lanterne de sa zone est rallumée ; zone -1 = plaque toujours visible). */
export interface SignDef { text: string; x: number; y: number; z: number; rotY: number; w: number; h: number; color: string; zone: number }
export interface Puddle { x: number; z: number; rx: number; rz: number }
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
  const cone5 = new THREE.ConeGeometry(1, 1, 5);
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
    lamps.push({ zone, x, y: 2.7, z });
  }

  function chimney(x: number, z: number, y: number) {
    b.box(x - 0.3, y, z - 0.3, x + 0.3, y + 1.0, z + 0.3, C.brick);
    b.deco(x - 0.36, y + 0.95, z - 0.36, x + 0.36, y + 1.1, z + 0.36, C.iron);
  }

  // ───────────── Sol, falaise, mer ─────────────
  b.box(-80, -1, -28, 80, 0, 60, C.cobble);
  b.deco(-80, -14, -28.6, 80, 0, -28, C.cliff);
  b.deco(-400, -12.2, -700, 400, -12, -28.6, C.sea);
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
  b.box(-16, 0, -28, 16, 0.7, -27.85, C.iron);
  for (let x = -15.5; x < 16; x += 1.5) b.deco(x - 0.06, 0, -28, x + 0.06, 0.75, -27.85, C.iron);
  b.collider(-16, 0, -28.6, 16, 40, -27.85, { cam: false });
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

  // Phare lointain (révélé à la fin)
  b.shape(cyl8, 46, -12 + 12, -170, C.white, [0, 0, 0], [3, 24, 3]);
  b.shape(cyl8, 46, 2, -170, C.red, [0, 0, 0], [3.05, 4, 3.05]);
  b.shape(cyl8, 46, -6, -170, C.red, [0, 0, 0], [3.05, 4, 3.05]);
  b.shape(cone5, 46, 15, -170, C.roof, [0, 0, 0], [3.4, 3, 3.4]);
  b.shape(ico, 46, -14, -170, C.cliff, [0, 0, 0], [14, 6, 12]);

  // Murs de brume (retirés quand la lanterne correspondante est rallumée)
  const fogs: FogDef[] = [
    { id: 'fog1', x0: -16, x1: 16, z0: -7.2, z1: -6.6 },
    { id: 'fog2', x0: -16, x1: 16, z0: -17.6, z1: -17.0 },
    { id: 'fog3', x0: -3.7, x1: 3.7, z0: -25.7, z1: -18.3 },
  ];
  for (const f of fogs) b.collider(f.x0, 0, f.z0, f.x1, 40, f.z1, { cam: false, tag: f.id });

  const L = ledges;
  return {
    spawn: { x: 0, y: 0, z: 6, yaw: 0 },
    lanterns: [
      { id: 'l1', subject: 'francais', title: 'Lanterne des Mots', x: -9, y: 4.4, z: 0, opens: 'fog1' },
      { id: 'l2', subject: 'maths', title: 'Lanterne des Nombres', x: -11.5, y: 3.2, z: -12.5, opens: 'fog2' },
      { id: 'l3', subject: 'anglais', title: 'Lanterne des Voyageurs', x: 10.5, y: 4.0, z: -23, opens: 'fog3' },
      { id: 'l4', subject: 'mixte', title: 'Grande Lanterne de l\'Horloge', x: 0, y: 11.7, z: -22, opens: null },
    ],
    croquettes: [
      [0.95, 0.5, 0.95], [0, 1.41, 0], [-4.2, 0.8, 3], [-4.4, 2.5, -0.3], [-4.5, 3.4, -3.5], [-6, 4.4, 4.5],
      [-14, 0, 0], [-14, 0, -5], [4.5, 1.8, -2.8], [8, 3.0, -1], [13.4, 0, 0.4], [14.5, 0, -3.4], [8, 0, 2.4],
      [2, 0, 7], [-2.5, 0, -5.4], [-6.4, 0.9, -9.5], [-6.45, 2.6, -12.6], [-14.5, 3.2, -9], [3, 0, -10.5],
      [4.5, 2.2, -12.5], [0, 0, -15.8], [L[3].x, L[3].top, L[3].z], [L[8].x, L[8].top, L[8].z], [6.5, 0, -26.6], [1.3, 11.7, -20.7], [6.62, 3.3, -24.5], [11, 4.0, -20.5],
    ].map(([x, y, z], i) => ({ id: `c${i + 1}`, x, y: y + 0.32, z })),
    accessories: [
      { id: 'echarpe', x: 14, y: 0.25, z: -1.5 },
      { id: 'casquette', x: 10.4, y: 3.0, z: -4.6 },
      { id: 'noeud', x: -10.6, y: 0, z: -26.8 },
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
    ],
    puddles: [
      { x: 1.2, z: 4.2, rx: 0.9, rz: 0.6 }, { x: -1.8, z: -3.8, rx: 0.7, rz: 1.1 }, { x: 2.5, z: -8.2, rx: 1.2, rz: 0.7 },
      { x: -2.4, z: -13.6, rx: 0.8, rz: 0.6 }, { x: 4.2, z: -23.6, rx: 1.0, rz: 0.8 }, { x: -6.5, z: 2.6, rx: 0.6, rz: 0.9 },
    ],
  };
}
