// Commandes : clavier/souris (ordinateur) et tactile (tablette : joystick à gauche, caméra à droite).
export class Input {
  /** Direction voulue : x = droite, y = avant (de -1 à 1). */
  move = { x: 0, y: 0 };
  /** Rotation de caméra accumulée depuis la dernière lecture (en pixels). */
  look = { x: 0, y: 0 };
  zoom = 0;
  jumpPressed = false;
  actPressed = false;
  pausePressed = false;
  touchMode = false;
  enabled = true;
  /** Secondes depuis la dernière action de caméra manuelle. */
  sinceLook = 99;

  private keys = new Set<string>();
  private stickId: number | null = null;
  private stickOrigin = { x: 0, y: 0 };
  private stick = { x: 0, y: 0 };
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  private mouseDown = false;
  private onTouchModeChange: (on: boolean) => void = () => {};

  constructor(canvas: HTMLCanvasElement, private ui: { base: HTMLElement; knob: HTMLElement; jump: HTMLElement; act: HTMLElement }) {
    addEventListener('keydown', (e) => this.onKey(e, true));
    addEventListener('keyup', (e) => this.onKey(e, false));
    addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    addEventListener('pointermove', (e) => this.onMoveEvt(e));
    addEventListener('pointerup', (e) => this.onUp(e));
    addEventListener('pointercancel', (e) => this.onUp(e));
    canvas.addEventListener('wheel', (e) => {
      this.zoom += Math.sign(e.deltaY);
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    const press = (el: HTMLElement, fn: () => void) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.setTouchMode(e.pointerType !== 'mouse' || this.touchMode);
        el.classList.add('down');
        fn();
      });
      const up = () => el.classList.remove('down');
      el.addEventListener('pointerup', up);
      el.addEventListener('pointerleave', up);
      el.addEventListener('pointercancel', up);
    };
    press(ui.jump, () => (this.jumpPressed = true));
    press(ui.act, () => (this.actPressed = true));
  }

  onTouchMode(fn: (on: boolean) => void): void {
    this.onTouchModeChange = fn;
  }

  setTouchMode(on: boolean): void {
    if (on === this.touchMode) return;
    this.touchMode = on;
    this.onTouchModeChange(on);
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (down) {
      if (e.code === 'Space' && !e.repeat) this.jumpPressed = true;
      if ((e.code === 'KeyE' || e.code === 'Enter') && !e.repeat) this.actPressed = true;
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) this.pausePressed = true;
      this.setTouchMode(false);
    }
    if (down) this.keys.add(e.code);
    else this.keys.delete(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.enabled) e.preventDefault();
  }

  private onDown(e: PointerEvent): void {
    if (e.pointerType === 'mouse') {
      this.setTouchMode(false);
      this.mouseDown = true;
      this.lookLast = { x: e.clientX, y: e.clientY };
      return;
    }
    this.setTouchMode(true);
    e.preventDefault();
    const leftSide = e.clientX < innerWidth * 0.42;
    if (leftSide && this.stickId === null) {
      this.stickId = e.pointerId;
      this.stickOrigin = { x: e.clientX, y: e.clientY };
      this.stick = { x: 0, y: 0 };
      this.ui.base.style.left = `${e.clientX}px`;
      this.ui.base.style.top = `${e.clientY}px`;
      this.ui.base.classList.add('active');
      this.ui.knob.style.transform = 'translate(-50%, -50%)';
    } else if (this.lookId === null) {
      this.lookId = e.pointerId;
      this.lookLast = { x: e.clientX, y: e.clientY };
    }
  }

  private onMoveEvt(e: PointerEvent): void {
    if (e.pointerType === 'mouse') {
      if (!this.mouseDown) return;
      this.look.x += e.clientX - this.lookLast.x;
      this.look.y += e.clientY - this.lookLast.y;
      this.lookLast = { x: e.clientX, y: e.clientY };
      this.sinceLook = 0;
      return;
    }
    if (e.pointerId === this.stickId) {
      const R = Math.min(70, innerHeight * 0.09);
      let dx = e.clientX - this.stickOrigin.x;
      let dy = e.clientY - this.stickOrigin.y;
      const len = Math.hypot(dx, dy);
      if (len > R) {
        dx = (dx / len) * R;
        dy = (dy / len) * R;
      }
      this.stick = { x: dx / R, y: -dy / R };
      this.ui.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    } else if (e.pointerId === this.lookId) {
      this.look.x += (e.clientX - this.lookLast.x) * 1.4;
      this.look.y += (e.clientY - this.lookLast.y) * 1.4;
      this.lookLast = { x: e.clientX, y: e.clientY };
      this.sinceLook = 0;
    }
  }

  private onUp(e: PointerEvent): void {
    if (e.pointerType === 'mouse') {
      this.mouseDown = false;
      return;
    }
    if (e.pointerId === this.stickId) {
      this.stickId = null;
      this.stick = { x: 0, y: 0 };
      this.ui.base.classList.remove('active');
    }
    if (e.pointerId === this.lookId) this.lookId = null;
  }

  /** À appeler une fois par image. */
  update(dt: number): void {
    this.sinceLook += dt;
    const k = this.keys;
    let x = 0, y = 0;
    // e.code suit la position physique : W/A/S/D = Z/Q/S/D sur un clavier AZERTY
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (x || y) {
      const l = Math.hypot(x, y);
      this.move = { x: x / l, y: y / l };
    } else {
      // petite zone morte, puis réponse progressive
      const m = Math.hypot(this.stick.x, this.stick.y);
      const f = m < 0.12 ? 0 : Math.min(1, (m - 0.12) / 0.75) / m;
      this.move = { x: this.stick.x * f, y: this.stick.y * f };
    }
    if (!this.enabled) this.move = { x: 0, y: 0 };
  }

  consume(): { jump: boolean; act: boolean; pause: boolean; look: { x: number; y: number }; zoom: number } {
    const r = { jump: this.jumpPressed, act: this.actPressed, pause: this.pausePressed, look: { ...this.look }, zoom: this.zoom };
    this.jumpPressed = this.actPressed = this.pausePressed = false;
    this.look = { x: 0, y: 0 };
    this.zoom = 0;
    return r;
  }

  resetTouches(): void {
    this.stickId = null;
    this.lookId = null;
    this.stick = { x: 0, y: 0 };
    this.mouseDown = false;
    this.keys.clear();
    this.ui.base.classList.remove('active');
  }
}
