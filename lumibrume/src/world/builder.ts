// Construit le décor statique en un seul maillage (couleurs par sommet) pour un rendu rapide sur tablette.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Box } from '../physics';

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();

export function makePrism(w: number, h: number, len: number): THREE.BufferGeometry {
  // Prisme triangulaire (toit à deux pans) : base w (axe x), hauteur h (axe y), longueur len (axe z), base à y=0.
  const x = w / 2, z = len / 2;
  const v = [
    // pignon avant
    -x, 0, z, x, 0, z, 0, h, z,
    // pignon arrière
    x, 0, -z, -x, 0, -z, 0, h, -z,
    // pan gauche
    -x, 0, -z, -x, 0, z, 0, h, z, -x, 0, -z, 0, h, z, 0, h, -z,
    // pan droit
    x, 0, z, x, 0, -z, 0, h, -z, x, 0, z, 0, h, -z, 0, h, z,
    // dessous
    -x, 0, -z, x, 0, -z, x, 0, z, -x, 0, -z, x, 0, z, -x, 0, z,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

export interface BoxOpts {
  solid?: boolean;
  cam?: boolean;
  visible?: boolean;
  tag?: string;
}

export class WorldBuilder {
  readonly boxes: Box[] = [];
  private parts: THREE.BufferGeometry[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();

  /** Ajoute une géométrie au maillage statique. */
  add(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, color: THREE.ColorRepresentation): void {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()) as THREE.BufferGeometry;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(matrix);
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.parts.push(g);
  }

  /** Pavé de (x0,y0,z0) à (x1,y1,z1). Solide et bloquant la caméra par défaut. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: THREE.ColorRepresentation, o: BoxOpts = {}): void {
    const [ax, bx] = x0 < x1 ? [x0, x1] : [x1, x0];
    const [ay, by] = y0 < y1 ? [y0, y1] : [y1, y0];
    const [az, bz] = z0 < z1 ? [z0, z1] : [z1, z0];
    if (o.visible !== false) {
      this.m.compose(
        new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2),
        this.q.identity(),
        new THREE.Vector3(bx - ax, by - ay, bz - az),
      );
      this.add(UNIT_BOX, this.m, color);
    }
    if (o.solid !== false) this.collider(ax, ay, az, bx, by, bz, o);
  }

  /** Décor seul (pas de collision). */
  deco(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: THREE.ColorRepresentation): void {
    this.box(x0, y0, z0, x1, y1, z1, color, { solid: false });
  }

  collider(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: BoxOpts = {}): Box {
    const b: Box = {
      min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)],
      max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)],
      solid: true,
      cam: o.cam !== false,
      tag: o.tag,
    };
    this.boxes.push(b);
    return b;
  }

  /** Forme quelconque posée en (x,y,z), tournée (rx,ry,rz), mise à l'échelle. */
  shape(geo: THREE.BufferGeometry, x: number, y: number, z: number, color: THREE.ColorRepresentation, rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]): void {
    this.e.set(rot[0], rot[1], rot[2]);
    this.m.compose(new THREE.Vector3(x, y, z), this.q.setFromEuler(this.e), new THREE.Vector3(...scale));
    this.add(geo, this.m, color);
  }

  build(material: THREE.Material): THREE.Mesh {
    const merged = mergeGeometries(this.parts, false);
    if (!merged) throw new Error('Fusion du décor impossible');
    merged.computeBoundingSphere();
    for (const p of this.parts) p.dispose();
    this.parts = [];
    const mesh = new THREE.Mesh(merged, material);
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

/** Générateur pseudo-aléatoire reproductible (même ville à chaque lancement). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
