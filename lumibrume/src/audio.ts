// Sons synthétisés en direct avec la Web Audio API : aucun fichier, aucun appel réseau.
type Wave = OscillatorType;

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambGain: GainNode | null = null;
  private muted = false;
  private musicTimer = 0;
  private musicOn = false;
  private noiseBuf: AudioBuffer | null = null;

  /** À appeler lors d'un geste de l'utilisateur (règle des navigateurs pour l'audio). */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(this.ctx.destination);
      this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        // bruit « brun » : doux comme le vent
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        d[i] = last * 3.5;
      }
      this.startAmbience();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** Suspend tout quand l'onglet est caché (économie de batterie). */
  pause(p: boolean): void {
    if (!this.ctx) return;
    if (p) this.ctx.suspend().catch(() => {});
    else this.ctx.resume().catch(() => {});
  }

  private tone(freq: number, dur: number, opts: { type?: Wave; vol?: number; delay?: number; to?: number; attack?: number } = {}): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t0 = this.ctx.currentTime + (opts.delay ?? 0);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = opts.type ?? 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
    const v = opts.vol ?? 0.2;
    const a = opts.attack ?? 0.01;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  private noise(dur: number, freq: number, vol: number, q = 1, delay = 0): void {
    if (!this.ctx || !this.master || !this.noiseBuf || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0, Math.random());
    src.stop(t0 + dur + 0.05);
  }

  jump(): void {
    this.tone(330, 0.14, { type: 'triangle', to: 520, vol: 0.06 });
  }

  land(strength: number): void {
    this.noise(0.12, 260, Math.min(0.5, 0.15 + strength * 0.03), 0.8);
  }

  croquette(): void {
    this.tone(880, 0.12, { type: 'triangle', vol: 0.12 });
    this.tone(1320, 0.18, { type: 'triangle', vol: 0.1, delay: 0.07 });
  }

  accessory(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, { type: 'triangle', vol: 0.11, delay: i * 0.08 }));
  }

  lantern(): void {
    [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.9, { type: 'sine', vol: 0.12, delay: i * 0.11, attack: 0.02 }));
    this.tone(196, 1.6, { type: 'triangle', vol: 0.08, attack: 0.1 });
  }

  right(): void {
    this.tone(660, 0.15, { type: 'triangle', vol: 0.13 });
    this.tone(990, 0.3, { type: 'triangle', vol: 0.12, delay: 0.1 });
  }

  wrong(): void {
    this.tone(300, 0.22, { type: 'sine', vol: 0.12, to: 220 });
  }

  click(): void {
    this.tone(1200, 0.05, { type: 'sine', vol: 0.05 });
  }

  splash(): void {
    this.noise(0.6, 900, 0.35, 0.6);
    this.noise(0.4, 2200, 0.15, 1, 0.08);
  }

  meow(): void {
    // petit « miaou » : glissando doux avec un léger vibrato de formant
    this.tone(520, 0.12, { type: 'triangle', vol: 0.08, to: 760 });
    this.tone(760, 0.35, { type: 'triangle', vol: 0.08, to: 430, delay: 0.1 });
  }

  /** Vent doux en boucle + boîte à musique très discrète. */
  private startAmbience(): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    this.ambGain = this.ctx.createGain();
    this.ambGain.gain.value = 0.05;
    const lfo = this.ctx.createOscillator();
    const lfoG = this.ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoG.gain.value = 0.025;
    lfo.connect(lfoG).connect(this.ambGain.gain);
    src.connect(f).connect(this.ambGain).connect(this.master);
    src.start();
    lfo.start();
    this.musicOn = true;
  }

  /** Appelé à chaque image : joue de temps en temps une note de boîte à musique. */
  update(dt: number, brightness: number): void {
    if (!this.ctx || !this.musicOn || this.muted) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 1.6 + Math.random() * 2.2;
    // gamme pentatonique : toujours harmonieux, plus aigu et plus riche quand la ville se rallume
    const scale = [392, 440, 523, 587, 659, 784, 880];
    const n = scale[Math.floor(Math.random() * (4 + Math.round(brightness * 3)))];
    this.tone(n, 1.8, { type: 'sine', vol: 0.025 + brightness * 0.02, attack: 0.02 });
    if (Math.random() < 0.3 + brightness * 0.4) this.tone(n * 1.5, 1.4, { type: 'sine', vol: 0.015, delay: 0.25, attack: 0.02 });
  }
}

export const sfx = new Sfx();
