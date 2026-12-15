// Sauvegarde 100 % locale (localStorage). Aucune donnée ne quitte l'appareil.
// Deux enregistrements séparés :
//  - la partie (progression de l'aventure), qu'une « Nouvelle partie » efface ;
//  - le profil parent (code, réglages, temps de jeu, résultats), qui survit aux nouvelles parties.
export type Subject = 'maths' | 'francais' | 'anglais';
export type LanternSubject = Subject | 'mixte';
export const SUBJECTS: Subject[] = ['francais', 'maths', 'anglais'];
export const SUBJECT_LABEL: Record<LanternSubject, string> = { francais: 'Français', maths: 'Maths', anglais: 'Anglais', mixte: 'Tout mélangé' };

export interface NotionStat { ok: number; ko: number }
export interface ErrorEntry {
  t: number;
  subject: Subject;
  notion: string;
  prompt: string;
  given: string;
  expected: string;
}

export interface SaveData {
  v: 1;
  catName: string;
  coat: string;
  created: number;
  croquettes: string[];
  lanterns: string[];
  accessories: string[];
  equipped: string[];
  flags: string[];
  pos: [number, number, number] | null;
  camYaw: number;
}

export type Quality = 'auto' | 'basse' | 'haute';

export interface Profile {
  v: 1;
  /** Code parent à 4 chiffres. */
  code: string;
  /** Limite de jeu par jour en minutes (0 = aucune). */
  dailyLimitMin: number;
  /** Rappel de pause toutes les N minutes (0 = aucun). */
  breakMin: number;
  /** Bonnes réponses nécessaires pour rallumer une lanterne. */
  required: number;
  quality: Quality;
  /** Minutes ajoutées par le parent, par jour. */
  bonus: Record<string, number>;
  /** Secondes de jeu par jour (clé AAAA-MM-JJ, heure locale). */
  playtime: Record<string, number>;
  stats: Record<Subject, Record<string, NotionStat>>;
  errors: ErrorEntry[];
}

export const SAVE_KEY = 'lumibrume.save.v1';
export const PROFILE_KEY = 'lumibrume.profil.v1';
export const DEFAULT_CODE = '1703';
const MAX_ERRORS = 30;

export function newSave(catName: string, coat: string): SaveData {
  return { v: 1, catName, coat, created: Date.now(), croquettes: [], lanterns: [], accessories: [], equipped: [], flags: [], pos: null, camYaw: 0 };
}

export function newProfile(): Profile {
  return {
    v: 1,
    code: DEFAULT_CODE,
    dailyLimitMin: 60,
    breakMin: 30,
    required: 3,
    quality: 'auto',
    bonus: {},
    playtime: {},
    stats: { maths: {}, francais: {}, anglais: {} },
    errors: [],
  };
}

const strArr = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
const numRec = (x: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) if (Number.isFinite(v)) out[k] = v as number;
  return out;
};

/** Complète une sauvegarde ancienne ou partielle avec les valeurs par défaut. */
export function migrate(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<SaveData>;
  if (typeof o.catName !== 'string' || !o.catName) return null;
  const base = newSave(o.catName, typeof o.coat === 'string' ? o.coat : 'roux');
  return {
    ...base,
    created: typeof o.created === 'number' ? o.created : base.created,
    croquettes: strArr(o.croquettes),
    lanterns: strArr(o.lanterns),
    accessories: strArr(o.accessories),
    equipped: strArr(o.equipped),
    flags: strArr(o.flags),
    pos: Array.isArray(o.pos) && o.pos.length === 3 && o.pos.every((n) => Number.isFinite(n)) ? (o.pos as [number, number, number]) : null,
    camYaw: Number.isFinite(o.camYaw) ? (o.camYaw as number) : 0,
  };
}

/** Lit un profil ; reprend les statistiques d'une ancienne sauvegarde (version 1) si besoin. */
export function migrateProfile(raw: unknown, legacySave?: unknown): Profile {
  const p = newProfile();
  const src = (raw && typeof raw === 'object' ? raw : legacySave && typeof legacySave === 'object' ? legacySave : {}) as Partial<Profile>;
  if (typeof src.code === 'string' && /^\d{4}$/.test(src.code)) p.code = src.code;
  if (Number.isFinite(src.dailyLimitMin)) p.dailyLimitMin = Math.max(0, src.dailyLimitMin as number);
  if (Number.isFinite(src.breakMin)) p.breakMin = Math.max(0, src.breakMin as number);
  if (Number.isFinite(src.required)) p.required = Math.min(6, Math.max(1, src.required as number));
  if (src.quality === 'basse' || src.quality === 'haute' || src.quality === 'auto') p.quality = src.quality;
  p.bonus = numRec(src.bonus);
  p.playtime = numRec(src.playtime);
  p.stats = {
    maths: { ...(src.stats?.maths ?? {}) },
    francais: { ...(src.stats?.francais ?? {}) },
    anglais: { ...(src.stats?.anglais ?? {}) },
  };
  p.errors = Array.isArray(src.errors) ? src.errors.slice(-MAX_ERRORS) : [];
  return p;
}

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const loadSave = (): SaveData | null => migrate(read(SAVE_KEY));
export const writeSave = (s: SaveData): boolean => write(SAVE_KEY, s);
export const loadProfile = (): Profile => migrateProfile(read(PROFILE_KEY), read(SAVE_KEY));
export const writeProfile = (p: Profile): boolean => write(PROFILE_KEY, p);

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* stockage indisponible */
  }
}

export function todayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function recordAnswer(p: Profile, subject: Subject, notion: string, ok: boolean, prompt: string, given: string, expected: string): void {
  const st = (p.stats[subject][notion] ??= { ok: 0, ko: 0 });
  if (ok) st.ok++;
  else {
    st.ko++;
    p.errors.push({ t: Date.now(), subject, notion, prompt, given, expected });
    if (p.errors.length > MAX_ERRORS) p.errors.splice(0, p.errors.length - MAX_ERRORS);
  }
}

export function addPlaytime(p: Profile, seconds: number, d = new Date()): void {
  const k = todayKey(d);
  p.playtime[k] = (p.playtime[k] ?? 0) + seconds;
}

/** Secondes de jeu encore autorisées aujourd'hui (Infinity si pas de limite). */
export function remainingToday(p: Profile, d = new Date()): number {
  if (!p.dailyLimitMin) return Infinity;
  const k = todayKey(d);
  return (p.dailyLimitMin + (p.bonus[k] ?? 0)) * 60 - (p.playtime[k] ?? 0);
}

/** Les 7 derniers jours (du plus ancien à aujourd'hui) avec les minutes jouées. */
export function lastDays(p: Profile, n = 7, today = new Date()): { key: string; label: string; minutes: number }[] {
  const out = [];
  const names = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = todayKey(d);
    out.push({ key, label: i === 0 ? 'auj.' : `${names[d.getDay()]} ${d.getDate()}`, minutes: Math.round((p.playtime[key] ?? 0) / 60) });
  }
  return out;
}
