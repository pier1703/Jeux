// Caméra à la troisième personne : suit le chat, se tourne au doigt/à la souris, évite de traverser les murs.
import * as THREE from 'three';
import type { Box } from './physics';

export class CameraRig {
  yaw = 0;
  pitch = 0.32;
  distance = 3.2;
  private curDist = 4.2;
  private target = new THREE.Vector3();
  private ray = new THREE.Ray();
  private box3 = new THREE.Box3();
  private hit = new THREE.Vector3();

  constructor(readonly camera: THREE.PerspectiveCamera, private boxes: () => Box[]) {}

  snap(x: number, y: number, z: number): void {
    this.target.set(x, y + 0.45, z);
    this.curDist = this.distance;
  }

  /** Vecteurs avant/droite au sol pour diriger le chat par rapport à la caméra. */
  basis(): { fx: number; fz: number; rx: number; rz: number } {
    return { fx: -Math.sin(this.yaw), fz: -Math.cos(this.yaw), rx: Math.cos(this.yaw), rz: -Math.sin(this.yaw) };
  }

  update(dt: number, cat: { x: number; y: number; z: number }, look: { x: number; y: number }, zoom: number, autoFollow: { heading: number; amount: number }): void {
    this.yaw -= look.x * 0.0055;
    this.pitch = THREE.MathUtils.clamp(this.pitch + look.y * 0.004, -0.15, 1.15);
    this.distance = THREE.MathUtils.clamp(this.distance + zoom * 0.4, 1.6, 7);

    // Recentrage doux derrière le chat quand il avance et qu'on ne touche pas à la caméra
    if (autoFollow.amount > 0) {
      const desired = autoFollow.heading + Math.PI;
      let d = desired - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 0.9) * autoFollow.amount;
    }

    // Cible lissée (un peu plus lente en vertical pour éviter les secousses aux sauts)
    const ty = cat.y + 0.45;
    this.target.x += (cat.x - this.target.x) * Math.min(1, dt * 12);
    this.target.z += (cat.z - this.target.z) * Math.min(1, dt * 12);
    this.target.y += (ty - this.target.y) * Math.min(1, dt * 6);

    const cp = Math.cos(this.pitch);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);

    // Collision caméra : rayon de la cible vers la caméra
    let maxD = this.distance;
    this.ray.set(this.target, dir);
    for (const b of this.boxes()) {
      if (!b.cam) continue;
      this.box3.min.set(b.min[0], b.min[1], b.min[2]);
      this.box3.max.set(b.max[0], b.max[1], b.max[2]);
      if (this.box3.containsPoint(this.target)) continue;
      if (this.ray.intersectBox(this.box3, this.hit)) {
        const d = this.hit.distanceTo(this.target) - 0.25;
        if (d < maxD) maxD = Math.max(0.6, d);
      }
    }
    if (maxD < this.curDist) this.curDist = maxD;
    else this.curDist += (maxD - this.curDist) * Math.min(1, dt * 3);

    const cam = this.camera;
    cam.position.copy(this.target).addScaledVector(dir, this.curDist);
    // jamais sous les pattes du chat (le sol peut être à n'importe quelle altitude : ville, port…)
    const floor = Math.min(cat.y, this.target.y - 0.45) + 0.25;
    if (cam.position.y < floor) cam.position.y = floor;
    cam.lookAt(this.target);
  }
}
