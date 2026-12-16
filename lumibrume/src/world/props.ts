// Objets animés : lanternes, croquettes, accessoires à trouver, murs de brume, Lumo la luciole.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FogDef, LanternDef, Puddle, SignDef, Spot } from './level';

/** Uniforme partagé : saturation des couleurs du monde (0 = gris, 1 = couleurs pleines). */
export const worldSat = { value: 0.25 };

/** Ajoute au matériau la désaturation « Brume Grise ». */
export function patchSaturation<T extends THREE.Material>(mat: T): T {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSat = worldSat;
    shader.fragmentShader = 'uniform float uSat;\n' + shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      '#include <dithering_fragment>\n  float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));\n  gl_FragColor.rgb = mix(vec3(lum) * vec3(0.92, 0.93, 1.02), gl_FragColor.rgb, uSat);',
    );
  };
  return mat;
}

function radialTexture(inner: string, outer: string, size = 64): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, inner);
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let glowTex: THREE.Texture | null = null;
export function glowTexture(): THREE.Texture {
  return (glowTex ??= radialTexture('rgba(255,240,200,1)', 'rgba(255,200,90,0)'));
}
let puffTex: THREE.Texture | null = null;
function puffTexture(): THREE.Texture {
  return (puffTex ??= radialTexture('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)', 128));
}

// ───────────── Lanterne ─────────────
export class Lantern {
  readonly group = new THREE.Group();
  lit = false;
  private glass: THREE.MeshLambertMaterial;
  private halo: THREE.Sprite;
  private sparks: THREE.Sprite[] = [];
  private t = Math.random() * 10;
  private litAnim = 0;

  constructor(readonly def: LanternDef) {
    const iron = new THREE.MeshLambertMaterial({ color: '#3b3548', flatShading: true });
    this.glass = new THREE.MeshLambertMaterial({ color: '#5d6680', emissive: '#000000', flatShading: true });
    const g = this.group;
    g.position.set(def.x, def.y, def.z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.2, 8), iron);
    base.position.y = 0.1;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.1, 6), iron);
    post.position.y = 0.75;
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.5, 6), this.glass);
    cage.position.y = 1.55;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.3, 6), iron);
    cap.position.y = 1.95;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.02, 4, 10), iron);
    ring.position.y = 2.15;
    // Montants de la cage
    const bars: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      bars.push(new THREE.BoxGeometry(0.03, 0.52, 0.03).translate(Math.cos(a) * 0.24, 1.55, Math.sin(a) * 0.24));
    }
    g.add(new THREE.Mesh(mergeGeometries(bars)!, iron));
    g.add(base, post, cage, cap, ring);
    for (const m of [base, post, cap]) m.castShadow = true;
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffcf6b', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.halo.position.y = 1.55;
    this.halo.scale.setScalar(3.2);
    g.add(this.halo);
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffe08a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.scale.setScalar(0.25);
      s.visible = false;
      g.add(s);
      this.sparks.push(s);
    }
  }

  setLit(on: boolean, animate: boolean): void {
    this.lit = on;
    this.glass.emissive.set(on ? '#ffb733' : '#000000');
    this.glass.color.set(on ? '#ffe3a1' : '#5d6680');
    this.litAnim = on && animate ? 2.5 : 0;
    this.halo.material.opacity = on ? 0.85 : 0;
  }

  update(dt: number, near: boolean): void {
    this.t += dt;
    if (this.lit) {
      this.halo.material.opacity = 0.75 + Math.sin(this.t * 3) * 0.1;
      this.halo.scale.setScalar(3 + Math.sin(this.t * 2.3) * 0.15 + this.litAnim * 1.2);
    } else {
      // Lueur d'appel faible quand on approche
      const target = near ? 0.35 + Math.sin(this.t * 4) * 0.12 : 0.08 + Math.sin(this.t * 1.5) * 0.04;
      this.halo.material.opacity += (target - this.halo.material.opacity) * Math.min(1, dt * 4);
      this.halo.scale.setScalar(1.6);
    }
    if (this.litAnim > 0) {
      this.litAnim = Math.max(0, this.litAnim - dt);
      this.sparks.forEach((s, i) => {
        s.visible = true;
        const k = (2.5 - this.litAnim) / 2.5;
        const a = i * 0.63 + k * 4;
        s.position.set(Math.cos(a) * (0.3 + k * 1.2), 1.55 + k * 2.5 + (i % 3) * 0.2, Math.sin(a) * (0.3 + k * 1.2));
        s.material.opacity = Math.max(0, 1 - k);
      });
    } else this.sparks.forEach((s) => (s.visible = false));
  }
}

// ───────────── Croquette (biscuit en forme de poisson) ─────────────
const croqGeo = mergeGeometries([
  new THREE.SphereGeometry(1, 8, 6).scale(0.13, 0.08, 0.05).toNonIndexed(),
  new THREE.ConeGeometry(1, 1, 3).scale(0.06, 0.08, 0.04).rotateZ(Math.PI / 2).translate(-0.15, 0, 0).toNonIndexed(),
])!;
const croqMat = new THREE.MeshLambertMaterial({ color: '#d98b3a', emissive: '#5a2a00', flatShading: true });

export class Collectible {
  readonly group = new THREE.Group();
  private t = Math.random() * 6;
  private pickAnim = -1;
  taken = false;

  constructor(readonly spot: Spot, kind: 'croquette' | 'accessoire', accessoryMesh?: THREE.Object3D) {
    this.group.position.set(spot.x, spot.y, spot.z);
    const inner = new THREE.Group();
    inner.name = 'inner';
    if (kind === 'croquette') {
      inner.add(new THREE.Mesh(croqGeo, croqMat));
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffcf8a', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.setScalar(0.7);
      inner.add(glow);
    } else {
      if (accessoryMesh) {
        accessoryMesh.scale.setScalar(2.2);
        inner.add(accessoryMesh);
      }
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#b9e6ff', transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.setScalar(1.3);
      inner.add(glow);
    }
    this.group.add(inner);
  }

  take(): void {
    this.taken = true;
    this.pickAnim = 0;
  }

  hide(): void {
    this.taken = true;
    this.group.visible = false;
  }

  update(dt: number): void {
    this.t += dt;
    const inner = this.group.getObjectByName('inner')!;
    if (this.pickAnim >= 0) {
      this.pickAnim += dt;
      inner.position.y = 0.25 + this.pickAnim * 2.5;
      inner.scale.setScalar(Math.max(0.01, 1 - this.pickAnim * 2.2));
      if (this.pickAnim > 0.45) this.group.visible = false;
      return;
    }
    inner.rotation.y = this.t * 2;
    inner.position.y = 0.12 + Math.sin(this.t * 3) * 0.06;
  }
}

// ───────────── Mur de brume ─────────────
// Tous les nuages d'un mur sont dessinés en une seule fois : chaque nuage est un carré
// que le shader tourne face à la caméra.
const FOG_VERT = /* glsl */ `
attribute vec3 center;
attribute vec2 corner;
attribute vec3 info; // taille, phase, couleur (0..1)
uniform float uTime;
uniform float uFade;
varying vec2 vUv;
varying float vShade;
void main() {
  vec3 c = center;
  c.x += sin(uTime * 0.3 + info.y) * 0.6;
  c.y += sin(uTime * 0.5 + info.y * 2.0) * 0.25 + (1.0 - uFade) * 6.0;
  vec4 mv = modelViewMatrix * vec4(c, 1.0);
  mv.xy += corner * info.x;
  vUv = corner + 0.5;
  vShade = info.z;
  gl_Position = projectionMatrix * mv;
}`;
const FOG_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uFade;
varying vec2 vUv;
varying float vShade;
void main() {
  float a = texture2D(uMap, vUv).a * 0.7 * uFade;
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(0.62, 0.60, 0.70), vec3(0.72, 0.70, 0.79), vShade), a);
}`;

export class FogWall {
  readonly group = new THREE.Group();
  private mat: THREE.ShaderMaterial;
  private fade = 1;
  private clearing = false;
  gone = false;

  constructor(readonly def: FogDef, rng: () => number) {
    const width = def.x1 - def.x0, depth = def.z1 - def.z0;
    // Mur fin : nappe le long de x. Zone large (autour de la tour) : nappe sur le pourtour, plus haute.
    const ring = width > 2 && depth > 2;
    const alongZ = !ring && depth > width;
    const perim = ring ? 2 * (width + depth) : alongZ ? depth : width;
    const y0 = def.y ?? 0;
    const n = Math.round(perim / 1.6);
    const layers = ring ? 4 : 2;
    const at = (t: number): [number, number] => {
      if (alongZ) return [(def.x0 + def.x1) / 2, def.z0 + t * depth];
      if (!ring) return [def.x0 + t * width, (def.z0 + def.z1) / 2];
      let d = t * perim;
      if (d < width) return [def.x0 + d, def.z1];
      d -= width;
      if (d < depth) return [def.x1, def.z1 - d];
      d -= depth;
      if (d < width) return [def.x1 - d, def.z0];
      return [def.x0, def.z0 + d - width];
    };
    const centers: number[] = [], corners: number[] = [], info: number[] = [], index: number[] = [];
    let v = 0;
    for (let i = 0; i < n; i++) {
      for (let layer = 0; layer < layers; layer++) {
        const [px, pz] = at((i + rng()) / n);
        const cx = px + (alongZ ? (rng() - 0.5) * 1.5 : 0), cy = y0 + 1.2 + layer * 3.0 + rng() * 1.5, cz = pz + (alongZ ? 0 : (rng() - 0.5) * 1.5);
        const size = 5 + rng() * 3 + (layer % 2) * 2;
        const ph = rng() * 6;
        for (const [ux, uy] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
          centers.push(cx, cy, cz);
          corners.push(ux, uy);
          info.push(size, ph, layer % 2);
        }
        index.push(v, v + 1, v + 2, v, v + 2, v + 3);
        v += 4;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(centers, 3));
    geo.setAttribute('center', new THREE.Float32BufferAttribute(centers, 3));
    geo.setAttribute('corner', new THREE.Float32BufferAttribute(corners, 2));
    geo.setAttribute('info', new THREE.Float32BufferAttribute(info, 3));
    geo.setIndex(index);
    geo.computeBoundingSphere();
    geo.boundingSphere!.radius += 8;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: FOG_VERT,
      fragmentShader: FOG_FRAG,
      uniforms: { uMap: { value: puffTexture() }, uTime: { value: 0 }, uFade: { value: 1 } },
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, this.mat);
    mesh.renderOrder = 5;
    this.group.add(mesh);
  }

  clear(animate: boolean): void {
    if (!animate) {
      this.gone = true;
      this.group.visible = false;
      return;
    }
    this.clearing = true;
  }

  update(dt: number, time: number): void {
    if (this.gone) return;
    if (this.clearing) {
      this.fade -= dt / 2.5;
      if (this.fade <= 0) {
        this.gone = true;
        this.group.visible = false;
        return;
      }
    }
    this.mat.uniforms.uTime.value = time;
    this.mat.uniforms.uFade.value = this.fade;
  }
}

// ───────────── Lumo, la luciole mécanique ─────────────
export class Lumo {
  readonly group = new THREE.Group();
  private t = 0;
  private wings: THREE.Mesh[] = [];

  constructor() {
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 1), new THREE.MeshBasicMaterial({ color: '#fff2b0' }));
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), new THREE.MeshLambertMaterial({ color: '#7fb2c9', transparent: true, opacity: 0.55, flatShading: true }));
    shell.position.y = 0.04;
    this.group.add(core, shell);
    const wingMat = new THREE.MeshBasicMaterial({ color: '#d9f3ff', transparent: true, opacity: 0.6, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.09, 6), wingMat);
      w.scale.set(1, 0.5, 1);
      w.position.set(sx * 0.1, 0.08, 0);
      this.wings.push(w);
      this.group.add(w);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#fff0a0', transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(0.9);
    this.group.add(glow);
  }

  update(dt: number, cat: THREE.Vector3, heading: number, camPos: THREE.Vector3): void {
    this.t += dt;
    const side = 0.55;
    const tx = cat.x + Math.cos(heading) * side - Math.sin(heading) * 0.2 + Math.sin(this.t * 0.8) * 0.15;
    const tz = cat.z - Math.sin(heading) * side - Math.cos(heading) * 0.2 + Math.cos(this.t * 0.7) * 0.15;
    const ty = cat.y + 0.95 + Math.sin(this.t * 2.2) * 0.08;
    const p = this.group.position;
    const k = Math.min(1, dt * 3);
    p.x += (tx - p.x) * k;
    p.y += (ty - p.y) * k;
    p.z += (tz - p.z) * k;
    this.group.lookAt(camPos.x, p.y, camPos.z);
    const flap = Math.sin(this.t * 30) * 0.6;
    this.wings[0].rotation.y = flap;
    this.wings[1].rotation.y = -flap;
  }
}

// ───────────── Enseigne lumineuse ─────────────
export class Sign {
  readonly mesh: THREE.Mesh;
  private mat: THREE.MeshBasicMaterial;
  private halo: THREE.Sprite | null = null;
  private on = false;
  private flicker = 0;

  constructor(readonly def: SignDef) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = Math.round((512 * def.h) / def.w);
    const g = c.getContext('2d')!;
    const plaque = def.zone < 0;
    g.fillStyle = plaque ? def.color : '#1d1a2b';
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = plaque ? '#ffffff' : def.color;
    g.lineWidth = 8;
    g.strokeRect(8, 8, c.width - 16, c.height - 16);
    g.font = `700 ${Math.round(c.height * 0.52)}px ui-rounded, 'Trebuchet MS', sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (!plaque) {
      g.shadowColor = def.color;
      g.shadowBlur = 18;
    }
    g.fillStyle = plaque ? '#ffffff' : def.color;
    g.fillText(def.text, c.width / 2, c.height / 2 + 4);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.mat = new THREE.MeshBasicMaterial({ map: tex, color: plaque ? '#d8d8d8' : '#4a4a55', toneMapped: plaque });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(def.w, def.h), this.mat);
    this.mesh.position.set(def.x, def.y, def.z);
    this.mesh.rotation.y = def.rotY;
    if (!plaque) {
      this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: def.color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.halo.scale.set(def.w * 2.2, def.h * 4, 1);
      this.halo.position.set(0, 0, 0.15);
      this.mesh.add(this.halo);
    }
  }

  setOn(on: boolean, animate: boolean): void {
    if (this.def.zone < 0) return;
    this.on = on;
    this.flicker = on && animate ? 1.6 : 0;
    this.apply(on ? 1 : 0);
  }

  private apply(k: number): void {
    this.mat.color.setScalar(0.3 + 0.75 * k);
    if (this.halo) this.halo.material.opacity = 0.45 * k;
  }

  update(dt: number, time: number): void {
    if (!this.on || this.def.zone < 0) return;
    if (this.flicker > 0) {
      this.flicker -= dt;
      this.apply(Math.sin(time * 40) > 0.2 || this.flicker < 0.3 ? 1 : 0.15);
    } else this.apply(0.92 + Math.sin(time * 3 + this.def.x) * 0.08);
  }
}

// ───────────── Flaques (reflets brillants au sol) ─────────────
export function makePuddles(list: Puddle[]): THREE.Mesh[] {
  const mat = patchSaturation(new THREE.MeshPhongMaterial({ color: '#2a3047', specular: '#ffe2c0', shininess: 80, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
  const geo = new THREE.CircleGeometry(1, 18);
  return list.map((p) => {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, (p.y ?? 0) + 0.015, p.z);
    m.scale.set(p.rx, p.rz, 1);
    m.receiveShadow = true;
    return m;
  });
}

// ───────────── Poussière en suspension autour du chat ─────────────
export class Dust {
  readonly points: THREE.Points;
  private base: Float32Array;
  private n = 160;

  constructor() {
    const pos = new Float32Array(this.n * 3);
    this.base = new Float32Array(this.n * 3);
    for (let i = 0; i < this.n; i++) {
      this.base.set([(Math.random() - 0.5) * 16, Math.random() * 7, (Math.random() - 0.5) * 16], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ map: glowTexture(), color: '#ffd9a8', size: 0.035, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
  }

  update(time: number, center: THREE.Vector3): void {
    const attr = this.points.geometry.attributes.position as THREE.BufferAttribute;
    const a = attr.array as Float32Array;
    for (let i = 0; i < this.n; i++) {
      const bx = this.base[i * 3], by = this.base[i * 3 + 1], bz = this.base[i * 3 + 2];
      // la poussière « boucle » autour du chat pour toujours l'entourer
      const x = ((bx + time * 0.12 + Math.sin(time * 0.3 + i) * 0.4 - center.x) % 16 + 24) % 16 - 8;
      const z = ((bz + Math.cos(time * 0.25 + i) * 0.4 - center.z) % 16 + 24) % 16 - 8;
      a[i * 3] = center.x + x;
      a[i * 3 + 1] = Math.max(0.1, center.y - 1 + ((by + time * 0.05) % 7));
      a[i * 3 + 2] = center.z + z;
    }
    attr.needsUpdate = true;
  }
}

// ───────────── Feu d'artifice (fête de la dernière lanterne) ─────────────
export class Fireworks {
  readonly points: THREE.Points;
  private n = 720;
  private pos: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private col: Float32Array;
  private center = new THREE.Vector3();
  private remaining = 0;
  private nextBurst = 0;
  private cursor = 0;

  constructor() {
    this.pos = new Float32Array(this.n * 3);
    this.vel = new Float32Array(this.n * 3);
    this.life = new Float32Array(this.n);
    this.col = new Float32Array(this.n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const mat = new THREE.PointsMaterial({ map: glowTexture(), size: 0.55, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  start(center: THREE.Vector3, seconds: number): void {
    this.center.copy(center);
    this.remaining = seconds;
    this.nextBurst = 0;
    this.points.visible = true;
  }

  private burst(): void {
    const palette = ['#ffd166', '#ff6b8b', '#7de0d0', '#c6a8ff', '#9bf0a8', '#ffffff'];
    const c = new THREE.Color(palette[Math.floor(Math.random() * palette.length)]);
    const ox = this.center.x + (Math.random() - 0.5) * 24;
    const oy = this.center.y + 14 + Math.random() * 8;
    const oz = this.center.z + 14 + Math.random() * 18;
    for (let k = 0; k < 80; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.n;
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      const sp = 5 + Math.random() * 1.5;
      this.pos.set([ox, oy, oz], i * 3);
      this.vel.set([r * Math.cos(a) * sp, u * sp, r * Math.sin(a) * sp], i * 3);
      this.col.set([c.r, c.g, c.b], i * 3);
      this.life[i] = 1.6 + Math.random() * 0.6;
    }
  }

  update(dt: number): void {
    if (!this.points.visible) return;
    if (this.remaining > 0) {
      this.remaining -= dt;
      this.nextBurst -= dt;
      if (this.nextBurst <= 0) { this.burst(); this.nextBurst = 0.45 + Math.random() * 0.5; }
    }
    let alive = false;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -999; continue; }
      alive = true;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 3.5 * dt;
      for (let j = 0; j < 3; j++) { this.vel[i * 3 + j] *= 1 - 1.2 * dt; this.pos[i * 3 + j] += this.vel[i * 3 + j] * dt; }
      const fade = Math.min(1, this.life[i] / 0.8);
      if (fade < 1) for (let j = 0; j < 3; j++) this.col[i * 3 + j] *= 1 - 2 * dt;
    }
    (this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.points.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    if (!alive && this.remaining <= 0) this.points.visible = false;
  }
}

// ───────────── Ailes du moulin (le rotor tourne autour de l'axe z) ─────────────
export function makeWindmillSails(): { group: THREE.Group; rotor: THREE.Group } {
  const group = new THREE.Group();
  const rotor = new THREE.Group();
  const wood = patchSaturation(new THREE.MeshLambertMaterial({ color: '#7a5a3c' }));
  const cloth = patchSaturation(new THREE.MeshLambertMaterial({ color: '#efe6d2', side: THREE.DoubleSide }));
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.4, 10), wood);
  hub.rotation.x = Math.PI / 2;
  rotor.add(hub);
  for (let k = 0; k < 4; k++) {
    const arm = new THREE.Group();
    arm.rotation.z = (k / 4) * Math.PI * 2;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 5.2, 0.12), wood);
    spar.position.y = 2.7;
    arm.add(spar);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 4.0), cloth);
    sail.position.set(0.6, 3.1, 0.02);
    arm.add(sail);
    for (let j = 0; j < 5; j++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.05), wood);
      rung.position.set(0.55, 1.3 + j * 0.9, -0.04);
      arm.add(rung);
    }
    rotor.add(arm);
  }
  group.add(rotor);
  return { group, rotor };
}
