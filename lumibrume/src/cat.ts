// Modèle 3D du chat (formes simples, style « low-poly ») et son animation.
import * as THREE from 'three';

export const COATS: Record<string, { label: string; body: string; dark: string; light: string; eye: string }> = {
  roux: { label: 'Roux', body: '#e3893a', dark: '#b4622a', light: '#f7d9b3', eye: '#b6e35a' },
  gris: { label: 'Gris', body: '#8e93a3', dark: '#646979', light: '#dfe2ea', eye: '#f2c94c' },
  noir: { label: 'Noir', body: '#2e2c38', dark: '#1d1b24', light: '#55525f', eye: '#ffd54a' },
  creme: { label: 'Crème', body: '#efdcbc', dark: '#c9a982', light: '#fff6e8', eye: '#5bc0eb' },
};

export const ACCESSORIES: Record<string, { label: string; slot: 'cou' | 'tete' | 'collier'; desc: string }> = {
  echarpe: { label: 'Écharpe rouge', slot: 'cou', desc: 'Trouvée dans la cour secrète.' },
  noeud: { label: 'Nœud papillon', slot: 'cou', desc: 'Caché près de la falaise.' },
  casquette: { label: 'Casquette de marin', slot: 'tete', desc: 'Oubliée sur un toit.' },
  grelot: { label: 'Grelot doré', slot: 'collier', desc: 'Récompense des trois lanternes.' },
};

const lambert = (color: string, emissive?: string) =>
  new THREE.MeshLambertMaterial({ color, emissive: emissive ?? '#000000' });

export class CatModel {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private legs: THREE.Group[] = [];
  private tail: THREE.Group[] = [];
  private acc: Record<string, THREE.Object3D> = {};
  private mats: { body: THREE.MeshLambertMaterial; dark: THREE.MeshLambertMaterial; light: THREE.MeshLambertMaterial; eye: THREE.MeshLambertMaterial };
  private phase = 0;
  private time = 0;
  private squash = 0;
  private earTwitch = 0;

  constructor(coat: string) {
    const c = COATS[coat] ?? COATS.roux;
    this.mats = { body: lambert(c.body), dark: lambert(c.dark), light: lambert(c.light), eye: lambert('#111111', c.eye) };
    const ico = new THREE.SphereGeometry(1, 20, 14);
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number], s: [number, number, number], r: [number, number, number] = [0, 0, 0]) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(...p);
      o.scale.set(...s);
      o.rotation.set(...r);
      return o;
    };

    this.root.add(this.body);
    // Corps
    this.body.add(mesh(ico, this.mats.body, [0, 0.3, 0], [0.17, 0.15, 0.31]));
    this.body.add(mesh(ico, this.mats.light, [0, 0.25, 0.1], [0.12, 0.1, 0.18]));
    // Rayures
    for (let i = 0; i < 3; i++) this.body.add(mesh(new THREE.BoxGeometry(1, 1, 1), this.mats.dark, [0, 0.43, -0.12 + i * 0.11], [0.2, 0.03, 0.045], [0.1, 0, 0]));
    // Tête
    this.head.position.set(0, 0.43, 0.29);
    this.body.add(this.head);
    this.head.add(mesh(ico, this.mats.body, [0, 0, 0], [0.14, 0.125, 0.13]));
    this.head.add(mesh(ico, this.mats.light, [0, -0.035, 0.1], [0.075, 0.055, 0.05]));
    this.head.add(mesh(new THREE.SphereGeometry(1, 6, 4), lambert('#e7808f'), [0, -0.005, 0.145], [0.018, 0.013, 0.012]));
    for (const sx of [-1, 1]) {
      this.head.add(mesh(new THREE.SphereGeometry(1, 8, 6), this.mats.eye, [sx * 0.055, 0.025, 0.105], [0.028, 0.034, 0.02]));
      this.head.add(mesh(new THREE.SphereGeometry(1, 6, 4), lambert('#ffffff', '#ffffff'), [sx * 0.05, 0.038, 0.122], [0.007, 0.007, 0.005]));
      const ear = mesh(new THREE.ConeGeometry(1, 1, 4), this.mats.body, [sx * 0.075, 0.12, -0.01], [0.055, 0.11, 0.04], [0, 0, -sx * 0.25]);
      ear.add(mesh(new THREE.ConeGeometry(1, 1, 4), lambert('#f0a3a8'), [0, -0.08, 0.35], [0.55, 0.7, 0.4]));
      ear.name = 'ear';
      this.head.add(ear);
      // moustaches
      for (let k = 0; k < 3; k++) {
        const wh = mesh(new THREE.BoxGeometry(1, 1, 1), lambert('#f4f0e6'), [sx * 0.1, -0.03 + k * 0.012, 0.115], [0.13, 0.004, 0.004], [0, sx * 0.25, sx * (0.12 - k * 0.12)]);
        this.head.add(wh);
      }
    }
    // Pattes (pivot à la hanche)
    const legGeo = new THREE.CylinderGeometry(0.04, 0.035, 0.22, 6);
    const pawGeo = new THREE.SphereGeometry(0.045, 6, 4);
    for (const [x, z] of [[-0.085, 0.18], [0.085, 0.18], [-0.085, -0.18], [0.085, -0.18]]) {
      const g = new THREE.Group();
      g.position.set(x, 0.26, z);
      g.add(mesh(legGeo, this.mats.body, [0, -0.11, 0], [1, 1, 1]));
      g.add(mesh(pawGeo, this.mats.light, [0, -0.225, 0.01], [1, 0.6, 1.2]));
      this.body.add(g);
      this.legs.push(g);
    }
    // Queue (segments chaînés)
    let parent: THREE.Object3D = this.body;
    const segGeo = new THREE.CylinderGeometry(0.03, 0.035, 0.1, 6);
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      if (i === 0) g.position.set(0, 0.36, -0.28);
      else g.position.set(0, 0.09, 0);
      g.add(mesh(segGeo, i === 5 ? this.mats.dark : this.mats.body, [0, 0.045, 0], [1, 1, 1]));
      parent.add(g);
      parent = g;
      this.tail.push(g);
    }
    this.buildAccessories();
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
  }

  setCoat(coat: string): void {
    const c = COATS[coat] ?? COATS.roux;
    this.mats.body.color.set(c.body);
    this.mats.dark.color.set(c.dark);
    this.mats.light.color.set(c.light);
    this.mats.eye.emissive.set(c.eye);
  }

  private buildAccessories(): void {
    // Écharpe
    const scarf = new THREE.Group();
    const red = lambert('#d63a3a');
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.035, 6, 12), red);
    ring.rotation.x = Math.PI / 2 - 0.5;
    scarf.add(ring);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.025), red);
    tail.position.set(0.06, -0.09, 0.07);
    tail.rotation.z = 0.25;
    scarf.add(tail);
    scarf.position.set(0, 0.38, 0.22);
    // Nœud papillon
    const bow = new THREE.Group();
    const blue = lambert('#2f6fd6');
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.08, 4), blue);
      c.rotation.z = sx * Math.PI / 2;
      c.position.x = sx * 0.04;
      bow.add(c);
    }
    bow.add(new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), blue));
    bow.position.set(0, 0.33, 0.37);
    // Casquette
    const cap = new THREE.Group();
    const navy = lambert('#24345c');
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.115, 0.07, 10), navy);
    cap.add(capTop);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.117, 0.117, 0.025, 10), lambert('#f4f1e8'));
    band.position.y = -0.025;
    cap.add(band);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.015, 10, 1, false, -Math.PI / 2, Math.PI), lambert('#141c33'));
    visor.position.set(0, -0.03, 0.07);
    cap.add(visor);
    cap.position.set(0, 0.115, 0.0);
    cap.rotation.x = -0.15;
    // Grelot
    const bell = new THREE.Group();
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 4, 12), lambert('#2a9d8f'));
    collar.rotation.x = Math.PI / 2 - 0.5;
    bell.add(collar);
    const gold = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), lambert('#f2c230', '#5a4200'));
    gold.position.set(0, -0.07, 0.065);
    bell.add(gold);
    bell.position.set(0, 0.37, 0.22);

    this.acc = { echarpe: scarf, noeud: bow, casquette: cap, grelot: bell };
    this.body.add(scarf, bow, bell);
    this.head.add(cap);
    for (const o of Object.values(this.acc)) o.visible = false;
  }

  /** Copie d'un accessoire (pour l'objet à ramasser dans le décor). */
  cloneAccessory(id: string): THREE.Object3D {
    const o = this.acc[id].clone();
    o.position.set(0, 0, 0);
    o.rotation.set(0, 0, 0);
    o.visible = true;
    return o;
  }

  setAccessories(equipped: string[]): void {
    for (const [id, o] of Object.entries(this.acc)) o.visible = equipped.includes(id);
  }

  /** speed01 : vitesse horizontale relative (0 à 1). */
  animate(dt: number, speed01: number, grounded: boolean, vy: number, landImpact: number): void {
    this.time += dt;
    const s = Math.min(1, speed01);
    this.phase += dt * (4 + s * 12) * (s > 0.05 ? 1 : 0);
    if (landImpact > 0) this.squash = Math.min(0.25, landImpact * 0.02);
    this.squash = Math.max(0, this.squash - dt * 1.5);
    this.body.scale.set(1 + this.squash * 0.5, 1 - this.squash, 1 + this.squash * 0.3);

    const legs = this.legs;
    if (grounded) {
      const a = Math.sin(this.phase) * 0.75 * s;
      legs[0].rotation.x = lerp(legs[0].rotation.x, a, 0.5);
      legs[3].rotation.x = lerp(legs[3].rotation.x, a, 0.5);
      legs[1].rotation.x = lerp(legs[1].rotation.x, -a, 0.5);
      legs[2].rotation.x = lerp(legs[2].rotation.x, -a, 0.5);
      this.body.position.y = Math.abs(Math.sin(this.phase)) * 0.025 * s;
      this.body.rotation.x = lerp(this.body.rotation.x, 0, 0.2);
    } else {
      const stretch = vy > 0 ? 0.9 : 0.5;
      legs[0].rotation.x = lerp(legs[0].rotation.x, -stretch, 0.25);
      legs[1].rotation.x = lerp(legs[1].rotation.x, -stretch, 0.25);
      legs[2].rotation.x = lerp(legs[2].rotation.x, stretch, 0.25);
      legs[3].rotation.x = lerp(legs[3].rotation.x, stretch, 0.25);
      this.body.rotation.x = lerp(this.body.rotation.x, THREE.MathUtils.clamp(-vy * 0.04, -0.35, 0.35), 0.2);
      this.body.position.y = 0;
    }
    // Queue : dressée en marchant, balancement doux
    const up = grounded ? 0.5 + s * 0.4 : 0.2;
    this.tail.forEach((seg, i) => {
      const base = i === 0 ? -1.3 + up : 0.12 + (grounded ? 0.05 : -0.05);
      seg.rotation.x = base + Math.sin(this.time * 2 + i * 0.6) * 0.08;
      seg.rotation.z = Math.sin(this.time * (1.4 + s) + i * 0.5) * (0.12 + (1 - s) * 0.1);
    });
    // Tête et oreilles
    this.head.rotation.y = Math.sin(this.time * 0.5) * 0.15 * (1 - s);
    this.earTwitch -= dt;
    if (this.earTwitch < -3 - Math.random() * 4) this.earTwitch = 0.15;
    const ear = this.earTwitch > 0 ? 0.35 : 0;
    this.head.children.filter((c) => c.name === 'ear').forEach((e, i) => (e.rotation.x = i === 0 ? -ear : 0));
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
