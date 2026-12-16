// Banque d'exercices CM2 (programme cycle 3), sur le thème de Lumibrume.
import type { NotionStat, Subject } from '../save';

export interface Question {
  subject: Subject;
  notion: string;
  prompt: string;
  kind: 'choice' | 'number';
  choices?: string[];
  answer: string;
  explain: string;
  /** Identifiant stable pour éviter les répétitions. */
  key: string;
}

type Gen = () => Question;

let rand: () => number = Math.random;
/** Pour les tests : rend le tirage reproductible. */
export function setRandom(fn: () => number): void {
  rand = fn;
}

const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Nombre au format français : 452 318 ou 2,75 */
export function fr(n: number): string {
  return n.toLocaleString('fr-FR', { maximumFractionDigits: 3 }).replace(/ | /g, ' ');
}

/** Compare une réponse saisie au clavier avec la réponse attendue (virgule ou point acceptés). */
export function numberMatches(given: string, answer: string): boolean {
  const norm = (s: string) => parseFloat(s.replace(/\s/g, '').replace(',', '.'));
  const g = norm(given);
  const a = norm(answer);
  return Number.isFinite(g) && Math.abs(g - a) < 1e-6;
}

function choice(subject: Subject, notion: string, prompt: string, answer: string, wrongs: string[], explain: string): Question {
  return { subject, notion, prompt, kind: 'choice', choices: shuffle([answer, ...wrongs]), answer, explain, key: `${notion}|${prompt}` };
}

function num(notion: string, prompt: string, answer: number, explain: string): Question {
  return { subject: 'maths', notion, prompt, kind: 'number', answer: String(answer), explain, key: `${notion}|${prompt}` };
}

// ───────────────────────────── MATHS (générées) ─────────────────────────────
const MATHS: Record<string, Gen[]> = {
  'Multiplication': [
    () => {
      const a = int(6, 9), b = int(4, 9);
      return num('Multiplication', `Sur le quai, il y a ${a} piles de ${b} caisses. Combien de caisses en tout ?`, a * b, `${a} × ${b} = ${a * b}.`);
    },
    () => {
      const a = int(12, 45), b = int(3, 8);
      return num('Multiplication', `Une lanterne brûle ${a} minutes par soir. Combien de minutes en ${b} soirs ?`, a * b, `${a} × ${b} = ${a * b} (pense à ${a} × ${b} = ${Math.floor(a / 10) * 10} × ${b} + ${a % 10} × ${b}).`);
    },
  ],
  'Division': [
    () => {
      const b = int(3, 9), q = int(4, 12);
      return num('Division', `${b * q} croquettes sont partagées équitablement entre ${b} chats. Combien chacun en reçoit-il ?`, q, `${b * q} ÷ ${b} = ${q}, car ${b} × ${q} = ${b * q}.`);
    },
    () => {
      const b = int(4, 9), q = int(5, 15), r = int(1, b - 1);
      const n = b * q + r;
      return num('Division', `Le pêcheur range ${n} poissons dans des paniers de ${b}. Combien de paniers pleins peut-il remplir ?`, q, `${n} = ${b} × ${q} + ${r}. Il remplit ${q} paniers et il reste ${r} poissons.`);
    },
  ],
  'Nombres décimaux': [
    () => {
      const i = int(1, 9);
      const opts = [i + 0.5, i + 0.45, i + 0.405, i + 0.05].map(fr);
      return choice('maths', 'Nombres décimaux', 'Quel nombre est le plus grand ?', fr(i + 0.5), opts.slice(1),
        `Même partie entière (${i}) : on compare les dixièmes. 5 dixièmes, c'est plus que 4 ou 0 dixième.`);
    },
    () => {
      const a = int(11, 49) / 10, b = int(105, 395) / 100;
      const s = Math.round((a + b) * 100) / 100;
      return num('Nombres décimaux', `Le chat parcourt ${fr(a)} m puis ${fr(b)} m sur les toits. Quelle distance en tout (en m) ?`, s,
        `On aligne les virgules : ${fr(a)} + ${fr(b)} = ${fr(s)}.`);
    },
    () => {
      const n = int(105, 999) / 100;
      const m = pick([10, 100, 1000]);
      const r = Math.round(n * m * 1000) / 1000;
      return num('Nombres décimaux', `Calcule : ${fr(n)} × ${fr(m)}`, r,
        `Multiplier par ${fr(m)}, c'est décaler les chiffres de ${String(m).length - 1} rang(s) vers la gauche : ${fr(r)}.`);
    },
  ],
  'Fractions': [
    () => {
      const d = pick([2, 3, 4, 5, 10]), n = int(1, d - 1), k = int(2, 8);
      const total = d * k;
      return num('Fractions', `Les ${n}/${d} des ${total} bateaux sont rentrés au port. Combien de bateaux sont rentrés ?`, n * k,
        `${total} ÷ ${d} = ${k}, puis ${k} × ${n} = ${n * k}.`);
    },
    () => {
      const sets: [string, string[], string][] = [
        ['2/4', ['2/3', '3/4', '1/3'], '2/4 = 1/2 : on a multiplié le haut et le bas par 2.'],
        ['3/6', ['3/5', '2/6', '6/3'], '3/6 = 1/2 : 3 est la moitié de 6.'],
        ['5/10', ['5/6', '1/5', '10/5'], '5/10 = 1/2 : 5 est la moitié de 10.'],
      ];
      const [a, w, e] = pick(sets);
      return choice('maths', 'Fractions', 'Quelle fraction est égale à 1/2 ?', a, w, e);
    },
    () => {
      const n = int(1, 9);
      return choice('maths', 'Fractions', `Quelle écriture décimale correspond à ${n}/10 ?`, fr(n / 10), [fr(n), fr(n / 100), `${n},10`], `${n}/10, c'est ${n} dixième${n > 1 ? 's' : ''} : ${fr(n / 10)}.`);
    },
    () => {
      const d = pick([3, 4, 5, 8]), n = int(d + 1, d * 2 - 1);
      return choice('maths', 'Fractions', `La fraction ${n}/${d} est-elle…`, 'plus grande que 1', ['plus petite que 1', 'égale à 1', 'égale à 0'], `Le numérateur (${n}) est plus grand que le dénominateur (${d}) : ${n}/${d} > 1.`);
    },
  ],
  'Mesures et conversions': [
    () => {
      const h = int(1, 3), m = pick([10, 15, 20, 30, 45]);
      return num('Mesures et conversions', `Le bateau navigue ${h} h ${m} min. Combien cela fait-il de minutes ?`, h * 60 + m, `1 h = 60 min, donc ${h} h = ${h * 60} min, + ${m} = ${h * 60 + m} min.`);
    },
    () => {
      const k = int(2, 9);
      return num('Mesures et conversions', `La côte mesure ${k} km. Combien de mètres ?`, k * 1000, `1 km = 1 000 m, donc ${k} km = ${fr(k * 1000)} m.`);
    },
    () => {
      const kg = int(11, 49) / 10;
      return num('Mesures et conversions', `Un sac de croquettes pèse ${fr(kg)} kg. Combien de grammes ?`, Math.round(kg * 1000), `1 kg = 1 000 g, donc ${fr(kg)} kg = ${fr(Math.round(kg * 1000))} g.`);
    },
    () => {
      const m = int(2, 9);
      return num('Mesures et conversions', `Une corde mesure ${m} m. Combien de centimètres ?`, m * 100, `1 m = 100 cm, donc ${m} m = ${m * 100} cm.`);
    },
  ],
  'Grands nombres': [
    () => {
      const n = int(102345, 987654);
      const digits = String(n);
      const ranks = [['unités', 5], ['dizaines', 4], ['centaines', 3], ['milliers', 2], ['dizaines de mille', 1], ['centaines de mille', 0]] as const;
      const [name, idx] = pick(ranks);
      const d = Number(digits[idx]);
      return num('Grands nombres', `Dans le nombre ${fr(n)}, quel est le chiffre des ${name} ?`, d, `Dans ${fr(n)}, le chiffre des ${name} est ${d}.`);
    },
  ],
  'Problèmes': [
    () => {
      const t = int(120, 250), a = int(25, 60), b = int(20, 55);
      return num('Problèmes', `Le marchand a ${t} poissons. Il en vend ${a} le matin et ${b} l'après-midi. Combien lui en reste-t-il ?`, t - a - b,
        `${a} + ${b} = ${a + b} poissons vendus, puis ${t} − ${a + b} = ${t - a - b}.`);
    },
    () => {
      const p = int(3, 9), n = int(3, 7), paid = Math.ceil((p * n) / 10) * 10 + 10;
      return num('Problèmes', `Une lanterne coûte ${p} €. Tu en achètes ${n} et tu paies avec ${paid} €. Combien te rend-on ?`, paid - p * n,
        `${n} × ${p} = ${p * n} €, puis ${paid} − ${p * n} = ${paid - p * n} €.`);
    },
  ],
  'Proportionnalité': [
    () => {
      const k = int(2, 6), a = int(2, 5), b = int(6, 10);
      return num('Proportionnalité', `${a} caisses de poissons pèsent ${a * k * 5} kg. Combien pèsent ${b} caisses identiques (en kg) ?`, b * k * 5,
        `Une caisse pèse ${a * k * 5} ÷ ${a} = ${k * 5} kg, donc ${b} caisses pèsent ${b} × ${k * 5} = ${b * k * 5} kg.`);
    },
    () => {
      const v = int(2, 5), t = int(3, 8);
      return num('Proportionnalité', `Un bateau avance de ${v} km en 1 heure, toujours à la même vitesse. Combien de km fait-il en ${t} heures ?`, v * t,
        `En 1 h : ${v} km. En ${t} h : ${t} fois plus, soit ${v} × ${t} = ${v * t} km.`);
    },
  ],
  'Géométrie': [
    () => {
      const shapes: [string, number][] = [['un triangle', 3], ['un carré', 4], ['un rectangle', 4], ['un pentagone', 5], ['un hexagone', 6], ['un octogone', 8]];
      const [name, n] = pick(shapes);
      return num('Géométrie', `Combien de côtés a ${name} ?`, n, `${name[0].toUpperCase() + name.slice(1)} a ${n} côtés.`);
    },
    () => choice('maths', 'Géométrie', 'Combien d\'angles droits a un rectangle ?', '4', ['2', '0', '3'], 'Un rectangle a 4 angles droits, comme un carré.'),
    () => {
      const r = int(2, 9);
      return num('Géométrie', `Le bassin du jardin est un cercle de rayon ${r} m. Quel est son diamètre (en m) ?`, 2 * r, `Le diamètre vaut 2 fois le rayon : 2 × ${r} = ${2 * r} m.`);
    },
    () => choice('maths', 'Géométrie', 'Quelle lettre a un axe de symétrie vertical ?', 'A', ['F', 'G', 'R'], 'Si on plie le A en deux de haut en bas, les deux moitiés se superposent.'),
    () => choice('maths', 'Géométrie', 'Un triangle qui a 3 côtés de même longueur est…', 'équilatéral', ['rectangle', 'isocèle seulement', 'quelconque'], 'Équi-latéral : « côtés égaux ». Ses 3 angles sont aussi égaux.'),
  ],
  'Calcul mental': [
    () => {
      const a = int(12, 49);
      return num('Calcul mental', `Le meunier a ${a} sacs de farine. Il en reçoit le double. Combien de sacs reçoit-il ?`, a * 2, `Le double de ${a}, c'est ${a} + ${a} = ${a * 2}.`);
    },
    () => {
      const a = int(6, 49) * 2;
      return num('Calcul mental', `Quelle est la moitié de ${a} ?`, a / 2, `${a} ÷ 2 = ${a / 2}.`);
    },
    () => {
      const a = int(11, 99), b = pick([9, 19, 29]);
      return num('Calcul mental', `Calcule : ${a} + ${b}`, a + b, `Astuce : + ${b} c'est + ${b + 1} − 1 : ${a} + ${b + 1} = ${a + b + 1}, puis − 1 = ${a + b}.`);
    },
    () => {
      const a = int(3, 9), b = pick([25, 50]);
      return num('Calcul mental', `Calcule : ${a} × ${b}`, a * b, b === 25 ? `${a} × 25 = ${a} × 100 ÷ 4 = ${a * b}.` : `${a} × 50 = ${a} × 100 ÷ 2 = ${a * b}.`);
    },
  ],
  'Durées': [
    () => {
      const h = int(8, 16), m = pick([0, 15, 30, 45]), d = pick([20, 30, 45, 50]);
      const end = h * 60 + m + d;
      const hh = Math.floor(end / 60), mm = end % 60;
      return choice('maths', 'Durées', `Le marché ouvre à ${h} h ${String(m).padStart(2, '0')}. Le chat y reste ${d} minutes. À quelle heure repart-il ?`, `${hh} h ${String(mm).padStart(2, '0')}`,
        [...new Set([`${hh} h ${String((mm + 10) % 60).padStart(2, '0')}`, `${h + 1} h ${String(d).padStart(2, '0')}`, `${h} h ${String(m + d).padStart(2, '0')}`, `${hh + 1} h ${String(mm).padStart(2, '0')}`])].filter((x) => x !== `${hh} h ${String(mm).padStart(2, '0')}`).slice(0, 3),
        `${h} h ${String(m).padStart(2, '0')} + ${d} min = ${hh} h ${String(mm).padStart(2, '0')} (60 minutes font 1 heure).`);
    },
    () => {
      const a = int(2, 5);
      return num('Durées', `Les ailes du moulin font un tour en ${a} secondes. Combien de tours en 1 minute ?`, 60 / a, `1 min = 60 s, et 60 ÷ ${a} = ${60 / a} tours.`);
    },
  ],
  'Périmètre et aire': [
    () => {
      const L = int(5, 12), l = int(2, L - 1);
      return num('Périmètre et aire', `Un toit rectangulaire mesure ${L} m sur ${l} m. Quel est son périmètre (en m) ?`, 2 * (L + l), `Périmètre = 2 × (${L} + ${l}) = ${2 * (L + l)} m.`);
    },
    () => {
      const L = int(4, 10), l = int(2, 6);
      return num('Périmètre et aire', `Une place rectangulaire mesure ${L} m sur ${l} m. Quelle est son aire (en m²) ?`, L * l, `Aire = longueur × largeur = ${L} × ${l} = ${L * l} m².`);
    },
  ],
};

// ───────────────────────────── FRANÇAIS (banque) ─────────────────────────────
type Item = [prompt: string, answer: string, wrongs: string[], explain: string];
const FRANCAIS: Record<string, Item[]> = {
  'Homophones': [
    ['Le chat ___ sauté sur le toit.', 'a', ['à'], 'On peut dire « avait sauté » : c\'est le verbe avoir, donc « a ».'],
    ['Lumo vole jusqu\'___ la tour.', 'à', ['a'], 'On ne peut pas dire « avait » : c\'est la préposition « à ».'],
    ['La lanterne ___ éteinte.', 'est', ['et'], 'On peut dire « était » : c\'est le verbe être, donc « est ».'],
    ['Le chat ___ la luciole explorent le port.', 'et', ['est'], 'On peut dire « et puis » : c\'est le mot de liaison « et ».'],
    ['Les marins ___ fatigués.', 'sont', ['son'], 'On peut dire « étaient » : c\'est le verbe être, donc « sont ».'],
    ['Le chat lèche ___ museau.', 'son', ['sont'], 'On peut dire « le museau à lui » : c\'est le déterminant « son ».'],
    ['Regarde ___ bateaux, là-bas !', 'ces', ['ses'], 'On les montre du doigt : « ces » (on peut dire « ces bateaux-là »).'],
    ['Le pêcheur répare ___ filets.', 'ses', ['ces'], 'Les filets sont à lui : « ses » (on peut dire « les siens »).'],
    ['Les enfants ___ vu la brume.', 'ont', ['on'], 'On peut dire « avaient » : c\'est le verbe avoir, donc « ont ».'],
    ['___ voit la mer depuis la tour.', 'On', ['Ont'], 'On peut remplacer par « il » : c\'est le pronom « on ».'],
    ['___ se cache la dernière lanterne ?', 'Où', ['Ou'], '« Où » indique un lieu (il a un accent). « Ou » veut dire « ou bien ».'],
    ['Tu préfères la serre ___ le moulin ?', 'ou', ['où'], 'On peut dire « ou bien » : c\'est « ou » sans accent.'],
    ['Le chat ___ faufile entre les fleurs.', 'se', ['ce'], '« Se faufiler » : « se » va avec le verbe (je me faufile, il se faufile).'],
    ['___ moulin est très ancien.', 'Ce', ['Se'], 'On peut dire « ce moulin-là » : c\'est le déterminant « ce ».'],
    ['La luciole est ___, au-dessus du bassin.', 'là', ['la'], '« Là » indique un endroit (on peut dire « là-bas »).'],
    ['Le chat regarde ___ lune.', 'la', ['là'], '« La » est un déterminant devant le nom « lune ».'],
    ['Lumo ___ envolé vers la colline.', 's\'est', ['c\'est', 'ses'], 'Verbe « s\'envoler » au passé composé : il s\'est envolé.'],
    ['___ la plus belle vue de la ville !', 'C\'est', ['S\'est', 'Ses'], 'On peut dire « cela est » : c\'est.'],
  ],
  'Conjugaison': [
    ['Futur — nous (grimper) sur la tour.', 'grimperons', ['grimpons', 'grimpions', 'grimperont'], 'Au futur, avec « nous » : -rons → nous grimperons.'],
    ['Passé composé — le chat (sauter).', 'a sauté', ['sautait', 'saute', 'sautera'], 'Passé composé = avoir ou être au présent + participe passé : il a sauté.'],
    ['Imparfait — nous (être).', 'étions', ['sommes', 'serons', 'étaient'], 'Imparfait du verbe être : nous étions.'],
    ['Présent — vous (faire).', 'faites', ['faisez', 'faisons', 'font'], 'Verbe irrégulier : vous faites.'],
    ['Futur — ils (aller).', 'iront', ['alleront', 'vont', 'allaient'], 'Le verbe aller change de radical au futur : ils iront.'],
    ['Présent — je (finir).', 'finis', ['finit', 'finissons', 'finirai'], 'Verbe du 2e groupe : je finis.'],
    ['Imparfait — tu (chanter).', 'chantais', ['chantait', 'chantes', 'chanteras'], 'À l\'imparfait, avec « tu » : -ais → tu chantais.'],
    ['Passé composé — elles (venir).', 'sont venues', ['ont venu', 'sont venu', 'venaient'], 'Venir se conjugue avec être : le participe s\'accorde avec « elles ».'],
    ['Futur — je (pouvoir).', 'pourrai', ['pouvrai', 'peux', 'pourrais'], 'Futur de pouvoir : je pourrai (avec deux r).'],
    ['Présent — ils (prendre).', 'prennent', ['prenent', 'prendent', 'prenons'], 'Présent de prendre : ils prennent (deux n).'],
    ['Passé simple — il (marcher).', 'marcha', ['marchait', 'marchera', 'marchat'], 'Passé simple des verbes en -er, avec « il » : -a → il marcha.'],
    ['Passé simple — ils (chanter).', 'chantèrent', ['chantaient', 'chanteront', 'chantirent'], 'Verbes en -er, avec « ils » : -èrent → ils chantèrent.'],
    ['Passé simple — il (être).', 'fut', ['était', 'sera', 'fût'], 'Passé simple du verbe être : il fut.'],
    ['Passé simple — elle (avoir).', 'eut', ['avait', 'aura', 'ut'], 'Passé simple du verbe avoir : elle eut.'],
    ['Futur — tu (voir).', 'verras', ['voiras', 'vois', 'voyais'], 'Le verbe voir change de radical au futur : tu verras.'],
    ['Présent — nous (manger).', 'mangeons', ['mangons', 'mangeont', 'mangions'], 'On garde le e devant -ons pour garder le son « je » : nous mangeons.'],
    ['Impératif — (grimper), 2e personne du singulier.', 'grimpe', ['grimpes', 'grimpez', 'grimpons'], 'À l\'impératif, les verbes en -er n\'ont pas de s : grimpe !'],
  ],
  'Accords': [
    ['Les lanternes ___ dans la nuit. (briller)', 'brillent', ['brille', 'brilles'], 'Le sujet « les lanternes » est au pluriel : -ent.'],
    ['Des toits ___ (rouge)', 'rouges', ['rouge', 'rougent'], 'L\'adjectif s\'accorde avec « toits » (masculin pluriel) : rouges.'],
    ['Les rues sont ___ (silencieux)', 'silencieuses', ['silencieux', 'silencieuse'], '« Les rues » est féminin pluriel : silencieuses.'],
    ['Un chat et une chatte ___ (curieux)', 'curieux', ['curieuses', 'curieuse'], 'Masculin + féminin → l\'accord se fait au masculin pluriel.'],
    ['Un cheval → des ___', 'chevaux', ['chevals', 'chevaus'], 'Les noms en -al font souvent -aux au pluriel.'],
    ['Un festival → des ___', 'festivals', ['festivaux', 'festivales'], 'Exception : festival, bal, carnaval, chacal… prennent un s.'],
    ['Un bijou → des ___', 'bijoux', ['bijous', 'bijou'], 'Bijou, caillou, chou, genou, hibou, joujou, pou prennent un x.'],
    ['Les fleurs sont ___ ce matin. (arrivé)', 'arrivées', ['arrivé', 'arrivés', 'arriver'], 'Avec être, le participe passé s\'accorde avec le sujet « les fleurs » (féminin pluriel).'],
    ['La lanterne a ___ toute la nuit. (brillé)', 'brillé', ['brillée', 'briller', 'brillés'], 'Avec avoir, le participe passé ne s\'accorde pas avec le sujet.'],
    ['Un oiseau → des ___', 'oiseaux', ['oiseaus', 'oiseau'], 'Les noms en -eau prennent un x au pluriel.'],
    ['Les ailes du moulin ___ lentement. (tourner)', 'tournent', ['tourne', 'tournes', 'tourner'], 'Le sujet est « les ailes » (pluriel), pas « moulin » : tournent.'],
    ['Des pommes ___ (vert)', 'vertes', ['verts', 'vert', 'verte'], '« Pommes » est féminin pluriel : vertes.'],
  ],
  'Grammaire': [
    ['Dans « Le petit chat dort », quelle est la nature de « petit » ?', 'adjectif', ['nom', 'verbe', 'déterminant'], '« Petit » précise le nom « chat » : c\'est un adjectif.'],
    ['« Rapidement » est…', 'un adverbe', ['un adjectif', 'un verbe', 'un nom'], 'Il modifie un verbe (courir rapidement) : c\'est un adverbe.'],
    ['Dans « La brume cache la ville », quel est le sujet ?', 'La brume', ['cache', 'la ville'], 'C\'est la brume qui cache : « La brume » est le sujet.'],
    ['Dans « Lumo éclaire le chemin », quel est le verbe ?', 'éclaire', ['Lumo', 'chemin'], '« Éclaire » se conjugue (Lumo éclairait) : c\'est le verbe.'],
    ['Dans « Le marin répare son bateau », quel est le COD ?', 'son bateau', ['Le marin', 'répare'], 'Le marin répare quoi ? son bateau : c\'est le COD.'],
    ['« Quelle belle vue ! » est une phrase…', 'exclamative', ['interrogative', 'déclarative', 'impérative'], 'Elle exprime une émotion et finit par un point d\'exclamation.'],
    ['« Monte sur le toit. » est une phrase…', 'impérative', ['interrogative', 'exclamative', 'déclarative'], 'Elle donne un ordre ou un conseil : phrase impérative.'],
    ['Dans « Le soir, les lanternes brillent », que veut dire « Le soir » ?', 'quand (le temps)', ['où (le lieu)', 'comment (la manière)', 'qui (le sujet)'], '« Le soir » dit quand : c\'est un complément circonstanciel de temps.'],
    ['Dans « Le chat dort sur le toit », que veut dire « sur le toit » ?', 'où (le lieu)', ['quand (le temps)', 'comment (la manière)', 'quoi (le COD)'], '« Sur le toit » dit où : c\'est un complément circonstanciel de lieu.'],
    ['Dans « Il grimpe très vite », quel mot est un adverbe ?', 'très', ['grimpe', 'Il'], '« Très » modifie « vite » : c\'est un adverbe (vite aussi en est un).'],
  ],
  'Vocabulaire': [
    ['Un synonyme de « briller » :', 'scintiller', ['s\'éteindre', 'couler', 'grimper'], 'Scintiller veut dire briller par petits éclats.'],
    ['Le contraire de « monter » :', 'descendre', ['grimper', 'sauter', 'escalader'], 'On monte puis on descend.'],
    ['Quel mot est de la même famille que « mer » ?', 'marin', ['mère', 'maire', 'merle'], 'Marin, marée, maritime… viennent de « mer ».'],
    ['Que signifie « un phare » ?', 'une tour lumineuse qui guide les bateaux', ['un grand bateau', 'une lampe de poche', 'un pont'], 'Le phare éclaire la côte pour guider les bateaux la nuit.'],
    ['Que signifie « agile » ?', 'qui bouge avec facilité', ['qui est très lourd', 'qui a peur', 'qui dort beaucoup'], 'Un chat agile saute et grimpe avec facilité.'],
    ['Le préfixe « re- » dans « rallumer » veut dire…', 'de nouveau', ['le contraire', 'avant', 'très'], 'Rallumer = allumer de nouveau.'],
    ['Le contraire de « possible » :', 'impossible', ['dépossible', 'malpossible', 'repossible'], 'Le préfixe « im- » (devant p, b, m) donne le contraire.'],
    ['Quel mot est de la même famille que « jardin » ?', 'jardinier', ['jaune', 'jaune d\'œuf', 'jarre'], 'Jardinier, jardiner, jardinage… viennent de « jardin ».'],
    ['« Avoir un chat dans la gorge » veut dire…', 'avoir du mal à parler', ['avoir avalé un chat', 'avoir faim', 'ronronner'], 'C\'est une expression au sens figuré : la voix est enrouée.'],
    ['Un synonyme de « grimper » :', 'escalader', ['dévaler', 'glisser', 'tomber'], 'Grimper et escalader veulent dire monter en s\'aidant des pattes.'],
    ['Que signifie « un aqueduc » ?', 'un pont qui transporte de l\'eau', ['un bateau à voiles', 'une tour d\'horloge', 'un grand moulin'], 'Aque- vient du latin « aqua », l\'eau : l\'aqueduc conduit l\'eau.'],
  ],
  'Orthographe': [
    ['Complète : la te___pête', 'm', ['n'], 'Devant m, b et p, on écrit m au lieu de n : une tempête.'],
    ['Complète : une la___pe', 'm', ['n'], 'Devant p, on écrit m : une lampe.'],
    ['Complète : un ja___bon', 'm', ['n'], 'Devant b, on écrit m : un jambon.'],
    ['Complète : il va gri___ sur le toit.', 'mper', ['mpé', 'mpez'], 'Après « va », le verbe est à l\'infinitif : grimper (on peut dire « va mordre »).'],
    ['Complète : le chat a gri___ sur le toit.', 'mpé', ['mper', 'mpez'], 'Après « a », c\'est le participe passé : grimpé (on peut dire « a mordu »).'],
    ['Quel mot est bien écrit ?', 'toujours', ['toujour', 'toujoure', 'toujourt'], '« Toujours » prend toujours un s !'],
    ['Quel mot est bien écrit ?', 'beaucoup', ['beaucou', 'baucoup', 'beaucoupe'], 'Beaucoup : eau + coup.'],
  ],
};

// ───────────────────────────── ANGLAIS (banque) ─────────────────────────────
const ANGLAIS: Record<string, Item[]> = {
  'Couleurs': [
    ['Comment dit-on « rouge » en anglais ?', 'red', ['blue', 'green', 'yellow'], 'Rouge = red.'],
    ['Que veut dire « yellow » ?', 'jaune', ['vert', 'violet', 'blanc'], 'Yellow = jaune, comme la lumière des lanternes.'],
    ['Comment dit-on « bleu » en anglais ?', 'blue', ['brown', 'black', 'pink'], 'Bleu = blue, comme la mer.'],
    ['Que veut dire « green » ?', 'vert', ['gris', 'rouge', 'orange'], 'Green = vert.'],
  ],
  'Nombres': [
    ['Comment dit-on 12 en anglais ?', 'twelve', ['twenty', 'two', 'eleven'], '12 = twelve.'],
    ['« Fifteen », c\'est…', '15', ['50', '5', '16'], 'Fifteen = 15 (fifty = 50).'],
    ['« Thirty », c\'est…', '30', ['13', '3', '33'], 'Thirty = 30 (thirteen = 13).'],
    ['Comment dit-on 100 en anglais ?', 'one hundred', ['one thousand', 'ten', 'one million'], '100 = one hundred.'],
  ],
  'Animaux': [
    ['Comment dit-on « un oiseau » ?', 'a bird', ['a fish', 'a mouse', 'a horse'], 'Un oiseau = a bird.'],
    ['Que veut dire « a fish » ?', 'un poisson', ['un chien', 'une fée', 'un renard'], 'A fish = un poisson.'],
    ['Comment dit-on « une souris » ?', 'a mouse', ['a house', 'a moose', 'a duck'], 'Une souris = a mouse (a house = une maison).'],
  ],
  'Jours et mois': [
    ['Comment dit-on « lundi » ?', 'Monday', ['Sunday', 'Tuesday', 'Friday'], 'Lundi = Monday (Monday vient de « moon », la lune).'],
    ['Que veut dire « Wednesday » ?', 'mercredi', ['mardi', 'jeudi', 'week-end'], 'Wednesday = mercredi.'],
    ['Quel jour vient après « Friday » ?', 'Saturday', ['Thursday', 'Sunday', 'Monday'], 'Friday (vendredi) → Saturday (samedi).'],
    ['Comment dit-on « décembre » ?', 'December', ['November', 'October', 'January'], 'Décembre = December.'],
  ],
  'Le port et la ville': [
    ['Que veut dire « a boat » ?', 'un bateau', ['une botte', 'un bout', 'une boîte'], 'A boat = un bateau.'],
    ['Comment dit-on « la mer » ?', 'the sea', ['the sun', 'the sky', 'the street'], 'La mer = the sea.'],
    ['Que veut dire « a lighthouse » ?', 'un phare', ['une maison légère', 'une lampe', 'une étoile'], 'Light = lumière, house = maison : a lighthouse = un phare.'],
    ['Que veut dire « a roof » ?', 'un toit', ['une route', 'une roue', 'une porte'], 'A roof = un toit, le terrain de jeu du chat !'],
    ['Comment dit-on « une tour » ?', 'a tower', ['a town', 'a tree', 'a train'], 'Une tour = a tower.'],
    ['Que veut dire « a seagull » ?', 'une mouette', ['un phoque', 'un bateau', 'une vague'], 'A seagull = une mouette, l\'oiseau du port.'],
    ['Comment dit-on « un poisson » ?', 'a fish', ['a dish', 'a ship', 'a fork'], 'Un poisson = a fish.'],
    ['Que veut dire « a wave » ?', 'une vague', ['un vent', 'un mur', 'une ville'], 'A wave = une vague.'],
    ['Que veut dire « the harbour » ?', 'le port', ['la plage', 'le phare', 'la colline'], 'The harbour = le port.'],
  ],
  'Le jardin': [
    ['Que veut dire « a flower » ?', 'une fleur', ['une farine', 'un étage', 'une flèche'], 'A flower = une fleur.'],
    ['Comment dit-on « un arbre » ?', 'a tree', ['a three', 'a street', 'a train'], 'Un arbre = a tree (three = trois).'],
    ['Que veut dire « an apple » ?', 'une pomme', ['une abeille', 'une poire', 'un avion'], 'An apple = une pomme.'],
    ['Comment dit-on « un jardin » ?', 'a garden', ['a guardian', 'a kitchen', 'a garage'], 'Un jardin = a garden.'],
    ['Que veut dire « a bee » ?', 'une abeille', ['un lit', 'une bière', 'un bébé'], 'A bee = une abeille, comme celles des ruches.'],
    ['Comment dit-on « le soleil » ?', 'the sun', ['the son', 'the sea', 'the star'], 'Le soleil = the sun.'],
    ['Que veut dire « a star » ?', 'une étoile', ['un départ', 'une pierre', 'un escalier'], 'A star = une étoile (comme la Lanterne des Étoiles).'],
    ['Que veut dire « water » ?', 'l\'eau', ['le vent', 'la terre', 'le feu'], 'Water = l\'eau, celle de l\'aqueduc.'],
  ],
  'Les vêtements': [
    ['Que veut dire « a hat » ?', 'un chapeau', ['un chat', 'une chaise', 'un cœur'], 'A hat = un chapeau (a cat = un chat !).'],
    ['Comment dit-on « une écharpe » ?', 'a scarf', ['a scar', 'a shirt', 'a sock'], 'Une écharpe = a scarf.'],
    ['Que veut dire « a coat » ?', 'un manteau', ['un chat', 'une côte', 'un bateau'], 'A coat = un manteau.'],
    ['Comment dit-on « des chaussures » ?', 'shoes', ['socks', 'shirts', 'shorts'], 'Des chaussures = shoes.'],
  ],
  'Le corps': [
    ['Que veut dire « the head » ?', 'la tête', ['la main', 'le cœur', 'le lit'], 'The head = la tête.'],
    ['Comment dit-on « une oreille » ?', 'an ear', ['an eye', 'a nose', 'a year'], 'Une oreille = an ear (an eye = un œil).'],
    ['Que veut dire « a tail » ?', 'une queue', ['une table', 'une histoire', 'une tête'], 'A tail = une queue, comme celle du chat.'],
    ['Comment dit-on « les yeux » ?', 'the eyes', ['the ears', 'the eggs', 'the legs'], 'Les yeux = the eyes.'],
    ['Que veut dire « a leg » ?', 'une jambe (une patte)', ['un légume', 'une lettre', 'un lit'], 'A leg = une jambe, ou une patte pour un animal.'],
  ],
  'Phrases': [
    ['« I am ten years old » veut dire…', 'J\'ai dix ans.', ['Je suis à dix.', 'Il a dix ans.', 'J\'ai dix chats.'], 'En anglais, on dit « je suis dix ans vieux » : I am ten years old.'],
    ['Comment dire « Je m\'appelle Lumo » ?', 'My name is Lumo.', ['I am name Lumo.', 'Your name is Lumo.', 'His name is Lumo.'], 'Je m\'appelle… = My name is…'],
    ['« What\'s your name? » veut dire…', 'Comment t\'appelles-tu ?', ['Quel âge as-tu ?', 'Où habites-tu ?', 'Comment vas-tu ?'], 'Name = nom : What\'s your name? = Comment t\'appelles-tu ?'],
    ['Complète : She ___ a cat.', 'has', ['have', 'is', 'are'], 'Avec he / she / it, « have » devient « has ».'],
    ['Complète : They ___ happy.', 'are', ['is', 'am', 'has'], 'They are (ils sont).'],
    ['The cat is ___ the box. (sur)', 'on', ['in', 'under', 'at'], 'On = sur, in = dans, under = sous.'],
    ['« Where is the cat? » veut dire…', 'Où est le chat ?', ['Qui est le chat ?', 'Quand vient le chat ?', 'Le chat est là.'], 'Where = où.'],
    ['The bird is ___ the tree. (dans)', 'in', ['on', 'under', 'next'], 'In = dans.'],
    ['The mouse is ___ the table. (sous)', 'under', ['on', 'in', 'behind'], 'Under = sous.'],
    ['« I like apples » veut dire…', 'J\'aime les pommes.', ['Je mange des pommes.', 'Je suis une pomme.', 'Il aime les pommes.'], 'I like = j\'aime.'],
    ['Comment dire « Je n\'aime pas la pluie » ?', 'I don\'t like rain.', ['I not like rain.', 'I like not rain.', 'I doesn\'t like rain.'], 'Pour dire « ne… pas » : don\'t + verbe.'],
    ['« Can you climb? » veut dire…', 'Sais-tu grimper ?', ['Veux-tu manger ?', 'As-tu un chat ?', 'Où grimpes-tu ?'], 'Can = pouvoir / savoir, climb = grimper.'],
    ['Complète : I ___ a cat. (avoir)', 'have', ['has', 'am', 'is'], 'Avec I, you, we, they : have.'],
    ['« How many lanterns? » veut dire…', 'Combien de lanternes ?', ['Comment vont les lanternes ?', 'Où sont les lanternes ?', 'Quelle lanterne ?'], 'How many = combien.'],
  ],
};

function bankGens(subject: Subject, bank: Record<string, Item[]>): Record<string, Gen[]> {
  const out: Record<string, Gen[]> = {};
  for (const [notion, items] of Object.entries(bank)) {
    out[notion] = items.map(([p, a, w, e]) => () => choice(subject, notion, p, a, w, e));
  }
  return out;
}

export const GENERATORS: Record<Subject, Record<string, Gen[]>> = {
  maths: MATHS,
  francais: bankGens('francais', FRANCAIS),
  anglais: bankGens('anglais', ANGLAIS),
};

export function notionsOf(subject: Subject): string[] {
  return Object.keys(GENERATORS[subject]);
}

/**
 * Choisit une question : les notions les moins réussies reviennent plus souvent,
 * et on évite de reposer une question vue récemment.
 */
export function pickQuestion(subject: Subject, stats: Record<string, NotionStat>, recent: string[]): Question {
  const notions = notionsOf(subject);
  const weights = notions.map((n) => {
    const s = stats[n];
    const total = s ? s.ok + s.ko : 0;
    const rate = total ? s!.ok / total : 0.5;
    return 1 + (1 - rate) * 3;
  });
  let r = rand() * weights.reduce((a, b) => a + b, 0);
  let notion = notions[0];
  for (let i = 0; i < notions.length; i++) {
    r -= weights[i];
    if (r <= 0) {
      notion = notions[i];
      break;
    }
  }
  const gens = GENERATORS[subject][notion];
  let q = pick(gens)();
  for (let tries = 0; tries < 8 && recent.includes(q.key); tries++) q = pick(gens)();
  return q;
}
