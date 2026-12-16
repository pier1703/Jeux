// Assemble le monde, le chat, la caméra, l'interface et la sauvegarde.
import * as THREE from 'three';
import { sfx } from './audio';
import { CameraRig } from './camera';
import { ACCESSORIES, CatModel, COATS } from './cat';
import { ExercisePanel } from './edu/exercise';
import { Input } from './input';
import { params } from './params';
import { CatBody, PHYS, type Box } from './physics';
import { addPlaytime, clearSave, loadProfile, loadSave, newProfile, newSave, todayKey, writeProfile, writeSave, type LanternSubject, type Profile, type SaveData, type Subject } from './save';
import { ParentSpace } from './ui/parent';
import { makeNoiseTexture, makeWorldMaterial } from './world/material';
import { WorldBuilder, mulberry32 } from './world/builder';
import { buildLevel, type LevelDefs } from './world/level';
import { Collectible, Dust, Fireworks, FogWall, Lantern, Lumo, Sign, glowTexture, makePuddles, makeWindmillSails, patchSaturation, worldSat } from './world/props';

type State = 'title' | 'naming' | 'play' | 'pause' | 'exo' | 'break' | 'parent';
const LANTERN_COUNT = 16;
const TOWN_LANTERNS = ['l1', 'l2', 'l3', 'l4'];
const PORT_LANTERNS = ['l5', 'l6', 'l7', 'l8'];
const HILL_LANTERNS = ['l9', 'l10', 'l11', 'l12'];
const CANAL_LANTERNS = ['l13', 'l14', 'l15', 'l16'];

/** Les quartiers de la carte (voyage rapide). */
const DISTRICTS = [
  { id: 'colline', icon: '🌻', name: 'La Colline aux Jardins', lanterns: HILL_LANTERNS, need: 'l8', needText: 'Rallume le Grand Phare pour ouvrir la Porte des Jardins.', spawn: [0, 0, 20] as [number, number, number], yaw: Math.PI },
  { id: 'ville', icon: '🏘️', name: 'La Ville', lanterns: TOWN_LANTERNS, need: null, needText: '', spawn: [0, 0, 6] as [number, number, number], yaw: 0 },
  { id: 'canaux', icon: '⛵', name: 'Le Quartier des Canaux', lanterns: CANAL_LANTERNS, need: 'l12', needText: 'Rallume la Lanterne des Étoiles pour ouvrir la Porte du Canal.', spawn: [-25, 0, -6.9] as [number, number, number], yaw: Math.PI / 2 },
  { id: 'port', icon: '⚓', name: 'Le Port et les Quais', lanterns: PORT_LANTERNS, need: 'l4', needText: 'Rallume la Tour de l\'Horloge pour ouvrir l\'escalier du port.', spawn: [6.6, -10, -31] as [number, number, number], yaw: 0 },
];
/** Quartier d'un point du monde. */
export function districtAt(x: number, y: number, z: number): string {
  if (y < -4 || z < -29) return 'port';
  if (x < -22.5 && z < 18) return 'canaux';
  return z > 18.3 ? 'colline' : 'ville';
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Ambiance selon le nombre de lanternes rallumées : la brume recule, les couleurs reviennent. */
const MOOD = [
  { sat: 0.38, near: 6, far: 55, fog: '#a29db8' },
  { sat: 0.52, near: 10, far: 75, fog: '#b0a0b0' },
  { sat: 0.68, near: 16, far: 100, fog: '#c2a4a6' },
  { sat: 0.84, near: 26, far: 140, fog: '#d4a99c' },
  { sat: 1.0, near: 60, far: 520, fog: '#e7b493' },
];
/** Même principe sur le port, selon ses quatre lanternes. */
const PORT_MOOD = [
  { sat: 0.42, near: 8, far: 70, fog: '#9da6bf' },
  { sat: 0.56, near: 12, far: 90, fog: '#aaa6bb' },
  { sat: 0.7, near: 18, far: 120, fog: '#bea8ae' },
  { sat: 0.85, near: 28, far: 160, fog: '#d2aa9e' },
  { sat: 1.0, near: 60, far: 520, fog: '#e7b493' },
];

/** La colline : plus verte, la brume y est d'abord bleutée. */
const HILL_MOOD = [
  { sat: 0.45, near: 8, far: 70, fog: '#a7b3b9' },
  { sat: 0.6, near: 12, far: 95, fog: '#b3b8ad' },
  { sat: 0.74, near: 18, far: 125, fog: '#c5b6a2' },
  { sat: 0.88, near: 28, far: 170, fog: '#d6b29a' },
  { sat: 1.0, near: 60, far: 520, fog: '#e7b493' },
];

/** Les canaux : brume verdâtre au départ, lumière dorée à la fin. */
const CANAL_MOOD = [
  { sat: 0.44, near: 8, far: 70, fog: '#a3aeb0' },
  { sat: 0.58, near: 12, far: 95, fog: '#b0b0a8' },
  { sat: 0.72, near: 18, far: 125, fog: '#c3b0a0' },
  { sat: 0.87, near: 28, far: 170, fog: '#d5ae98' },
  { sat: 1.0, near: 60, far: 520, fog: '#e7b493' },
];

const OBJECTIVES = [
  'Rallume la Lanterne des Mots, sur le toit de la maison ouest.',
  'Trouve la Lanterne des Nombres dans la Cour des Horlogers.',
  'Escalade la Capitainerie, à l\'est de la tour, pour la Lanterne des Voyageurs.',
  'Grimpe en spirale jusqu\'en haut de la Tour de l\'Horloge.',
  'Descends au port par l\'escalier de la falaise (brèche à l\'ouest du garde-corps), puis monte sur la Halle aux Poissons.',
  'Grimpe sur les conteneurs des docks, à l\'est, et marche jusqu\'au bout de la grue.',
  'Dans la marina, saute de bateau en bateau jusqu\'en haut du mât de La Mouette.',
  'Monte l\'escalier en spirale du Grand Phare, au bout de la jetée.',
  'Remonte en ville et passe la Porte des Jardins (au nord) : grimpe sur le toit de la serre.',
  'Monte au verger : les meules de foin mènent à la galerie du moulin.',
  'Sur la terrasse de l\'aqueduc, grimpe les vieilles pierres et suis le canal jusqu\'au château d\'eau.',
  'Tout en haut de la colline, escalade l\'Observatoire jusqu\'à son dôme.',
  'En ville, passe la Porte du Canal (à l\'ouest de la place) et grimpe sur le Marché couvert.',
  'Traverse le pont du canal et monte sur le toit de la maison de l\'éclusier.',
  'Au nord de l\'écluse, saute de toit en toit jusqu\'à la Bibliothèque.',
  'Entre dans la cour de la Tour d\'amarrage et monte jusqu\'à la montgolfière.',
  'Lumibrume brille de nouveau ! Cherche les croquettes et les secrets.',
];

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1200);
  private rig: CameraRig;
  private input: Input;
  private body: CatBody;
  private cat: CatModel;
  private lumo = new Lumo();
  private defs: LevelDefs;
  private allBoxes: Box[];
  private boxes: Box[];
  private lanterns: Lantern[] = [];
  private croqs: Collectible[] = [];
  private accs: Collectible[] = [];
  private fogWalls: Record<string, FogWall> = {};
  private lampMats: THREE.MeshLambertMaterial[] = [];
  private lampHalos: THREE.Sprite[][] = Array.from({ length: LANTERN_COUNT }, () => []);
  private signs: Sign[] = [];
  private dust = new Dust();
  private sunLight: THREE.DirectionalLight;
  private parentSpace: ParentSpace;
  private profile: Profile;
  private sessionPlay = 0;
  private hiddenAt = 0;
  private breakTimer = 0;
  private returnState: State = 'title';
  private shadowsOn = true;
  private shadow: THREE.Mesh;
  private sky: THREE.Mesh;
  private sun: THREE.Sprite;
  private beam: THREE.Group;
  private beamMat!: THREE.MeshBasicMaterial;
  private hemi: THREE.HemisphereLight;
  private exercise: ExercisePanel;

  private save: SaveData;
  private hasSave: boolean;
  private storageOk = true;
  private state: State = 'title';
  private heading = Math.PI;
  private time = 0;
  private playAcc = 0;
  private saveTimer = 0;
  private lastGround: [number, number, number] = [0, 0, 6];
  private lastSplash = -99;
  private fireworks = new Fireworks();
  /** Compte à rebours avant l'écran de fin (après la dernière lanterne). */
  private endTimer = 0;
  private rotors: THREE.Group[] = [];
  private mood = { sat: MOOD[0].sat, near: MOOD[0].near, far: MOOD[0].far, fog: new THREE.Color(MOOD[0].fog) };
  private nearLantern: Lantern | null = null;
  private dialogQueue: string[] = [];
  private dialogTimer = 0;
  private toastTimer = 0;
  private perf = { frames: 0, time: 0, checked: false };
  private pixelRatio: number;
  private fps = 60;
  private practice = false;
  private lastFrame = 0;

  constructor() {
    const canvas = $<HTMLCanvasElement>('scene');
    this.profile = params.reset ? newProfile() : loadProfile();
    if (params.reset) writeProfile(this.profile);
    if (params.low) this.profile.quality = 'basse';
    this.pixelRatio = 1;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.profile.quality !== 'basse', powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // Sauvegarde
    if (params.reset) clearSave();
    try {
      localStorage.setItem('lumibrume.test', '1');
      localStorage.removeItem('lumibrume.test');
    } catch {
      this.storageOk = false;
    }
    const loaded = loadSave();
    this.hasSave = !!loaded;
    this.save = loaded ?? newSave('Moka', 'roux');

    // Monde
    const builder = new WorldBuilder();
    this.defs = buildLevel(builder);
    const worldMat = makeWorldMaterial(makeNoiseTexture());
    this.scene.add(builder.build(worldMat));
    this.allBoxes = builder.boxes;
    this.boxes = this.allBoxes.slice();

    // Lumières et ciel
    this.hemi = new THREE.HemisphereLight('#c3c8f2', '#6a4a55', 1.25);
    this.sunLight = new THREE.DirectionalLight('#ffcf9a', 2.6);
    this.sunLight.castShadow = true;
    const sc = this.sunLight.shadow.camera;
    sc.left = sc.bottom = -16;
    sc.right = sc.top = 16;
    sc.near = 1;
    sc.far = 90;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.hemi, this.sunLight, this.sunLight.target);
    this.sky = this.makeSky();
    this.scene.add(this.sky);
    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffd9a0', transparent: true, opacity: 0.9, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.sun.scale.setScalar(160);
    this.scene.add(this.sun);
    this.scene.fog = new THREE.Fog(this.mood.fog, this.mood.near, this.mood.far);
    this.beam = this.makeLighthouseBeam();
    this.scene.add(this.beam);
    this.scene.add(this.fireworks.points);
    for (const w of this.defs.windmills) {
      const { group, rotor } = makeWindmillSails();
      group.position.set(w.x, w.y, w.z);
      this.scene.add(group);
      this.rotors.push(rotor);
    }

    // Objets
    for (const d of this.defs.lanterns) {
      const l = new Lantern(d);
      this.lanterns.push(l);
      this.scene.add(l.group);
      this.boxes.push({ min: [d.x - 0.3, d.y, d.z - 0.3], max: [d.x + 0.3, d.y + 1.3, d.z + 0.3], solid: true, cam: false });
    }
    this.cat = new CatModel(this.save.coat);
    this.scene.add(this.cat.root, this.lumo.group);
    for (const s of this.defs.croquettes) {
      const c = new Collectible(s, 'croquette');
      this.croqs.push(c);
      this.scene.add(c.group);
    }
    for (const s of this.defs.accessories) {
      const c = new Collectible(s, 'accessoire', this.cat.cloneAccessory(s.id));
      this.accs.push(c);
      this.scene.add(c.group);
    }
    const rng = mulberry32(42);
    for (const f of this.defs.fogs) {
      const w = new FogWall(f, rng);
      this.fogWalls[f.id] = w;
      this.scene.add(w.group);
    }
    this.makeLamps();
    for (const d of this.defs.signs) {
      const sgn = new Sign(d);
      this.signs.push(sgn);
      this.scene.add(sgn.mesh);
    }
    for (const m of makePuddles(this.defs.puddles)) this.scene.add(m);
    this.scene.add(this.dust.points);
    this.shadow = this.makeShadow();
    this.scene.add(this.shadow);

    // Physique, caméra, commandes
    this.body = new CatBody(this.boxes);
    this.rig = new CameraRig(this.camera, () => this.boxes);
    this.input = new Input(canvas, { base: $('stick-base'), knob: $('stick-knob'), jump: $('btn-jump'), act: $('btn-act') });
    this.input.onTouchMode((on) => {
      document.body.classList.toggle('touch', on);
      this.updateTouchUI();
    });
    if (matchMedia('(pointer: coarse)').matches) this.input.setTouchMode(true);
    this.exercise = new ExercisePanel(() => this.profile, () => this.persistProfile());
    this.parentSpace = new ParentSpace({
      profile: () => this.profile,
      catName: () => this.save.catName,
      persist: () => this.persistProfile(),
      onRename: (n) => {
        this.save.catName = n;
        this.persist();
      },
      onResetProgress: () => this.resetAdventure(false),
      onResetAll: () => this.resetAdventure(true),
      onSettings: () => this.applyQuality(),
    });
    this.applyQuality();

    this.applySave(false);
    this.bindUI();
    addEventListener('resize', () => this.resize());
    const unlock = () => sfx.unlock();
    addEventListener('pointerdown', unlock, true);
    addEventListener('keydown', unlock, true);
    addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')) sfx.click();
    }, true);
    sfx.setMuted(!!this.profile.muted);
    document.addEventListener('visibilitychange', () => {
      sfx.pause(document.hidden);
      if (document.hidden) {
        this.persist();
        this.hiddenAt = Date.now();
        if (this.state === 'play') this.setState('pause');
      } else if (this.hiddenAt && Date.now() - this.hiddenAt > 10 * 60 * 1000) {
        this.sessionPlay = 0; // une vraie pause a eu lieu
      }
    });
    this.resize();
    $('loading').hidden = true;

    // Démarrage selon les paramètres de test
    if (params.skip || params.name) {
      if (!this.hasSave || params.name) this.startNew(params.name ?? this.save.catName ?? 'Moka', this.save.coat, !this.hasSave);
      else this.enterPlay();
    } else this.showTitle();
    if (params.debug) $('debug').hidden = false;

    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ───────────────────────────── Création des éléments ─────────────────────────────
  private makeSky(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(600, 24, 14);
    const top = new THREE.Color('#2b2a5c');
    const mid = new THREE.Color('#9b7fb0');
    const hor = new THREE.Color('#f6b98c');
    const low = new THREE.Color('#e48f74');
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getY(i) / 600;
      if (t > 0.25) c.copy(mid).lerp(top, Math.min(1, (t - 0.25) / 0.6));
      else if (t > 0) c.copy(hor).lerp(mid, t / 0.25);
      else c.copy(hor).lerp(low, Math.min(1, -t * 4));
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = patchSaturation(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = -10;
    return m;
  }

  private makeLighthouseBeam(): THREE.Group {
    const g = new THREE.Group();
    g.position.set(-34, 4.3, -68); // sommet du Grand Phare
    const mat = new THREE.MeshBasicMaterial({ color: '#fff2c4', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.beamMat = mat;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(8, 90, 12, 1, true), mat);
    cone.rotation.z = Math.PI / 2;
    cone.position.x = 45;
    g.add(cone);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#fff2c4', transparent: true, opacity: 1, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(7);
    g.add(glow);
    g.visible = false;
    return g;
  }

  private makeLamps(): void {
    const geo = new THREE.BoxGeometry(0.24, 0.3, 0.24);
    for (let zone = 0; zone < LANTERN_COUNT; zone++) this.lampMats.push(new THREE.MeshLambertMaterial({ color: '#59607a', emissive: '#000000' }));
    for (const l of this.defs.lamps) {
      const m = new THREE.Mesh(geo, this.lampMats[l.zone]);
      m.position.set(l.x, l.y, l.z);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffc861', transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
      halo.scale.setScalar(2.2);
      halo.position.copy(m.position);
      halo.visible = false;
      this.lampHalos[l.zone].push(halo);
      this.scene.add(m, halo);
    }
  }

  private makeShadow(): THREE.Mesh {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(20,16,40,0.75)');
    grd.addColorStop(0.6, 'rgba(20,16,40,0.4)');
    grd.addColorStop(1, 'rgba(20,16,40,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    m.rotation.x = -Math.PI / 2;
    return m;
  }

  // ───────────────────────────── Sauvegarde ─────────────────────────────
  private applySave(animate: boolean): void {
    const s = this.save;
    this.cat.setCoat(s.coat);
    this.cat.setAccessories(s.equipped);
    for (const c of this.croqs) if (s.croquettes.includes(c.spot.id)) c.hide();
    for (const c of this.accs) if (s.accessories.includes(c.spot.id)) c.hide();
    for (const l of this.lanterns) {
      const lit = s.lanterns.includes(l.def.id);
      l.setLit(lit, false);
      if (lit) this.openFog(l.def.opens, false);
    }
    this.refreshLamps();
    const sp = s.pos ?? [this.defs.spawn.x, this.defs.spawn.y, this.defs.spawn.z];
    this.body.pos = { x: sp[0], y: sp[1], z: sp[2] };
    this.body.vel = { x: 0, y: 0, z: 0 };
    this.lastGround = [sp[0], sp[1], sp[2]];
    this.rig.yaw = s.pos ? s.camYaw : this.defs.spawn.yaw;
    this.heading = this.rig.yaw + Math.PI;
    this.rig.snap(sp[0], sp[1], sp[2]);
    const m = this.targetMood();
    if (!animate) {
      this.mood.sat = m.sat;
      this.mood.near = m.near;
      this.mood.far = m.far;
      this.mood.fog.set(m.fog);
    }
    this.updateHUD();
  }

  private persistProfile(): void {
    this.storageOk = writeProfile(this.profile) && this.storageOk;
  }

  /** Recommence l'aventure (et efface les résultats si all). Réglages et code conservés. */
  private resetAdventure(all: boolean): void {
    if (all) {
      const keep = this.profile;
      this.profile = { ...newProfile(), code: keep.code, breakMin: keep.breakMin, required: keep.required, quality: keep.quality, playtime: keep.playtime, muted: keep.muted };
      this.persistProfile();
    }
    clearSave();
    this.hasSave = false;
    this.save = newSave('Moka', 'roux');
    this.showTitle();
  }

  private persist(): void {
    this.save.pos = this.lastGround;
    this.save.camYaw = this.rig.yaw;
    if (this.state !== 'title' && this.state !== 'naming') this.storageOk = writeSave(this.save) && this.storageOk;
  }

  private startNew(name: string, coat: string, intro: boolean): void {
    clearSave();
    this.save = newSave(name, coat);
    this.hasSave = true;
    // Réinitialiser le monde
    this.boxes.length = 0;
    this.boxes.push(...this.allBoxes);
    for (const l of this.lanterns) this.boxes.push({ min: [l.def.x - 0.3, l.def.y, l.def.z - 0.3], max: [l.def.x + 0.3, l.def.y + 1.3, l.def.z + 0.3], solid: true, cam: false });
    for (const w of Object.values(this.fogWalls)) {
      const fresh = new FogWall(w.def, mulberry32(42));
      this.scene.remove(w.group);
      this.fogWalls[w.def.id] = fresh;
      this.scene.add(fresh.group);
    }
    this.croqs = this.croqs.map((c) => this.replaceCollectible(c, 'croquette'));
    this.accs = this.accs.map((c) => this.replaceCollectible(c, 'accessoire'));
    this.applySave(false);
    writeSave(this.save);
    this.enterPlay();
    if (intro) {
      const n = this.save.catName;
      this.say(`Oh ! Tu es réveillé, ${n} ! Je suis Lumo, une luciole mécanique.`);
      this.say('La Brume Grise a éteint les lanternes de Lumibrume. Sans elles, la ville perd ses couleurs…');
      this.say('Toi seul peux grimper jusqu\'à elles ! Chaque lanterne cache une énigme. Rallumons-les !');
    }
  }

  private replaceCollectible(c: Collectible, kind: 'croquette' | 'accessoire'): Collectible {
    this.scene.remove(c.group);
    const n = new Collectible(c.spot, kind, kind === 'accessoire' ? this.cat.cloneAccessory(c.spot.id) : undefined);
    this.scene.add(n.group);
    return n;
  }

  // ───────────────────────────── Interface ─────────────────────────────
  private bindUI(): void {
    $('btn-continue').addEventListener('click', () => {
      this.goFullscreen();
      this.enterPlay();
    });
    $('btn-new').addEventListener('click', () => {
      if (this.hasSave) this.showScreen('confirm');
      else this.showNaming();
    });
    $('btn-confirm-no').addEventListener('click', () => this.showTitle());
    $('btn-confirm-yes').addEventListener('click', () => this.showNaming());

    // Choix du nom et du pelage
    let coat = 'roux';
    const names = ['Moka', 'Pixel', 'Caramel', 'Nuage', 'Filou', 'Saphir'];
    const input = $<HTMLInputElement>('cat-name');
    $('name-suggest').innerHTML = names.map((n) => `<button type="button">${n}</button>`).join('');
    $('name-suggest').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => (input.value = b.textContent ?? '')));
    const coats = $('coats');
    coats.innerHTML = Object.entries(COATS).map(([id, c]) => `<button type="button" data-coat="${id}"><i style="background:${c.body}"></i>${c.label}</button>`).join('');
    const selectCoat = (id: string) => {
      coat = id;
      coats.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.classList.toggle('sel', b.dataset.coat === id));
      this.cat.setCoat(id);
    };
    coats.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => selectCoat(b.dataset.coat!)));
    selectCoat('roux');
    $('naming-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = input.value.trim().replace(/[<>]/g, '').slice(0, 14);
      if (!name) {
        input.focus();
        return;
      }
      input.blur();
      this.goFullscreen();
      this.startNew(name, coat, true);
    });

    // Pause
    $('btn-pause').addEventListener('click', () => this.setState('pause'));
    $('btn-resume').addEventListener('click', () => this.setState('play'));
    $('btn-quit').addEventListener('click', () => {
      this.persist();
      this.showTitle();
    });
    $('btn-help').addEventListener('click', () => this.showScreen('help'));
    $('btn-parent-title').addEventListener('click', () => this.openParent('title'));
    $('btn-parent-pause').addEventListener('click', () => this.openParent('pause'));
    $('btn-break').addEventListener('click', () => {
      this.sessionPlay = 0;
      this.setState('play');
    });
    $('btn-help-close').addEventListener('click', () => this.setState('pause'));
    $('btn-wardrobe').addEventListener('click', () => {
      this.renderWardrobe();
      this.showScreen('wardrobe');
    });
    $('btn-wardrobe-close').addEventListener('click', () => this.setState('pause'));
    const soundLabel = () => ($('btn-sound').textContent = `Son : ${sfx.isMuted() ? 'coupé' : 'activé'}`);
    soundLabel();
    $('btn-sound').addEventListener('click', () => {
      sfx.setMuted(!sfx.isMuted());
      this.profile.muted = sfx.isMuted();
      this.persistProfile();
      soundLabel();
    });
    $('btn-map').addEventListener('click', () => {
      this.renderMap();
      this.showScreen('carte');
    });
    $('btn-map-close').addEventListener('click', () => this.setState('pause'));
    $('btn-fin').addEventListener('click', () => this.setState('play'));

    $('dialog').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.nextDialog();
    });
  }

  private goFullscreen(): void {
    if (!this.input.touchMode) return;
    const el = document.documentElement;
    el.requestFullscreen?.().then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => {});
  }

  private showScreen(id: string | null): void {
    for (const s of ['title', 'naming', 'pause', 'wardrobe', 'carte', 'fin', 'help', 'confirm', 'break']) $(s).hidden = s !== id;
  }

  private openParent(from: State): void {
    this.parentSpace.askCode('Espace parent', () => {
      this.returnState = from;
      this.state = 'parent';
      this.parentSpace.open(() => {
        if (this.returnState === 'title') this.showTitle();
        else this.setState('pause');
      });
    }, () => {});
  }

  private showBreak(): void {
    this.setState('break');
    const min = this.profile.breakMin;
    $('break-text').textContent = `${this.save.catName} se repose aussi. Tu joues depuis ${min} minutes : c'est le moment de faire une petite pause.`;
    const btn = $<HTMLButtonElement>('btn-break');
    btn.disabled = true;
    this.breakTimer = 20;
  }

  /** Réglages graphiques (qualité choisie dans l'espace parent). */
  private applyQuality(): void {
    const q = this.profile.quality;
    const dpr = devicePixelRatio || 1;
    this.pixelRatio = q === 'basse' ? 1 : q === 'haute' ? Math.min(dpr, 2) : Math.min(dpr, 1.5);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.shadowsOn = q !== 'basse';
    this.sunLight.castShadow = this.shadowsOn;
    const size = q === 'haute' ? 2048 : 1024;
    if (this.sunLight.shadow.mapSize.x !== size) {
      this.sunLight.shadow.mapSize.set(size, size);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.dust.points.visible = q !== 'basse';
    this.perf = { frames: 0, time: 0, checked: q !== 'auto' };
    this.resize();
  }

  private showTitle(): void {
    this.state = 'title';
    this.showScreen('title');
    $('btn-continue').hidden = !this.hasSave;
    if (this.hasSave) $('btn-continue').textContent = `Continuer avec ${this.save.catName}`;
    $('storage-warn').hidden = this.storageOk;
    $('hud').hidden = true;
    $('touch').hidden = true;
    $('prompt').hidden = true;
    $('dialog').hidden = true;
  }

  private showNaming(): void {
    this.state = 'naming';
    this.showScreen('naming');
    $<HTMLInputElement>('cat-name').value = '';
  }

  private enterPlay(): void {
    this.setState('play');
    this.cat.setCoat(this.save.coat);
    if (params.exo && !this.practice) {
      const s = (['francais', 'maths', 'anglais'] as Subject[]).find((x) => x === params.exo) ?? 'francais';
      this.practice = true;
      this.openExercise(s, 'Entraînement', null);
    }
  }

  private setState(s: State): void {
    this.state = s;
    this.showScreen(s === 'pause' || s === 'break' ? s : null);
    $('hud').hidden = s !== 'play' && s !== 'pause';
    $('dialog').classList.toggle('dim', s !== 'play');
    this.input.enabled = s === 'play';
    if (s !== 'play') this.input.resetTouches();
    if (s === 'pause') this.renderPauseStats();
    this.updateTouchUI();
    this.updateHUD();
  }

  private updateTouchUI(): void {
    $('touch').hidden = !(this.input.touchMode && this.state === 'play');
  }

  private renderPauseStats(): void {
    const s = this.save;
    const min = Math.round((this.profile.playtime[todayKey()] ?? 0) / 60);
    $('pause-stats').textContent = `${s.catName} a trouvé ${s.croquettes.length} croquette${s.croquettes.length > 1 ? 's' : ''} sur ${this.croqs.length}, rallumé ${s.lanterns.length} lanterne${s.lanterns.length > 1 ? 's' : ''} sur ${LANTERN_COUNT}. Temps de jeu aujourd'hui : ${min} min.`;
  }

  private showEnding(): void {
    const s = this.save;
    this.setState('pause');
    this.showScreen('fin');
    $('fin-text').textContent = `Bravo ${s.catName} ! Les ${LANTERN_COUNT} lanternes brillent de nouveau : la ville, le port, la colline et les canaux sont libérés de la brume.`;
    let ok = 0;
    for (const subj of Object.values(this.profile.stats)) for (const n of Object.values(subj)) ok += n.ok;
    const missing = this.croqs.length - s.croquettes.length;
    const lines = [
      `🐟 Croquettes : ${s.croquettes.length} sur ${this.croqs.length}`,
      `🎀 Accessoires : ${s.accessories.length} sur ${Object.keys(ACCESSORIES).length}`,
      `✅ Bonnes réponses : ${ok}`,
      missing > 0 ? `🔎 Il reste ${missing} croquette${missing > 1 ? 's' : ''} cachée${missing > 1 ? 's' : ''} : la Carte (menu pause) t'emmène dans chaque quartier.` : '🏆 Toutes les croquettes sont trouvées : tu es un vrai explorateur !',
    ];
    const ul = $('fin-stats');
    ul.innerHTML = '';
    for (const t of lines) {
      const li = document.createElement('li');
      li.textContent = t;
      ul.append(li);
    }
  }

  private renderMap(): void {
    const s = this.save;
    const list = $('map-list');
    list.innerHTML = '';
    const p = this.body.pos;
    const here = districtAt(p.x, p.y, p.z);
    for (const d of DISTRICTS) {
      const open = !d.need || s.lanterns.includes(d.need);
      const lit = d.lanterns.filter((id) => s.lanterns.includes(id)).length;
      const croqs = this.croqs.filter((c) => districtAt(c.spot.x, c.spot.y, c.spot.z) === d.id);
      const found = croqs.filter((c) => s.croquettes.includes(c.spot.id)).length;
      const btn = document.createElement('button');
      btn.className = `map-zone ${d.id}` + (open ? '' : ' locked') + (d.id === here ? ' here' : '');
      btn.innerHTML = '<i></i><div><b></b><span></span></div><em></em>';
      btn.querySelector('i')!.textContent = open ? d.icon : '🔒';
      btn.querySelector('b')!.textContent = open ? d.name : '???';
      btn.querySelector('span')!.textContent = open ? `Lanternes ${lit}/4 · Croquettes ${found}/${croqs.length}` : d.needText;
      btn.querySelector('em')!.textContent = !open ? 'Fermé' : d.id === here ? 'Tu es ici' : 'Y aller';
      if (open) btn.addEventListener('click', () => this.travel(d.spawn, d.yaw));
      list.append(btn);
    }
  }

  /** Voyage rapide : le chat apparaît à l'entrée du quartier. */
  private travel(sp: [number, number, number], yaw: number): void {
    this.body.pos = { x: sp[0], y: sp[1] + 0.05, z: sp[2] };
    this.body.vel = { x: 0, y: 0, z: 0 };
    this.lastGround = [sp[0], sp[1], sp[2]];
    this.rig.yaw = yaw;
    this.heading = yaw + Math.PI;
    this.rig.snap(sp[0], sp[1], sp[2]);
    this.persist();
    this.setState('play');
  }

  private renderWardrobe(): void {
    const s = this.save;
    const list = $('wardrobe-list');
    list.innerHTML = '';
    for (const [id, a] of Object.entries(ACCESSORIES)) {
      const owned = s.accessories.includes(id);
      const row = document.createElement('div');
      row.className = 'ward-item' + (owned ? '' : ' locked');
      row.innerHTML = '<div><b></b><span></span></div>';
      row.querySelector('b')!.textContent = owned ? a.label : '???';
      row.querySelector('span')!.textContent = owned ? a.desc : 'Pas encore trouvé…';
      if (owned) {
        const on = s.equipped.includes(id);
        const b = document.createElement('button');
        b.textContent = on ? 'Retirer' : 'Porter';
        b.className = on ? 'on' : '';
        b.addEventListener('click', () => {
          this.toggleEquip(id);
          this.renderWardrobe();
        });
        row.append(b);
      }
      list.append(row);
    }
  }

  private toggleEquip(id: string, force?: boolean): void {
    const s = this.save;
    const on = force ?? !s.equipped.includes(id);
    const slot = ACCESSORIES[id].slot;
    s.equipped = s.equipped.filter((e) => e !== id && (!on || ACCESSORIES[e]?.slot !== slot));
    if (on) s.equipped.push(id);
    this.cat.setAccessories(s.equipped);
    this.persist();
  }

  private litCount(): number {
    return this.save.lanterns.length;
  }

  /** Ambiance du quartier où se trouve le chat (la ville en haut, le port en bas de la falaise). */
  private targetMood() {
    const p = this.body.pos;
    const lit = (ids: string[]) => ids.filter((id) => this.save.lanterns.includes(id)).length;
    const d = districtAt(p.x, p.y, p.z);
    if (d === 'port') return PORT_MOOD[lit(PORT_LANTERNS)];
    if (d === 'canaux') return CANAL_MOOD[lit(CANAL_LANTERNS)];
    return d === 'colline' ? HILL_MOOD[lit(HILL_LANTERNS)] : MOOD[lit(TOWN_LANTERNS)];
  }

  private updateHUD(): void {
    $('c-croq').querySelector('span')!.textContent = `${this.save.croquettes.length}/${this.croqs.length}`;
    $('c-lant').querySelector('span')!.textContent = `${this.litCount()}/${LANTERN_COUNT}`;
    $('objective').textContent = OBJECTIVES[Math.min(LANTERN_COUNT, this.litCount())];
  }

  private bump(id: string): void {
    const el = $(id);
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  private toast(title: string, sub = ''): void {
    const t = $('toast');
    t.innerHTML = '<span></span><small></small>';
    t.querySelector('span')!.textContent = title;
    t.querySelector('small')!.textContent = sub;
    t.hidden = false;
    this.toastTimer = 3;
  }

  private say(text: string): void {
    this.dialogQueue.push(text);
    if ($('dialog').hidden) this.nextDialog();
  }

  private nextDialog(): void {
    const text = this.dialogQueue.shift();
    const d = $('dialog');
    if (!text) {
      d.hidden = true;
      return;
    }
    d.querySelector('p')!.textContent = text;
    d.hidden = false;
    this.dialogTimer = Math.max(4.5, text.length * 0.065);
  }

  // ───────────────────────────── Exercices et lanternes ─────────────────────────────
  private openExercise(subject: LanternSubject, title: string, lantern: Lantern | null): void {
    this.setState('exo');
    $('prompt').hidden = true;
    const required = this.profile.required + (lantern?.def.subject === 'mixte' ? 1 : 0);
    this.exercise.start(subject, title, required, (ok) => {
      this.setState('play');
      if (ok && lantern) this.lightLantern(lantern);
      else if (!ok && lantern) this.say('Pas grave ! Reviens quand tu veux : la lanterne t\'attendra.');
      else if (ok) this.toast('Entraînement réussi !');
      this.persist();
    });
  }

  private lightLantern(l: Lantern): void {
    if (this.save.lanterns.includes(l.def.id)) return;
    this.save.lanterns.push(l.def.id);
    l.setLit(true, true);
    sfx.lantern();
    this.openFog(l.def.opens, true);
    this.refreshLamps(true);
    this.updateHUD();
    this.bump('c-lant');
    this.toast(`${l.def.title} rallumée !`, 'La brume recule…');
    const n = this.save.catName;
    if (l.def.id === 'l1') {
      this.say('Elle brille ! Regarde, la brume recule vers le nord…');
      this.say('Le passage vers la Cour des Horlogers est ouvert. Trouvons la Lanterne des Nombres !');
    } else if (l.def.id === 'l2') {
      this.say('Les nombres dansent de nouveau ! La brume s\'est retirée vers la falaise.');
      this.say('Là-bas, la Capitainerie… Sa lanterne guidait les bateaux. Cherche un chemin pour monter sur son toit.');
    } else if (l.def.id === 'l3') {
      this.say('Hello, hello ! La Lanterne des Voyageurs brille. Regarde : la brume quitte la Tour de l\'Horloge !');
      this.say('Tout en haut, la Grande Lanterne t\'attend. Ses énigmes mélangent tout ce que tu sais !');
    } else if (l.def.id === 'l4') {
      this.say(`Regarde, ${n} ! En bas de la falaise, au bout de la jetée… le Grand Phare !`);
      this.say('Il est éteint, comme tout le port. La brume a quitté la brèche du garde-corps, à l\'ouest : un escalier descend jusqu\'aux quais !');
      this.say('Avant de partir, voici un cadeau : le Grelot doré !');
      this.gift('grelot');
    } else if (l.def.id === 'l5') {
      this.say('Les mots reviennent au port ! La brume se retire des docks, à l\'est.');
      this.say('Là-bas, la grue tient une lanterne au bout de sa flèche… Les conteneurs feront de bonnes marches !');
    } else if (l.def.id === 'l6') {
      this.say('Bravo pour les calculs ! Regarde, les bateaux de la marina sortent de la brume.');
      this.say('La lanterne de La Mouette est tout en haut de son mât. Saute de bateau en bateau !');
    } else if (l.def.id === 'l7') {
      this.say('Ahoy ! La lanterne de La Mouette brille. La jetée du Grand Phare est dégagée !');
      this.say('Le phare t\'attend tout au bout. Ses énigmes mélangent tout ce que tu sais !');
    } else if (l.def.id === 'l8') {
      this.say(`Le Grand Phare brille de nouveau, ${n} ! Sa lumière balaie toute la mer.`);
      this.say('Le port est sauvé. Merci ! Voici la Médaille du Phare, rien que pour toi.');
      this.gift('medaille');
      this.say('Écoute… En ville, la brume vient de quitter la Porte des Jardins, au nord de la place. Une colline fleurie nous attend !');
    } else if (l.def.id === 'l9') {
      this.say('La serre s\'illumine ! Les fleurs relèvent la tête.');
      this.say('La brume a quitté l\'escalier du verger. Là-haut, le vieux moulin a besoin de toi !');
    } else if (l.def.id === 'l10') {
      this.say('Bien compté ! Regarde, les ailes du moulin se remettent à tourner !');
      this.say('L\'escalier de l\'aqueduc est libre, à l\'ouest du verger. Suis l\'eau jusqu\'au château d\'eau.');
    } else if (l.def.id === 'l11') {
      this.say('Well done ! L\'eau coule de nouveau dans l\'aqueduc.');
      this.say('Dernier escalier, à l\'est : l\'Observatoire et la Lanterne des Étoiles, tout en haut de la colline !');
    } else if (l.def.id === 'l12') {
      this.say(`La colline brille de mille feux, ${n} ! Regarde le ciel !`);
      this.say('Voici la Cape étoilée, digne d\'un vrai héros.');
      this.gift('cape');
      this.celebrate(new THREE.Vector3(0, 0, 20));
      this.say('Oh… Là-bas, à l\'ouest de la place, la brume quitte la Porte du Canal. Un dernier quartier nous attend !');
    } else if (l.def.id === 'l13') {
      this.say('Le marché s\'illumine ! Les marchands vont pouvoir revenir.');
      this.say('La brume a quitté le pont. De l\'autre côté du canal, l\'écluse est encore dans le noir.');
    } else if (l.def.id === 'l14') {
      this.say('Bien calculé ! L\'écluse fonctionne de nouveau, la roue à aubes peut tourner.');
      this.say('Au nord, les toits montent comme un escalier jusqu\'à la Bibliothèque. Prêt à sauter ?');
    } else if (l.def.id === 'l15') {
      this.say('Great job ! Les livres de la Bibliothèque brillent dans la nuit.');
      this.say('La cour de la Tour d\'amarrage est ouverte. Tout en haut, une montgolfière attend sa lanterne !');
    } else if (l.def.id === 'l16') {
      this.say(`Toutes les lanternes de Lumibrume brillent, ${n} ! La ville entière est sauvée !`);
      this.say('Tu as chassé la brume de la ville, du port, de la colline et des canaux. Voici des lunettes d\'aviateur, pour un chat qui voit de très haut !');
      this.gift('lunettes');
      this.endTimer = 14;
      this.celebrate(new THREE.Vector3(-30, 0, -20));
      this.say('Il reste peut-être des croquettes et des secrets cachés… La carte du menu pause t\'emmène dans chaque quartier.');
    }
    this.persist();
  }

  /** Feu d'artifice au-dessus de la colline. */
  private celebrate(center: THREE.Vector3): void {
    this.fireworks.start(center, 14);
  }

  private gift(id: string): void {
    if (this.save.accessories.includes(id)) return;
    this.save.accessories.push(id);
    this.toggleEquip(id, true);
  }

  private openFog(id: string | null, animate: boolean): void {
    if (!id) return;
    this.fogWalls[id]?.clear(animate);
    for (let i = this.boxes.length - 1; i >= 0; i--) if (this.boxes[i].tag === id) this.boxes.splice(i, 1);
  }

  private refreshLamps(animate = false): void {
    for (const sg of this.signs) sg.setOn(sg.def.zone >= 0 && this.save.lanterns.includes(`l${sg.def.zone + 1}`), animate);
    this.lampMats.forEach((m, zone) => {
      const on = this.save.lanterns.includes(`l${zone + 1}`);
      m.emissive.set(on ? '#ffb733' : '#000000');
      m.color.set(on ? '#ffe3a1' : '#59607a');
      this.lampHalos[zone].forEach((h) => (h.visible = on));
    });
    this.beam.visible = this.save.lanterns.includes('l8');
  }

  // ───────────────────────────── Boucle ─────────────────────────────
  private resize(): void {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1.2 ? 70 : 60;
    this.camera.updateProjectionMatrix();
  }

  private frame(): void {
    const now = performance.now();
    const dt = Math.min(0.05, (now - (this.lastFrame || now)) / 1000);
    this.lastFrame = now;
    this.time += dt;
    this.fps += (1 / Math.max(dt, 1e-3) - this.fps) * 0.05;

    this.input.update(dt);
    const ev = this.input.consume();

    if (this.state === 'play') this.updatePlay(dt, ev);
    else if (this.state === 'title' || this.state === 'naming') this.updateTitleCam(dt);
    else if (ev.pause && this.state === 'pause') this.setState('play');
    if (this.state === 'break') {
      this.breakTimer -= dt;
      const btn = $<HTMLButtonElement>('btn-break');
      btn.disabled = this.breakTimer > 0;
      btn.textContent = this.breakTimer > 0 ? `Reprendre dans ${Math.ceil(this.breakTimer)} s` : 'Reprendre';
    }

    if (this.state === 'play' || this.state === 'exo') this.trackTime(dt);
    this.updateWorld(dt);
    this.renderer.render(this.scene, this.camera);
    this.adaptQuality(dt);
  }

  private updateTitleCam(dt: number): void {
    const t = this.time;
    this.camera.position.set(1.5 + Math.sin(t * 0.08) * 1.8, 6.8 + Math.sin(t * 0.15) * 0.4, 10.5);
    this.camera.lookAt(-2 + Math.sin(t * 0.05) * 2, 2.6, -5);
    // le chat attend sur la place
    this.cat.root.position.set(this.body.pos.x, this.body.pos.y, this.body.pos.z);
    this.cat.root.rotation.y = this.heading;
    this.cat.animate(dt, 0, true, 0, 0);
  }

  private updatePlay(dt: number, ev: ReturnType<Input['consume']>): void {
    if (ev.pause) {
      this.setState('pause');
      return;
    }
    if (this.endTimer > 0) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) {
        this.showEnding();
        return;
      }
    }
    // Déplacement relatif à la caméra
    const b = this.rig.basis();
    const mv = this.input.move;
    const wx = b.rx * mv.x + b.fx * mv.y;
    const wz = b.rz * mv.x + b.fz * mv.y;
    if (ev.jump) this.body.requestJump();
    const wasGround = this.body.onGround, vyBefore = this.body.vel.y;
    this.body.update(dt, wx, wz);
    if (wasGround && !this.body.onGround && this.body.vel.y > 3) sfx.jump();
    if (!wasGround && this.body.onGround && vyBefore < -3) sfx.land(-vyBefore);
    const p = this.body.pos;
    const inCanal = p.y < -0.7 && p.x < -35.9 && p.x > -40.1 && p.z > -28 && p.z < 18;
    if (p.y < -11.1 || inCanal) {
      // tombé à l'eau : retour au dernier sol sûr
      [p.x, p.y, p.z] = this.lastGround;
      this.body.vel = { x: 0, y: 0, z: 0 };
      sfx.splash();
      if (this.time - this.lastSplash > 20) this.say('Plouf ! Les chats n\'aiment pas l\'eau… Lumo te ramène sur la terre ferme.');
      this.lastSplash = this.time;
    }
    if (this.body.onGround && this.body.landImpact === 0) this.lastGround = [p.x, p.y, p.z];

    const wishLen = Math.hypot(wx, wz);
    if (wishLen > 0.1) {
      const target = Math.atan2(wx, wz);
      let d = target - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * Math.min(1, dt * 8);
    }
    const speed = Math.hypot(this.body.vel.x, this.body.vel.z) / PHYS.runSpeed;
    this.cat.root.position.set(p.x, p.y, p.z);
    this.cat.root.rotation.y = this.heading;
    this.cat.animate(dt, speed, this.body.onGround, this.body.vel.y, this.body.landImpact);

    // Caméra : recentrage doux si le chat avance « vers l'avant »
    const forwardness = wishLen > 0.1 ? (b.fx * wx + b.fz * wz) / wishLen : 0;
    const follow = this.input.sinceLook > 1.5 ? Math.max(0, forwardness) * Math.min(1, speed) * 0.7 : 0;
    this.rig.update(dt, p, ev.look, ev.zoom, { heading: this.heading, amount: follow });

    // Ombre sous le chat
    const gy = this.body.groundBelow();
    const hgt = p.y - gy;
    this.shadow.position.set(p.x, gy + 0.02, p.z);
    this.shadow.scale.setScalar(Math.max(0.35, 0.75 - hgt * 0.06));
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.3, 1 - hgt * 0.08);
    this.shadow.visible = gy > -40;

    this.checkPickups();
    this.checkHints();
    this.checkLanterns(ev.act);
    this.debugKeys();
    if (!$('dialog').hidden) {
      this.dialogTimer -= dt;
      if (this.dialogTimer <= 0) this.nextDialog();
    }
  }

  private checkPickups(): void {
    const p = this.body.pos;
    const cy = p.y + 0.25;
    for (const c of this.croqs) {
      if (c.taken) continue;
      const s = c.spot;
      if (Math.hypot(s.x - p.x, s.z - p.z) < 0.6 && Math.abs(s.y + 0.1 - cy) < 0.6) {
        c.take();
        sfx.croquette();
        this.save.croquettes.push(s.id);
        this.updateHUD();
        this.bump('c-croq');
        if (this.save.croquettes.length === this.croqs.length) this.toast('Toutes les croquettes !', `${this.save.catName} est un vrai explorateur.`);
        this.persist();
      }
    }
    for (const c of this.accs) {
      if (c.taken) continue;
      const s = c.spot;
      if (Math.hypot(s.x - p.x, s.z - p.z) < 0.7 && Math.abs(s.y + 0.1 - cy) < 0.7) {
        c.take();
        sfx.accessory();
        this.save.accessories.push(s.id);
        this.toggleEquip(s.id, true);
        this.toast(`Trouvé : ${ACCESSORIES[s.id].label} !`, 'À changer dans la Garde-robe (menu pause).');
        this.persist();
      }
    }
  }

  private checkHints(): void {
    const p = this.body.pos;
    for (const h of this.defs.hints) {
      if (this.save.flags.includes(h.id)) continue;
      if (h.needUnlit && this.save.lanterns.includes(h.needUnlit)) continue;
      if (h.needLit && !this.save.lanterns.includes(h.needLit)) continue;
      if (Math.hypot(h.x - p.x, h.z - p.z) < h.r && Math.abs(p.y - h.y) < 1.5) {
        this.save.flags.push(h.id);
        this.say(h.text);
      }
    }
  }

  private checkLanterns(act: boolean): void {
    const p = this.body.pos;
    let best: Lantern | null = null;
    let bestD = 1.9;
    for (const l of this.lanterns) {
      if (l.lit) continue;
      const d = Math.hypot(l.def.x - p.x, l.def.z - p.z);
      const dy = p.y - l.def.y;
      if (d < bestD && dy > -0.6 && dy < 1.2) {
        best = l;
        bestD = d;
      }
    }
    this.nearLantern = best;
    const prompt = $('prompt');
    const actBtn = $('btn-act');
    if (best) {
      // au-dessus de la lanterne, mais toujours dans l'écran (caméra proche ou en contre-plongée)
      const v = new THREE.Vector3(best.def.x, best.def.y + 1.3, best.def.z).project(this.camera);
      const px = THREE.MathUtils.clamp((v.x * 0.5 + 0.5) * innerWidth, 120, innerWidth - 120);
      const py = THREE.MathUtils.clamp((-v.y * 0.5 + 0.5) * innerHeight, 150, innerHeight - 140);
      prompt.style.left = `${px}px`;
      prompt.style.top = `${py}px`;
      prompt.querySelector('.label')!.textContent = 'Rallumer la lanterne';
      prompt.hidden = v.z > 1;
      actBtn.hidden = false;
      actBtn.querySelector('span')!.textContent = 'Rallumer';
      if (act) this.openExercise(best.def.subject, best.def.title, best);
    } else {
      prompt.hidden = true;
      actBtn.hidden = true;
    }
  }

  private debugKeys(): void {
    if (!params.debug) return;
    const p = this.body.pos;
    $('debug').textContent = `FPS ${this.fps.toFixed(0)}  ×${this.pixelRatio}\npos ${p.x.toFixed(1)} ${p.y.toFixed(2)} ${p.z.toFixed(1)}  sol:${this.body.onGround ? 'oui' : 'non'}\nL: allumer la suivante  T: aller à la suivante`;
  }

  private debugAction(key: string): void {
    if (!params.debug || this.state !== 'play') return;
    const next = this.lanterns.find((l) => !l.lit);
    if (!next) return;
    if (key === 'KeyL') this.lightLantern(next);
    if (key === 'KeyT') {
      this.body.pos = { x: next.def.x + 0.75, y: next.def.y + 0.1, z: next.def.z };
      this.body.vel = { x: 0, y: 0, z: 0 };
      this.rig.snap(next.def.x + 0.75, next.def.y, next.def.z);
    }
  }

  private trackTime(dt: number): void {
    if (document.hidden) return;
    this.playAcc += dt;
    this.sessionPlay += dt;
    if (this.playAcc >= 1) {
      addPlaytime(this.profile, Math.floor(this.playAcc));
      this.playAcc -= Math.floor(this.playAcc);
      if (this.state === 'play' && this.profile.breakMin && this.sessionPlay >= this.profile.breakMin * 60) {
        this.showBreak();
        return;
      }
    }
    this.saveTimer += dt;
    if (this.saveTimer > 10) {
      this.saveTimer = 0;
      this.persist();
      this.persistProfile();
    }
  }

  private updateWorld(dt: number): void {
    // Ambiance qui évolue doucement vers celle du nombre de lanternes allumées
    const m = this.targetMood();
    const k = Math.min(1, dt * 0.6);
    this.mood.sat += (m.sat - this.mood.sat) * k;
    this.mood.near += (m.near - this.mood.near) * k;
    this.mood.far += (m.far - this.mood.far) * k;
    this.mood.fog.lerp(new THREE.Color(m.fog), k);
    worldSat.value = this.mood.sat;
    const fog = this.scene.fog as THREE.Fog;
    fog.near = this.mood.near;
    fog.far = this.mood.far;
    fog.color.copy(this.mood.fog);
    this.renderer.setClearColor(this.mood.fog);

    this.sky.position.copy(this.camera.position);
    this.sun.position.copy(this.camera.position).add(new THREE.Vector3(-420, 70, 160));
    this.sun.material.opacity = 0.35 + this.mood.sat * 0.6;
    if (this.beam.visible) {
      this.beam.rotation.y = this.time * 0.6;
      // le faisceau s'efface quand on est tout près (sinon il éblouit au sommet du phare)
      const d = this.camera.position.distanceTo(this.beam.position);
      this.beamMat.opacity = 0.22 * THREE.MathUtils.clamp((d - 8) / 25, 0, 1);
    }

    const windOn = this.save.lanterns.includes('l10');
    for (const r of this.rotors) r.rotation.z -= dt * (windOn ? 0.9 : 0.08);
    this.fireworks.update(dt);
    sfx.update(dt, this.mood.sat);

    const p = this.body.pos;
    // L'ombre du soleil suit le chat (alignée sur les texels pour éviter le scintillement)
    if (this.shadowsOn) {
      const step = 32 / this.sunLight.shadow.mapSize.x;
      const cx = Math.round(p.x / step) * step, cz = Math.round(p.z / step) * step;
      const cy = p.y < -4 ? -10 : p.z < 30 ? 0 : p.z < 44 ? 3 : p.z < 58 ? 6 : 9;
      this.sunLight.target.position.set(cx, cy, cz);
      this.sunLight.position.set(cx - 22, cy + 26, cz + 14);
    }
    for (const sg of this.signs) sg.update(dt, this.time);
    if (this.dust.points.visible) this.dust.update(this.time, new THREE.Vector3(p.x, p.y, p.z));
    for (const l of this.lanterns) l.update(dt, l === this.nearLantern);
    // les objets lointains ne sont pas dessinés (moins d'appels de dessin sur tablette)
    for (const c of [...this.croqs, ...this.accs]) {
      if (!c.taken) {
        const dx = c.spot.x - p.x, dy = c.spot.y - p.y, dz = c.spot.z - p.z;
        c.group.visible = dx * dx + dy * dy + dz * dz < 45 * 45;
      }
      if (c.group.visible) c.update(dt);
    }
    for (const w of Object.values(this.fogWalls)) w.update(dt, this.time);
    this.lumo.update(dt, new THREE.Vector3(p.x, p.y, p.z), this.heading, this.camera.position);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) $('toast').hidden = true;
    }
  }

  /** Si la tablette peine, on réduit la résolution de rendu. */
  private adaptQuality(dt: number): void {
    if (this.perf.checked || this.state !== 'play') return;
    this.perf.frames++;
    this.perf.time += dt;
    if (this.perf.time > 4) {
      this.perf.checked = true;
      const avg = this.perf.frames / this.perf.time;
      if (avg < 40 && this.pixelRatio > 1) {
        this.pixelRatio = 1;
        this.renderer.setPixelRatio(1);
        this.resize();
        this.perf = { frames: 0, time: 0, checked: false };
      } else if (avg < 30 && this.shadowsOn) {
        this.shadowsOn = false;
        this.sunLight.castShadow = false;
      }
    }
  }

  /** Raccourcis de test (avec #debug ou ?debug). */
  installDebug(): void {
    addEventListener('keydown', (e) => this.debugAction(e.code));
  }
}
