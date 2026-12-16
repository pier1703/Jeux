// Modèle 3D du chat : silhouette continue (corps et queue « balayés » le long d'une colonne
// souple), pattes articulées guidées par cinématique inverse, pelage peint procéduralement.
import * as THREE from 'three';
import { bodyTexture, furBump, headTexture, irisTexture, legTexture, tailTexture, type CoatColors } from './catFur';

export const COATS: Record<string, CoatColors & { label: string }> = {
  roux: { label: 'Roux tigré', body: '#e3a66a', dark: '#c07a45', light: '#fdf0de', eye: '#8fc96a', stripes: 0.5, nose: '#c9767c' },
  gris: { label: 'Gris tigré', body: '#a7aab2', dark: '#73767f', light: '#f3f3f5', eye: '#e8bc4e', stripes: 0.5, nose: '#b57a80' },
  noir: { label: 'Noir', body: '#38353d', dark: '#2a282e', light: '#55515c', eye: '#f2c330', stripes: 0, nose: '#2a2427' },
  creme: { label: 'Crème', body: '#e6cfa6', dark: '#c49a68', light: '#fbf2e2', eye: '#5bb4e0', stripes: 0.3, nose: '#e8a0a5' },
};

export const ACCESSORIES: Record<string, { label: string; slot: 'cou' | 'tete' | 'collier'; desc: string }> = {
  echarpe: { label: 'Écharpe rouge', slot: 'cou', desc: 'Trouvée dans la cour secrète.' },
  noeud: { label: 'Nœud papillon', slot: 'cou', desc: 'Caché près de la falaise.' },
  casquette: { label: 'Casquette de marin', slot: 'tete', desc: 'Oubliée sur un toit.' },
  grelot: { label: 'Grelot doré', slot: 'collier', desc: 'Récompense de la Grande Lanterne de l\'Horloge.' },
  bonnet: { label: 'Bonnet de pêcheur', slot: 'tete', desc: 'Caché derrière les conteneurs des docks.' },
  medaille: { label: 'Médaille du Phare', slot: 'collier', desc: 'Récompense du Grand Phare rallumé.' },
  paille: { label: 'Chapeau de paille', slot: 'tete', desc: 'Oublié au fond du verger, près du mur.' },
  cape: { label: 'Cape étoilée', slot: 'cou', desc: 'Récompense de la Lanterne des Étoiles.' },
  foulard: { label: 'Foulard jaune', slot: 'cou', desc: 'Oublié dans un coin du quai, au bord de la falaise.' },
  lunettes: { label: 'Lunettes d\'aviateur', slot: 'tete', desc: 'Récompense de la Lanterne de la Montgolfière.' },
};

const lambert = (color: string) => new THREE.MeshLambertMaterial({ color });
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = THREE.MathUtils.clamp;
const smooth = (cur: number, target: number, rate: number, dt: number) => lerp(cur, target, 1 - Math.exp(-rate * dt));
/** Part du cycle où la patte touche le sol, et longueur de l'enjambée (selon la vitesse 0-1). */
const duty = (sp: number) => lerp(0.6, 0.32, sp);
/** Vitesse de course du chat (m/s), comme PHYS.runSpeed. */
export const CAT_RUN = 3.4;
const stride = (sp: number) => lerp(0.09, 0.26, sp);

// ---------------------------------------------------------------------------------------------
// Tube à section elliptique, recalculé à chaque image (corps, queue).

interface Ring {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
}

const CAP = 3;

class SweptTube {
  readonly geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private readonly n: number;
  private readonly m: number;
  private readonly up: THREE.Vector3;

  /** rings : nombre d'anneaux (hors bouchons), radial : segments autour. */
  /** boxy : arrondi « carré » du bas de la section (ventre plus large, pour y loger les pattes). */
  constructor(rings: number, radial: number, up = new THREE.Vector3(0, 1, 0), private boxy = 0) {
    this.n = rings + 2 * CAP;
    this.m = radial;
    this.up = up;
    const cols = radial + 1;
    this.pos = new Float32Array(this.n * cols * 3);
    const uv = new Float32Array(this.n * cols * 2);
    const idx: number[] = [];
    for (let i = 0; i < this.n; i++) {
      for (let j = 0; j < cols; j++) {
        const k = i * cols + j;
        uv[k * 2] = j / radial;
        uv[k * 2 + 1] = clamp((i - CAP) / (rings - 1), 0, 1);
        if (i < this.n - 1 && j < radial) {
          const b = k + cols;
          idx.push(k, k + 1, b, k + 1, b + 1, b);
        }
      }
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo.setIndex(idx);
  }

  /** Bouchon arrondi (quart d'ellipse) : dir = -1 au début, +1 à la fin. */
  private cap(write: (i: number, c: Ring, scale: number) => void, c: Ring, T: THREE.Vector3, dir: number, first: number): void {
    const r = Math.min(c.rx, c.ry) * 0.85;
    for (let k = 1; k <= CAP; k++) {
      const th = (k / CAP) * (Math.PI / 2);
      const o = Math.sin(th) * r * dir;
      const idx = dir < 0 ? CAP - k : first + k - 1;
      write(idx, { ...c, x: c.x + T.x * o, y: c.y + T.y * o, z: c.z + T.z * o }, Math.cos(th));
    }
  }

  get ringCount(): number {
    return this.n - 2 * CAP;
  }

  update(rings: Ring[]): void {
    const cols = this.m + 1;
    const T = new THREE.Vector3();
    const N = new THREE.Vector3();
    const B = new THREE.Vector3();
    const prevN = this.up.clone();
    const count = rings.length;
    const write = (i: number, c: Ring, scale: number) => {
      for (let j = 0; j < cols; j++) {
        const a = (j / this.m) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const pw = ca > 0 ? 1 - this.boxy * ca : 1;
        const cy = -Math.sign(ca) * Math.abs(ca) ** pw * c.ry * scale;
        const cx = Math.sign(sa) * Math.abs(sa) ** pw * c.rx * scale;
        const k = (i * cols + j) * 3;
        this.pos[k] = c.x + N.x * cy + B.x * cx;
        this.pos[k + 1] = c.y + N.y * cy + B.y * cx;
        this.pos[k + 2] = c.z + N.z * cy + B.z * cx;
      }
    };
    for (let i = 0; i < count; i++) {
      const p = rings[Math.max(0, i - 1)];
      const q = rings[Math.min(count - 1, i + 1)];
      T.set(q.x - p.x, q.y - p.y, q.z - p.z).normalize();
      // transport parallèle du repère pour éviter les torsions
      N.copy(prevN).addScaledVector(T, -prevN.dot(T));
      if (N.lengthSq() < 1e-8) N.set(1, 0, 0).addScaledVector(T, -T.x);
      N.normalize();
      B.crossVectors(N, T).normalize();
      prevN.copy(N);
      write(i + CAP, rings[i], 1);
      if (i === 0) this.cap(write, rings[0], T, -1, 0);
    }
    this.cap(write, rings[count - 1], T, 1, count + CAP);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
    // couture : même normale des deux côtés
    const nrm = this.geo.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < this.n; i++) {
      const a = i * cols;
      const b = a + this.m;
      const x = nrm.getX(a) + nrm.getX(b);
      const y = nrm.getY(a) + nrm.getY(b);
      const z = nrm.getZ(a) + nrm.getZ(b);
      const l = Math.hypot(x, y, z) || 1;
      nrm.setXYZ(a, x / l, y / l, z / l);
      nrm.setXYZ(b, x / l, y / l, z / l);
    }
    this.geo.computeBoundingSphere();
  }
}

/** Interpolation Catmull-Rom d'une liste d'anneaux de contrôle. */
function sampleRings(ctrl: Ring[], count: number, out: Ring[]): Ring[] {
  const keys: (keyof Ring)[] = ['x', 'y', 'z', 'rx', 'ry'];
  out.length = 0;
  const segs = ctrl.length - 1;
  for (let i = 0; i < count; i++) {
    const f = (i / (count - 1)) * segs;
    const s = Math.min(segs - 1, Math.floor(f));
    const t = f - s;
    const p0 = ctrl[Math.max(0, s - 1)];
    const p1 = ctrl[s];
    const p2 = ctrl[s + 1];
    const p3 = ctrl[Math.min(segs, s + 2)];
    const r = {} as Ring;
    for (const k of keys) {
      const a = p0[k], b = p1[k], c = p2[k], d = p3[k];
      r[k] = 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
    }
    out.push(r);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Pattes

interface Leg {
  front: boolean;
  side: number;
  hip: THREE.Vector3; // articulation au repos (repère du corps)
  a: number;
  b: number;
  m: number;
  tube: SweptTube;
  paw: THREE.Mesh;
  /** Profil : décalage au-dessus de la hanche, puis rayons (côté, avant-arrière) par articulation. */
  radii: [number, number][];
  ctrl: Ring[];
}

// Contrôle de la colonne : z, y, demi-largeur, demi-hauteur.
const SPINE: [number, number, number, number][] = ([
  [-0.29, 0.352, 0.074, 0.08],
  [-0.245, 0.352, 0.094, 0.1],
  [-0.175, 0.35, 0.11, 0.116],
  [-0.08, 0.352, 0.088, 0.09],
  [0.035, 0.352, 0.098, 0.118],
  [0.135, 0.368, 0.094, 0.118],
  [0.205, 0.41, 0.082, 0.094],
  [0.25, 0.455, 0.068, 0.072],
] as [number, number, number, number][]).map(([z, y, rx, ry]) => [z * 0.8, y - 0.06, rx * 1.1, ry * 1.04]);
const HIP = new THREE.Vector3(0, 0.275, -0.13);
const SHOULDER_Z = 0.1;
const HEAD_Y = 0.43;
const HEAD_Z = 0.24;
/** Hauteur des yeux (1 = bien ronds). */
const EYE_H = 0.95;

export class CatModel {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private eyes: THREE.Group[] = [];
  private ears: THREE.Object3D[] = [];
  private legs: Leg[] = [];
  private trunk = new SweptTube(34, 20, new THREE.Vector3(0, 1, 0), 0.45);
  private tail = new SweptTube(22, 10, new THREE.Vector3(0, 0, 1));
  private ringsTmp: Ring[] = [];
  private acc: Record<string, THREE.Object3D> = {};
  private mats: {
    body: THREE.MeshPhysicalMaterial;
    head: THREE.MeshPhysicalMaterial;
    tail: THREE.MeshPhysicalMaterial;
    leg: THREE.MeshPhysicalMaterial;
    ear: THREE.MeshPhysicalMaterial;
    paw: THREE.MeshPhysicalMaterial;
    iris: THREE.MeshStandardMaterial;
    nose: THREE.MeshStandardMaterial;
  };
  private whiskers!: THREE.LineSegments;
  private inv = new THREE.Matrix4();
  private tmp = new THREE.Vector3();

  // état d'animation
  private time = 0;
  private phase = 0;
  private moveW = 0;
  private speed = 0;
  private airW = 0;
  private sitW = 0;
  private idle = 0;
  private squash = 0;
  private lastYaw = 0;
  private yawRate = 0;
  private blink = 0;
  private nextBlink = 2;
  private earTwitch = 0;
  private lookYaw = 0;
  private lookTarget = 0;
  private nextLook = 3;
  private vy = 0;

  constructor(coat: string) {
    const c = COATS[coat] ?? COATS.roux;
    const bump = furBump();
    const fur = (map: THREE.Texture, rep: [number, number], side: THREE.Side = THREE.FrontSide) => {
      const b = bump.clone();
      b.repeat.set(...rep);
      b.needsUpdate = true;
      return new THREE.MeshPhysicalMaterial({
        map,
        bumpMap: b,
        bumpScale: 0.18,
        roughness: 0.92,
        metalness: 0,
        sheen: 1,
        sheenRoughness: 0.55,
        sheenColor: new THREE.Color(c.light),
        side,
      });
    };
    const legTex = legTexture(c);
    const iris = irisTexture(c.eye);
    this.mats = {
      body: fur(bodyTexture(c), [5, 3]),
      head: fur(headTexture(c), [6, 3]),
      tail: fur(tailTexture(c), [3, 4]),
      leg: fur(legTex, [2, 2]),
      ear: fur(legTex, [1, 1], THREE.DoubleSide),
      paw: new THREE.MeshPhysicalMaterial({ color: c.light, roughness: 0.95, sheen: 1, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffffff') }),
      iris: new THREE.MeshStandardMaterial({ map: iris, emissiveMap: iris, emissive: '#ffffff', emissiveIntensity: 0.22, roughness: 0.1 }),
      nose: new THREE.MeshStandardMaterial({ color: c.nose, roughness: 0.45 }),
    };

    this.root.add(this.body);
    this.body.add(new THREE.Mesh(this.trunk.geo, this.mats.body));
    this.body.add(new THREE.Mesh(this.tail.geo, this.mats.tail));
    this.buildHead();
    this.buildLegs();
    this.buildAccessories();
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    this.pose();
  }

  private buildHead(): void {
    this.head.position.set(0, HEAD_Y, HEAD_Z);
    this.body.add(this.head);
    // tête ronde « peluche » : grosses joues, petit museau
    const geo = new THREE.SphereGeometry(1, 40, 28);
    const p = geo.attributes.position as THREE.BufferAttribute;
    const d = new THREE.Vector3();
    const g = (cx: number, cy: number, cz: number, w2: number) => {
      const l = Math.hypot(cx, cy, cz);
      return Math.exp(-((Math.abs(d.x) - cx / l) ** 2 + (d.y - cy / l) ** 2 + (d.z - cz / l) ** 2) / w2);
    };
    for (let i = 0; i < p.count; i++) {
      d.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
      let x = d.x * 0.118;
      let y = d.y * 0.1;
      let z = d.z * 0.104;
      const cheek = g(0.8, -0.35, 0.45, 0.25);
      x += d.x * 0.02 * cheek;
      y -= 0.006 * cheek;
      const muzzle = g(0, -0.42, 0.9, 0.1);
      z += 0.013 * muzzle;
      const pad = g(0.22, -0.42, 0.88, 0.04);
      x += d.x * 0.008 * pad;
      z += 0.005 * pad;
      if (d.y > 0.6) y -= (d.y - 0.6) * 0.01;
      p.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    this.head.add(new THREE.Mesh(geo, this.mats.head));

    // petit nez et bouche en « w »
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), this.mats.nose);
    nose.position.set(0, -0.02, 0.112);
    nose.scale.set(0.011, 0.007, 0.006);
    this.head.add(nose);
    const mouthMat = new THREE.MeshBasicMaterial({ color: '#5a3a3a' });
    for (const sx of [-1, 1]) {
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.0065, 0.0012, 4, 10, Math.PI), mouthMat);
      lip.position.set(sx * 0.0065, -0.032, 0.108);
      lip.rotation.set(-0.3, 0, Math.PI);
      this.head.add(lip);
    }

    // grands yeux ronds et brillants (pupille ronde)
    const ballGeo = new THREE.SphereGeometry(0.027, 20, 14);
    const ballMat = new THREE.MeshStandardMaterial({ color: '#141010', roughness: 0.08 });
    const irisGeo = new THREE.CircleGeometry(0.0245, 28);
    const glint = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    for (const sx of [-1, 1]) {
      const e = new THREE.Group();
      e.position.set(sx * 0.047, 0.006, 0.088);
      e.rotation.y = sx * 0.22;
      e.add(new THREE.Mesh(ballGeo, ballMat));
      const ir = new THREE.Mesh(irisGeo, this.mats.iris);
      ir.position.z = 0.0262;
      e.add(ir);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 8, 6), glint);
      gl.position.set(-0.008 * sx, 0.009, 0.0262);
      gl.scale.z = 0.4;
      e.add(gl);
      const gl2 = new THREE.Mesh(new THREE.SphereGeometry(0.003, 6, 4), glint);
      gl2.position.set(0.007 * sx, -0.008, 0.0262);
      gl2.scale.z = 0.4;
      e.add(gl2);
      e.scale.set(1, EYE_H, 0.6);
      this.head.add(e);
      this.eyes.push(e);
    }

    // oreilles arrondies (profil tourné), intérieur rosé
    const prof = [[1, 0], [0.97, 0.25], [0.85, 0.5], [0.62, 0.74], [0.34, 0.92], [0.1, 1], [0, 1]].map(([a, b]) => new THREE.Vector2(a, b));
    const shell = new THREE.LatheGeometry(prof, 14, Math.PI / 2, Math.PI);
    const inner = new THREE.MeshStandardMaterial({ color: '#efb3b5', roughness: 0.9, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(sx * 0.066, 0.068, -0.014);
      ear.rotation.set(-0.15, sx * 0.4, -sx * 0.38);
      const out = new THREE.Mesh(shell, this.mats.ear);
      out.scale.set(0.044, 0.066, 0.034);
      out.position.y = -0.012;
      ear.add(out);
      const inn = new THREE.Mesh(shell, inner);
      inn.scale.set(0.033, 0.052, 0.022);
      inn.position.set(0, -0.01, 0.005);
      ear.add(inn);
      this.head.add(ear);
      this.ears.push(ear);
    }

    // quelques moustaches discrètes
    const v: number[] = [];
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const y0 = -0.026 - k * 0.006;
        const ang = 0.15 - k * 0.15;
        const len = 0.075;
        v.push(sx * 0.03, y0, 0.1, sx * (0.03 + Math.cos(ang) * len), y0 + Math.sin(ang) * len * 0.6, 0.1 - len * 0.3);
      }
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    this.whiskers = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#fbf6ee', transparent: true, opacity: 0.45 }));
    this.head.add(this.whiskers);
  }

  private buildLegs(): void {
    const pawGeo = new THREE.SphereGeometry(1, 14, 10);
    for (const front of [true, false]) {
      for (const side of [-1, 1]) {
        const tube = new SweptTube(16, 12, new THREE.Vector3(0, 0, 1));
        const paw = new THREE.Mesh(pawGeo, this.mats.paw);
        paw.scale.set(0.034, 0.022, 0.042);
        // épaule/hanche (dans le corps), articulation, coude/genou, (jarret), poignet/pied, coussinet, bout
        const radii: [number, number][] = front
          ? [[0.036, 0.05], [0.037, 0.052], [0.031, 0.034], [0.028, 0.03]]
          : [[0.046, 0.072], [0.048, 0.076], [0.035, 0.04], [0.028, 0.031], [0.027, 0.029]];
        const leg: Leg = front
          ? { front, side, hip: new THREE.Vector3(side * 0.05, 0.245, SHOULDER_Z), a: 0.108, b: 0.108, m: 0, tube, paw, radii, ctrl: [] }
          : { front, side, hip: new THREE.Vector3(side * 0.056, HIP.y, HIP.z), a: 0.1, b: 0.104, m: 0.07, tube, paw, radii, ctrl: [] };
        this.body.add(new THREE.Mesh(tube.geo, this.mats.leg), paw);
        this.legs.push(leg);
      }
    }
  }

  setCoat(coat: string): void {
    const c = COATS[coat] ?? COATS.roux;
    const legTex = legTexture(c);
    const swap = (m: THREE.MeshPhysicalMaterial, t: THREE.Texture, dispose = true) => {
      if (dispose) m.map?.dispose();
      m.map = t;
      m.sheenColor.set(c.light);
      m.needsUpdate = true;
    };
    swap(this.mats.body, bodyTexture(c));
    swap(this.mats.head, headTexture(c));
    swap(this.mats.tail, tailTexture(c));
    swap(this.mats.leg, legTex);
    swap(this.mats.ear, legTex, false);
    this.mats.paw.color.set(c.light);
    this.mats.iris.map?.dispose();
    this.mats.iris.map = irisTexture(c.eye);
    this.mats.iris.emissiveMap = this.mats.iris.map;
    this.mats.iris.needsUpdate = true;
    this.mats.nose.color.set(c.nose);
  }

  private buildAccessories(): void {
    const neck = new THREE.Vector3(0, 0.37, 0.178);
    const tilt = -0.85; // l'axe du cou monte vers l'avant
    // Écharpe
    const scarf = new THREE.Group();
    const red = lambert('#c8323a');
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.024, 8, 22), red);
    ring.rotation.x = tilt;
    scarf.add(ring);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.09, 3, 8), red);
    tail.scale.set(1.3, 1, 0.5);
    tail.position.set(0.045, -0.09, 0.085);
    tail.rotation.set(0.45, 0, 0.25);
    scarf.add(tail);
    scarf.position.copy(neck);
    // Nœud papillon
    const bow = new THREE.Group();
    const blue = lambert('#2f6fd6');
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.065, 6), blue);
      c.rotation.z = (sx * Math.PI) / 2;
      c.position.x = sx * 0.032;
      bow.add(c);
    }
    bow.add(new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), blue));
    bow.position.set(0, 0.325, 0.25);
    bow.rotation.x = -0.6;
    // Casquette
    const cap = new THREE.Group();
    const navy = lambert('#24345c');
    cap.add(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.05, 14), navy));
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.018, 14), lambert('#f4f1e8'));
    band.position.y = -0.02;
    cap.add(band);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.01, 14, 1, false, -Math.PI / 2, Math.PI), lambert('#141c33'));
    visor.position.set(0, -0.026, 0.055);
    cap.add(visor);
    cap.position.set(0, 0.096, -0.004);
    cap.scale.setScalar(1.3);
    cap.rotation.x = -0.18;
    // Grelot
    const bell = new THREE.Group();
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.011, 6, 22), lambert('#2a9d8f'));
    collar.rotation.x = tilt;
    bell.add(collar);
    const gold = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 8), new THREE.MeshStandardMaterial({ color: '#e8b830', metalness: 0.8, roughness: 0.3, emissive: '#3a2a00' }));
    gold.position.set(0, -0.078, 0.07);
    bell.add(gold);
    bell.position.copy(neck);

    // Bonnet de pêcheur
    const beanie = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), lambert('#d2553f'));
    dome.scale.set(1, 0.95, 1);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.078, 0.034, 16), lambert('#b5402e'));
    cuff.position.y = -0.006;
    const pompom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.022, 1), lambert('#f4efe4'));
    pompom.position.y = 0.07;
    beanie.add(dome, cuff, pompom);
    beanie.position.set(0, 0.092, -0.008);
    beanie.scale.setScalar(1.3);
    beanie.rotation.x = -0.18;
    // Médaille du Phare
    const medal = new THREE.Group();
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.011, 6, 22), lambert('#24345c'));
    strap.rotation.x = tilt;
    medal.add(strap);
    const goldMat = new THREE.MeshStandardMaterial({ color: '#f1c84b', metalness: 0.8, roughness: 0.3, emissive: '#3a2a00' });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.007, 18), goldMat);
    disc.rotation.x = Math.PI / 2 - 0.45;
    disc.position.set(0, -0.082, 0.072);
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.004), lambert('#c8323a'));
    mark.rotation.x = -0.45;
    mark.position.set(0, -0.08, 0.077);
    medal.add(disc, mark);
    medal.position.copy(neck);

    // Chapeau de paille
    const straw = new THREE.Group();
    const strawMat = lambert('#e3c67a');
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.008, 20), strawMat);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.064, 0.05, 16), strawMat);
    crown.position.y = 0.028;
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.014, 16), lambert('#c8323a'));
    ribbon.position.y = 0.01;
    straw.add(brim, crown, ribbon);
    straw.position.set(0, 0.1, -0.01);
    straw.scale.setScalar(1.25);
    straw.rotation.x = -0.15;
    // Cape étoilée
    const cape = new THREE.Group();
    const capeMat = new THREE.MeshLambertMaterial({ color: '#2b3a7a', side: THREE.DoubleSide });
    const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.17, 0.27, 18, 1, true, Math.PI * 0.4, Math.PI * 1.2), capeMat);
    cloth.rotation.x = Math.PI / 2;
    cloth.position.set(0, 0.3, 0.02);
    cape.add(cloth);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.012, 6, 22), lambert('#2b3a7a'));
    tie.rotation.x = tilt;
    tie.position.copy(neck);
    cape.add(tie);
    const starMat = new THREE.MeshStandardMaterial({ color: '#f1c84b', metalness: 0.6, roughness: 0.35, emissive: '#4a3600' });
    for (let i = 0; i < 6; i++) {
      const th = Math.PI * (0.65 + (i % 3) * 0.35);
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.014), starMat);
      star.position.set(Math.sin(th) * 0.162, -0.07 + Math.floor(i / 3) * 0.12, Math.cos(th) * 0.162);
      cloth.add(star);
    }

    // Foulard jaune (noué, pointe sur le poitrail)
    const scarfY = new THREE.Group();
    const yellow = lambert('#f2c14e');
    const ringY = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.018, 8, 22), yellow);
    ringY.rotation.x = tilt;
    scarfY.add(ringY);
    const tri = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.11, 3), yellow);
    tri.scale.set(1, 1, 0.25);
    tri.rotation.set(Math.PI - 0.5, 0, 0);
    tri.position.set(0, -0.07, 0.09);
    scarfY.add(tri);
    for (let i = 0; i < 4; i++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), lambert('#c8323a'));
      dot.position.set((i % 2 ? 1 : -1) * 0.018, -0.06 - Math.floor(i / 2) * 0.025, 0.1 - Math.floor(i / 2) * 0.012);
      scarfY.add(dot);
    }
    scarfY.position.copy(neck);
    // Lunettes d'aviateur (relevées sur le front)
    const goggles = new THREE.Group();
    const leather = lambert('#6b4a33');
    const strapG = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.009, 6, 24), leather);
    strapG.rotation.x = Math.PI / 2;
    goggles.add(strapG);
    const brass = new THREE.MeshStandardMaterial({ color: '#c9a227', metalness: 0.7, roughness: 0.35 });
    const lensMat = new THREE.MeshStandardMaterial({ color: '#7fd3e8', metalness: 0.2, roughness: 0.1, emissive: '#1c4a55' });
    for (const sx of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.022, 14), brass);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(sx * 0.03, 0.004, 0.072);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.019, 14), lensMat);
      lens.position.set(sx * 0.03, 0.004, 0.0835);
      goggles.add(rim, lens);
    }
    goggles.position.set(0, 0.07, 0.0);
    goggles.rotation.x = -0.35;
    goggles.scale.setScalar(1.25);

    this.acc = { echarpe: scarf, noeud: bow, casquette: cap, grelot: bell, bonnet: beanie, medaille: medal, paille: straw, cape, foulard: scarfY, lunettes: goggles };
    this.body.add(scarf, bow, bell, medal, cape, scarfY);
    this.head.add(cap, beanie, straw, goggles);
    for (const o of Object.values(this.acc)) o.visible = false;
  }

  /** Copie d'un accessoire (pour l'objet à ramasser dans le décor). */
  cloneAccessory(id: string): THREE.Object3D {
    const o = this.acc[id].clone();
    o.position.set(0, 0, 0);
    o.rotation.set(0, 0, 0);
    o.scale.setScalar(1.35);
    o.visible = true;
    return o;
  }

  setAccessories(equipped: string[]): void {
    for (const [id, o] of Object.entries(this.acc)) o.visible = equipped.includes(id);
  }

  /** speed01 : vitesse horizontale relative (0 à 1). */
  animate(dt: number, speed01: number, grounded: boolean, vy: number, landImpact: number): void {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    const s = clamp(speed01, 0, 1);
    this.speed = smooth(this.speed, s, 10, dt);
    this.vy = vy;
    // vitesse de rotation (pour courber la colonne dans les virages)
    let dy = this.root.rotation.y - this.lastYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.lastYaw = this.root.rotation.y;
    this.yawRate = smooth(this.yawRate, dt > 0 ? clamp(dy / dt, -8, 8) : 0, 8, dt);

    this.moveW = smooth(this.moveW, grounded && s > 0.03 ? 1 : 0, 8, dt);
    this.airW = smooth(this.airW, grounded ? 0 : 1, grounded ? 14 : 9, dt);
    const still = grounded && s < 0.03;
    this.idle = still ? this.idle + dt : 0;
    this.sitW = smooth(this.sitW, this.idle > 5 ? 1 : 0, this.idle > 5 ? 1.6 : 9, dt);
    if (landImpact > 0) this.squash = Math.min(1, landImpact * 0.09);
    this.squash = Math.max(0, this.squash - dt * 4);

    // cycle de marche : avance proportionnelle à la distance parcourue (pas de glissement)
    if (grounded) this.phase = (this.phase + (dt * this.speed * CAT_RUN * duty(this.speed)) / stride(this.speed)) % 1;

    // clignements, oreilles, regard
    this.nextBlink -= dt;
    if (this.nextBlink < 0) {
      this.blink = 0.14;
      this.nextBlink = 2.5 + Math.random() * 4;
    }
    this.blink = Math.max(0, this.blink - dt);
    this.earTwitch -= dt;
    if (this.earTwitch < -2.5 - Math.random() * 5) this.earTwitch = 0.18;
    this.nextLook -= dt;
    if (this.nextLook < 0) {
      this.lookTarget = still ? (Math.random() - 0.5) * 1.1 : 0;
      this.nextLook = 1.5 + Math.random() * 3;
    }
    this.lookYaw = smooth(this.lookYaw, still ? this.lookTarget : 0, 3, dt);

    this.pose();
  }

  /** Calcule la posture complète pour l'image courante. */
  private pose(): void {
    const t = this.time;
    const sp = this.speed;
    const mw = this.moveW;
    const air = this.airW;
    const sit = this.sitW * (1 - air);
    const gallop = clamp((sp - 0.55) / 0.35, 0, 1) * mw;
    const ph = this.phase * Math.PI * 2;

    // --- colonne : cambrure, flexion latérale, respiration
    const arch = Math.sin(ph * 2) * 0.022 * gallop + air * (this.vy > 0 ? -0.012 : 0.02) - this.squash * 0.02;
    const bend = clamp(this.yawRate * 0.022, -0.06, 0.06) * (1 - sit);
    const breath = 1 + Math.sin(t * (2.2 + sp * 4)) * (0.018 + (1 - mw) * 0.01);
    const stretch = 1 + air * (this.vy > 0 ? 0.05 : 0.02) + gallop * Math.cos(ph * 2) * 0.03;
    const off = (z: number) => {
      const u = z / 0.2;
      return { x: bend * u * u * 1.2, y: arch * (1 - u * u) };
    };
    const ctrl: Ring[] = SPINE.map(([z, y, rx, ry], i) => {
      const o = off(z);
      const chest = i >= 4 && i <= 5 ? breath : 1;
      return { x: o.x, y: y + o.y, z: z * stretch, rx: rx * chest, ry: ry * chest };
    });
    this.trunk.update(sampleRings(ctrl, this.trunk.ringCount, this.ringsTmp));

    // --- position du corps : tangage autour des hanches, assis, saut, réception
    const pitch = lerp(0, -0.6, sit) + air * clamp(-this.vy * 0.03, -0.3, 0.32) + gallop * Math.sin(ph * 2 + 0.6) * 0.05;
    const drop = -0.17 * sit - this.squash * 0.07 - mw * Math.abs(Math.sin(ph * 2)) * 0.008 * (1 - gallop) + gallop * Math.sin(ph * 2) * 0.012;
    const H = HIP;
    const cp = Math.cos(pitch);
    const sp2 = Math.sin(pitch);
    this.body.rotation.x = pitch;
    this.body.position.set(0, H.y + drop - (H.y * cp - H.z * sp2), H.z - (H.y * sp2 + H.z * cp));
    this.body.updateMatrix();
    this.inv.copy(this.body.matrix).invert();

    // --- tête : reste à peu près horizontale, regarde dans les virages
    const nk = off(HEAD_Z);
    this.head.position.set(nk.x * 1.3, HEAD_Y + nk.y, HEAD_Z * stretch);
    this.head.rotation.set(-pitch * 0.85 + 0.08 + air * 0.1 + Math.sin(t * 0.7) * 0.02 * (1 - mw), clamp(this.yawRate * 0.12, -0.45, 0.45) + this.lookYaw, 0);
    const bl = this.blink > 0 ? Math.sin((this.blink / 0.14) * Math.PI) : 0;
    for (const e of this.eyes) e.scale.y = EYE_H * (1 - bl * 0.92);
    this.ears.forEach((e, i) => {
      const tw = this.earTwitch > 0 && i === 0 ? 0.4 : 0;
      e.rotation.x = -0.12 - tw - air * 0.35 - gallop * 0.25;
    });
    this.whiskers.rotation.x = air * 0.15;

    // --- pattes : cibles dans le repère de la racine (sol = 0), puis cinématique inverse
    const offsets = [
      [lerp(0.25, 0.6, gallop), lerp(0.75, 0.5, gallop)], // avant gauche / droite
      [lerp(0.0, 0.1, gallop), lerp(0.5, 0.0, gallop)], // arrière gauche / droite
    ];
    const du = duty(sp);
    const st = stride(sp);
    const lift = 0.035 + sp * 0.05;
    const up = this.vy > 0 ? 1 : 0;
    for (const leg of this.legs) {
      const lp = (this.phase + offsets[leg.front ? 0 : 1][leg.side < 0 ? 0 : 1]) % 1;
      let fz: number;
      let fy = 0;
      if (lp < du) fz = st * (0.5 - lp / du);
      else {
        const u = (lp - du) / (1 - du);
        fz = st * (-0.5 + u);
        fy = Math.sin(u * Math.PI) * lift;
      }
      const restZ = leg.front ? SHOULDER_Z + 0.02 : HIP.z + 0.02;
      let tz = restZ + fz * mw;
      let ty = fy * mw;
      let beta = 0.22;
      // assis
      tz = lerp(tz, leg.front ? SHOULDER_Z + 0.06 : HIP.z + 0.13, sit);
      beta = lerp(beta, 1.38, sit);
      // en l'air : pattes avant repliées puis tendues vers la réception
      const az = leg.front ? lerp(SHOULDER_Z + 0.14, SHOULDER_Z + 0.06, up) : lerp(HIP.z + 0.02, HIP.z - 0.14, up);
      const ay = leg.front ? lerp(0.05, 0.14, up) : lerp(0.11, 0.1, up);
      tz = lerp(tz, az, air);
      ty = lerp(ty, ay, air);
      beta = lerp(beta, up ? -0.5 : 0.5, air);
      const tp = this.tmp.set(leg.hip.x, ty + (leg.front ? 0.026 : 0.02), tz).applyMatrix4(this.inv);
      const ho = off(leg.hip.z);
      const hip = new THREE.Vector3(leg.hip.x + ho.x, leg.hip.y + ho.y, leg.hip.z * stretch);
      // direction du coussinet (vers l'avant, tombante en l'air), dans le repère du corps
      const droop = air * (leg.front ? 0.6 : -0.2);
      const pawDir = new THREE.Vector3(0, -Math.sin(droop), Math.cos(droop)).transformDirection(this.inv);
      this.solveLeg(leg, hip, tp, beta + pitch, pawDir);
    }

    this.poseTail(sit, air, mw, gallop);
  }

  private solveLeg(leg: Leg, hip: THREE.Vector3, foot: THREE.Vector3, betaLocal: number, pawDir: THREE.Vector3): void {
    let tz = foot.z - hip.z;
    let ty = foot.y - hip.y;
    if (leg.m) {
      // le jarret est derrière et au-dessus du pied
      tz -= leg.m * Math.sin(betaLocal);
      ty += leg.m * Math.cos(betaLocal);
    }
    const a = leg.a;
    const b = leg.b;
    const d = clamp(Math.hypot(tz, ty), Math.abs(a - b) + 1e-3, a + b - 1e-4);
    const th = Math.atan2(tz, -ty);
    const A = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
    const p1 = leg.front ? th - A : th + A; // coude vers l'arrière, genou vers l'avant
    const kz = hip.z + a * Math.sin(p1);
    const ky = hip.y - a * Math.cos(p1);
    const p2 = Math.atan2(hip.z + tz - kz, -(hip.y + ty - ky));
    const x = hip.x;
    const pts: [number, number, number][] = [
      [x * 0.8, hip.y + (hip.y - ky) * 0.45 + 0.01, hip.z + (hip.z - kz) * 0.45],
      [x, hip.y, hip.z],
      [x, ky, kz],
    ];
    const jz = kz + b * Math.sin(p2);
    const jy = ky - b * Math.cos(p2);
    if (leg.m) pts.push([x, jy, jz]);
    pts.push([x, foot.y, foot.z]);
    leg.paw.position.set(x, foot.y + pawDir.y * 0.014 - 0.006, foot.z + pawDir.z * 0.014);
    leg.paw.rotation.x = Math.atan2(-pawDir.y, pawDir.z);
    leg.ctrl.length = 0;
    pts.forEach((p, i) => leg.ctrl.push({ x: p[0], y: p[1], z: p[2], rx: leg.radii[i][0], ry: leg.radii[i][1] }));
    leg.tube.update(sampleRings(leg.ctrl, leg.tube.ringCount, this.ringsTmp));
  }

  private poseTail(sit: number, air: number, mw: number, gallop: number): void {
    const t = this.time;
    const n = 9;
    const segLen = 0.04;
    // angle de départ (0 = horizontal vers l'arrière, positif = vers le haut)
    let pitch = lerp(lerp(-0.85, 0.95, mw), 0.15, gallop);
    pitch = lerp(pitch, 0.35, air);
    pitch = lerp(pitch, -1.1, sit);
    const curl = lerp(lerp(0.2, 0.06, mw), -0.04, gallop) * (1 - sit) - air * 0.05;
    const tipCurl = lerp(0.35, 0.5, mw) * (1 - gallop) * (1 - sit);
    let yaw = 0;
    let x = 0, y = 0.3, z = -0.17;
    const ctrl: Ring[] = [];
    const m = this.body.matrix;
    const pt = this.tmp;
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const r = lerp(0.046, 0.034, f) * (i === 0 ? 1.1 : 1);
      ctrl.push({ x, y, z, rx: r, ry: r });
      const sway = Math.sin(t * (1.5 + mw * 1.5) - i * 0.55) * (0.05 + f * 0.12) * (1 - sit * 0.6);
      yaw += sway + sit * 0.32 + clamp(-this.yawRate * 0.02, -0.08, 0.08);
      pitch += curl + (f > 0.6 ? tipCurl : 0) + Math.sin(t * 2.1 - i * 0.4) * 0.03;
      x += Math.sin(yaw) * Math.cos(pitch) * segLen;
      y += Math.sin(pitch) * segLen;
      z -= Math.cos(yaw) * Math.cos(pitch) * segLen;
      if (sit > 0.01) {
        // assis, la queue repose sur le sol
        pt.set(x, y, z).applyMatrix4(m);
        if (pt.y < 0.025) {
          pt.y = lerp(pt.y, 0.025, sit);
          pt.applyMatrix4(this.inv);
          x = pt.x;
          y = pt.y;
          z = pt.z;
          pitch = lerp(pitch, Math.min(pitch, 0) * 0.3, sit);
        }
      }
    }
    this.tail.update(sampleRings(ctrl, this.tail.ringCount, this.ringsTmp));
  }
}
