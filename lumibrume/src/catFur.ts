// Textures procédurales du pelage (aucune image externe) : rayures tigrées, ventre clair,
// poils fins, yeux à pupille fendue. Tout est peint pixel par pixel dans des canvas.
import * as THREE from 'three';

export interface CoatColors {
  body: string;
  dark: string;
  light: string;
  eye: string;
  /** Intensité des rayures (0 = uni). */
  stripes: number;
  nose: string;
}

type RGB = [number, number, number];

const toRGB = (hex: string): RGB => {
  const c = new THREE.Color(hex);
  return [c.r * 255, c.g * 255, c.b * 255];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

/** Bruit de valeur 2D, répétable sur x avec la période px. */
function vnoise(x: number, y: number, seed: number, px = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const w = (i: number) => (px ? ((i % px) + px) % px : i);
  const a = hash(w(xi), yi, seed);
  const b = hash(w(xi + 1), yi, seed);
  const c = hash(w(xi), yi + 1, seed);
  const d = hash(w(xi + 1), yi + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function paint(w: number, h: number, fn: (u: number, v: number) => RGB): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const v = 1 - (y + 0.5) / h; // flipY : la ligne du haut correspond à v = 1
    for (let x = 0; x < w; x++) {
      const c = fn((x + 0.5) / w, v);
      const i = (y * w + x) * 4;
      img.data[i] = c[0];
      img.data[i + 1] = c[1];
      img.data[i + 2] = c[2];
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Poils : petites mèches allongées dans le sens de v, valeur autour de 1. */
const strands = (u: number, v: number, du: number, dv: number, seed: number) =>
  0.93 + 0.08 * vnoise(u * du, v * dv, seed, du) + 0.04 * vnoise(u * du * 2.3, v * dv * 2.1, seed + 7, Math.round(du * 2.3));

/** Corps : u fait le tour (0 = ventre, 0,5 = dos), v va de la croupe (0) au cou (1). */
export function bodyTexture(c: CoatColors): THREE.CanvasTexture {
  const body = toRGB(c.body);
  const dark = toRGB(c.dark);
  const light = toRGB(c.light);
  return paint(512, 256, (u, v) => {
    const top = (1 - Math.cos(u * Math.PI * 2)) / 2;
    const n = vnoise(u * 8, v * 6, 3, 8);
    let col = mix(light, body, sstep(0.12, 0.5, top + (n - 0.5) * 0.25));
    if (c.stripes > 0) {
      const phase = v * 11 - (1 - top) * 1.6 + vnoise(u * 10, v * 9, 11, 10) * 1.3;
      const k = 0.5 + 0.5 * Math.cos(phase * Math.PI * 2);
      const st = sstep(0.6, 0.86, k) * sstep(0.28, 0.6, top);
      const dorsal = sstep(0.9, 0.985, top) * 0.7;
      col = mix(col, dark, Math.min(1, (st + dorsal) * c.stripes));
    }
    const s = strands(u, v, 160, 22, 5);
    return [col[0] * s, col[1] * s, col[2] * s];
  });
}

/** Queue : anneaux tigrés et bout plus foncé. */
export function tailTexture(c: CoatColors): THREE.CanvasTexture {
  const body = toRGB(c.body);
  const dark = toRGB(c.dark);
  const light = toRGB(c.light);
  return paint(256, 256, (u, v) => {
    const top = (1 - Math.cos(u * Math.PI * 2)) / 2;
    let col = mix(mix(light, body, 0.55), body, sstep(0.1, 0.45, top));
    if (c.stripes > 0) {
      const k = 0.5 + 0.5 * Math.cos((v * 8 + vnoise(u * 6, v * 4, 2, 6) * 0.6) * Math.PI * 2);
      col = mix(col, dark, sstep(0.55, 0.82, k) * c.stripes * (0.55 + 0.45 * top));
      col = mix(col, dark, sstep(0.86, 0.95, v) * c.stripes * 1.2);
    }
    const s = strands(u, v, 90, 16, 9);
    return [col[0] * s, col[1] * s, col[2] * s];
  });
}

/** Pattes : quelques rayures discrètes sur l'extérieur. */
export function legTexture(c: CoatColors): THREE.CanvasTexture {
  const body = toRGB(c.body);
  const dark = toRGB(c.dark);
  const light = toRGB(c.light);
  return paint(128, 128, (u, v) => {
    let col = mix(body, light, sstep(0.25, 0.05, v) * 0.6);
    if (c.stripes > 0) {
      const k = 0.5 + 0.5 * Math.cos(v * 5 * Math.PI * 2);
      const outer = 0.5 + 0.5 * Math.cos(u * Math.PI * 2);
      col = mix(col, dark, sstep(0.6, 0.85, k) * c.stripes * 0.7 * outer * sstep(0.2, 0.35, v));
    }
    const s = strands(u, v, 48, 10, 13);
    return [col[0] * s, col[1] * s, col[2] * s];
  });
}

/** Tête (projection sphérique) : museau et menton clairs, « M » et rayures des joues. */
export function headTexture(c: CoatColors): THREE.CanvasTexture {
  const body = toRGB(c.body);
  const dark = toRGB(c.dark);
  const light = toRGB(c.light);
  const g = (x: number, y: number, z: number, cx: number, cy: number, cz: number, w: number) => {
    const l = Math.hypot(cx, cy, cz);
    return Math.exp(-((x - cx / l) ** 2 + (y - cy / l) ** 2 + (z - cz / l) ** 2) / (w * w));
  };
  return paint(512, 256, (u, v) => {
    // même convention que THREE.SphereGeometry (uv.y = 1 en haut)
    const th = u * Math.PI * 2;
    const ph = (1 - v) * Math.PI;
    const x = -Math.cos(th) * Math.sin(ph);
    const y = Math.cos(ph);
    const z = Math.sin(th) * Math.sin(ph);
    let col = body;
    const ax = Math.abs(x);
    if (c.stripes > 0) {
      // rayures verticales du front (le « M » des chats tigrés)
      const fore = sstep(0.12, 0.45, y) * sstep(-0.2, 0.4, z);
      const k = 0.5 + 0.5 * Math.cos(x * 15 + vnoise(x * 5 + 9, y * 5, 4) * 1.2);
      col = mix(col, dark, sstep(0.6, 0.85, k) * fore * c.stripes);
      // rayures de la nuque
      const back = sstep(0.1, -0.4, z) * sstep(-0.3, 0.2, y);
      const kb = 0.5 + 0.5 * Math.cos((Math.atan2(y, -z) * 4.5));
      col = mix(col, dark, sstep(0.62, 0.86, kb) * back * c.stripes * 0.8);
      // deux traits sur chaque joue
      const cheek = sstep(0.45, 0.75, ax) * sstep(0.65, 0.2, z) ;
      const line = Math.exp(-(((y + 0.02 - 0.35 * (1 - ax)) / 0.05) ** 2)) + Math.exp(-(((y + 0.2 - 0.3 * (1 - ax)) / 0.045) ** 2));
      col = mix(col, dark, Math.min(1, line) * cheek * c.stripes);
    }
    // museau, menton, gorge et tour des yeux plus clairs
    const muzzle = g(x, y, z, 0, -0.42, 0.9, 0.42);
    const chin = sstep(-0.45, -0.8, y);
    const eyes = g(ax, y, z, 0.45, 0.22, 0.86, 0.2) * 0.45;
    col = mix(col, light, Math.min(1, muzzle * 1.3 + chin + eyes));
    // joues légèrement rosées
    col = mix(col, [240, 160, 160], g(ax, y, z, 0.62, -0.28, 0.72, 0.16) * 0.28);
    const s = strands(u, v, 200, 40, 17);
    return [col[0] * s, col[1] * s, col[2] * s];
  });
}

/** Iris coloré avec pupille fendue (un peu dilatée : la ville est sombre). */
export function irisTexture(eye: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d')!;
  const base = new THREE.Color(eye);
  const rim = base.clone().multiplyScalar(0.45).getStyle();
  const center = base.clone().lerp(new THREE.Color('#fff4c0'), 0.35).getStyle();
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
  grad.addColorStop(0, center);
  grad.addColorStop(0.55, base.getStyle());
  grad.addColorStop(0.9, rim);
  grad.addColorStop(1, '#1a1408');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  // fines stries rayonnantes
  ctx.globalAlpha = 0.18;
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2 + hash(i, 1, 3) * 0.05;
    ctx.strokeStyle = hash(i, 2, 3) > 0.5 ? '#000000' : '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 18, 64 + Math.sin(a) * 18);
    ctx.lineTo(64 + Math.cos(a) * 60, 64 + Math.sin(a) * 60);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#050505';
  ctx.beginPath();
  ctx.ellipse(64, 64, 30, 33, 0, 0, Math.PI * 2);
  ctx.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Relief des poils (niveaux de gris), partagé par toutes les parties du chat. */
export function furBump(): THREE.DataTexture {
  const n = 128;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = 0.55 * vnoise(x * 0.9, y * 0.12, 21, Math.round(n * 0.9)) + 0.45 * vnoise(x * 1.7, y * 0.25, 22, Math.round(n * 1.7));
      const i = (y * n + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = Math.round(v * 255);
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
