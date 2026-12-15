// Déplacement du chat contre des boîtes alignées sur les axes (léger et fiable sur tablette).
export interface Box {
  min: [number, number, number];
  max: [number, number, number];
  /** Bloque le chat. */
  solid: boolean;
  /** Bloque la caméra (les murs de brume ne la bloquent pas). */
  cam: boolean;
  tag?: string;
}

export const PHYS = {
  radius: 0.26,
  height: 0.55,
  runSpeed: 5.2,
  groundAccel: 34,
  airAccel: 14,
  gravity: 24,
  jumpSpeed: 8.8,
  stepHeight: 0.32,
  /** Hauteur maximale d'un rebord que le chat agrippe et escalade en l'air. */
  mantleHeight: 0.7,
  coyoteTime: 0.12,
  jumpBuffer: 0.15,
};

const EPS = 1e-4;

export class CatBody {
  pos = { x: 0, y: 0, z: 0 };
  vel = { x: 0, y: 0, z: 0 };
  onGround = false;
  /** Vitesse verticale au dernier atterrissage (pour l'animation). */
  landImpact = 0;
  justJumped = false;
  private sinceGround = 0;
  private jumpQueued = 0;

  constructor(private boxes: Box[]) {}

  setBoxes(boxes: Box[]): void {
    this.boxes = boxes;
  }

  requestJump(): void {
    this.jumpQueued = PHYS.jumpBuffer;
  }

  /** wishX / wishZ : direction voulue dans le monde, longueur 0 à 1. */
  update(dt: number, wishX: number, wishZ: number): void {
    this.justJumped = false;
    this.landImpact = 0;
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) this.step(h, wishX, wishZ);
  }

  private step(dt: number, wishX: number, wishZ: number): void {
    const v = this.vel;
    // Accélération horizontale vers la vitesse voulue
    const accel = this.onGround ? PHYS.groundAccel : PHYS.airAccel;
    const tx = wishX * PHYS.runSpeed;
    const tz = wishZ * PHYS.runSpeed;
    v.x = approach(v.x, tx, accel * dt);
    v.z = approach(v.z, tz, accel * dt);

    // Saut (avec tolérance juste après avoir quitté un rebord)
    this.sinceGround = this.onGround ? 0 : this.sinceGround + dt;
    if (this.jumpQueued > 0) {
      this.jumpQueued -= dt;
      if (this.sinceGround < PHYS.coyoteTime) {
        v.y = PHYS.jumpSpeed;
        this.onGround = false;
        this.sinceGround = PHYS.coyoteTime;
        this.jumpQueued = 0;
        this.justJumped = true;
      }
    }

    v.y -= PHYS.gravity * dt;
    if (v.y < -30) v.y = -30;

    const wasGround = this.onGround;
    this.moveAxis(0, v.x * dt, wasGround);
    this.moveAxis(2, v.z * dt, wasGround);
    this.moveVertical(v.y * dt);
  }

  private overlaps(b: Box): boolean {
    const p = this.pos;
    const r = PHYS.radius;
    return (
      p.x + r > b.min[0] + EPS && p.x - r < b.max[0] - EPS &&
      p.y + PHYS.height > b.min[1] + EPS && p.y < b.max[1] - EPS &&
      p.z + r > b.min[2] + EPS && p.z - r < b.max[2] - EPS
    );
  }

  private moveAxis(axis: 0 | 2, d: number, grounded: boolean): void {
    if (d === 0) return;
    const key = axis === 0 ? 'x' : 'z';
    this.pos[key] += d;
    for (const b of this.boxes) {
      if (!b.solid || !this.overlaps(b)) continue;
      const rise = b.max[1] - this.pos.y;
      if (grounded && rise <= PHYS.stepHeight && this.fitsAt(b.max[1])) {
        this.pos.y = b.max[1]; // petite marche
        continue;
      }
      if (!grounded && rise > 0 && rise <= PHYS.mantleHeight && this.vel.y < 3 && this.fitsAt(b.max[1])) {
        this.pos.y = b.max[1]; // le chat s'agrippe au rebord et se hisse
        this.vel.y = 0;
        this.onGround = true;
        continue;
      }
      // Repousser hors de la boîte
      if (d > 0) this.pos[key] = b.min[axis] - PHYS.radius;
      else this.pos[key] = b.max[axis] + PHYS.radius;
      this.vel[key] = 0;
    }
  }

  /** Vérifie que le chat tiendrait debout à la hauteur y sans toucher le plafond. */
  private fitsAt(y: number): boolean {
    const old = this.pos.y;
    this.pos.y = y;
    let ok = true;
    for (const b of this.boxes) {
      if (b.solid && this.overlaps(b)) {
        ok = false;
        break;
      }
    }
    this.pos.y = old;
    return ok;
  }

  private moveVertical(d: number): void {
    this.pos.y += d;
    this.onGround = false;
    for (const b of this.boxes) {
      if (!b.solid || !this.overlaps(b)) continue;
      if (d <= 0) {
        if (this.vel.y < -6) this.landImpact = -this.vel.y;
        this.pos.y = b.max[1];
        this.vel.y = 0;
        this.onGround = true;
      } else {
        this.pos.y = b.min[1] - PHYS.height;
        this.vel.y = 0;
      }
    }
  }

  /** Hauteur du sol sous le chat (pour l'ombre). */
  groundBelow(): number {
    const p = this.pos;
    let best = -50;
    for (const b of this.boxes) {
      if (!b.solid || !b.cam) continue;
      if (p.x < b.min[0] || p.x > b.max[0] || p.z < b.min[2] || p.z > b.max[2]) continue;
      if (b.max[1] <= p.y + 0.05 && b.max[1] > best) best = b.max[1];
    }
    return best;
  }
}

function approach(v: number, target: number, step: number): number {
  return v < target ? Math.min(v + step, target) : Math.max(v - step, target);
}
