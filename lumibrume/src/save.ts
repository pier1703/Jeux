// Sauvegarde 100 % locale (localStorage). Aucune donnée ne quitte l'appareil.
export type Subject = 'maths' | 'francais' | 'anglais';
export const SUBJECTS: Subject[] = ['francais', 'maths', 'anglais'];
export const SUBJECT_LABEL: Record<Subject, string> = { francais: 'Français', maths: 'Maths', anglais: 'Anglais' };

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
  stats: Record<Subject, Record<string, NotionStat>>;
  errors: ErrorEntry[];
  /** Secondes de jeu par jour (clé AAAA-MM-JJ, heure locale). */
  playtime: Record<string, number>;
}

export const SAVE_KEY = 'lumibrume.save.v1';
const MAX_ERRORS = 30;

export function newSave(catName: string, coat: string): SaveData {
  return {
    v: 1,
    catName,
    coat,
    created: Date.now(),
    croquettes: [],
    lanterns: [],
    accessories: [],
    equipped: [],
    flags: [],
    pos: null,
    camYaw: 0,
    stats: { maths: {}, francais: {}, anglais: {} },
    errors: [],
    playtime: {},
  };
}

/** Complète une sauvegarde ancienne ou partielle avec les valeurs par défaut. */
export function migrate(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<SaveData>;
  if (typeof o.catName !== 'string' || !o.catName) return null;
  const base = newSave(o.catName, typeof o.coat === 'string' ? o.coat : 'roux');
  const arr = (x: unknown) => (Array.isArray(x) ? x.filter((s) => typeof s === 'string') : []);
  return {
    ...base,
    created: typeof o.created === 'number' ? o.created : base.created,
    croquettes: arr(o.croquettes),
    lanterns: arr(o.lanterns),
    accessories: arr(o.accessories),
    equipped: arr(o.equipped),
    flags: arr(o.flags),
    pos: Array.isArray(o.pos) && o.pos.length === 3 && o.pos.every((n) => Number.isFinite(n)) ? (o.pos as [number, number, number]) : null,
    camYaw: Number.isFinite(o.camYaw) ? (o.camYaw as number) : 0,
    stats: {
      maths: { ...(o.stats?.maths ?? {}) },
      francais: { ...(o.stats?.francais ?? {}) },
      anglais: { ...(o.stats?.anglais ?? {}) },
    },
    errors: Array.isArray(o.errors) ? o.errors.slice(-MAX_ERRORS) : [],
    playtime: o.playtime && typeof o.playtime === 'object' ? { ...o.playtime } : {},
  };
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? migrate(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeSave(s: SaveData): boolean {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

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

export function recordAnswer(
  s: SaveData,
  subject: Subject,
  notion: string,
  ok: boolean,
  prompt: string,
  given: string,
  expected: string,
): void {
  const st = (s.stats[subject][notion] ??= { ok: 0, ko: 0 });
  if (ok) st.ok++;
  else {
    st.ko++;
    s.errors.push({ t: Date.now(), subject, notion, prompt, given, expected });
    if (s.errors.length > MAX_ERRORS) s.errors.splice(0, s.errors.length - MAX_ERRORS);
  }
}

export function addPlaytime(s: SaveData, seconds: number, d = new Date()): void {
  const k = todayKey(d);
  s.playtime[k] = (s.playtime[k] ?? 0) + seconds;
}
