// Paramètres de test, lus dans l'adresse.
// En local : ?debug&exo=maths&name=Moka  — Dans un aperçu en ligne : #debug, #exo-maths, #jouer, #reset…
const query = new URLSearchParams(location.search);
const hashParts = location.hash.replace(/^#/, '').split(/[&+]/).filter(Boolean);

function flag(name: string): boolean {
  return query.has(name) || hashParts.some((p) => p === name || p.startsWith(name + '-') || p.startsWith(name + '='));
}

function value(name: string): string | null {
  const q = query.get(name);
  if (q) return q;
  const h = hashParts.find((p) => p.startsWith(name + '-') || p.startsWith(name + '='));
  return h ? decodeURIComponent(h.slice(name.length + 1)) : null;
}

export const params = {
  /** Affiche FPS, position, et active les raccourcis de test (L, T, K). */
  debug: flag('debug'),
  /** Efface la sauvegarde au démarrage. */
  reset: flag('reset'),
  /** Qualité graphique minimale (tablettes modestes). */
  low: flag('low'),
  /** Ouvre directement un exercice : francais, maths ou anglais. */
  exo: value('exo') ?? (flag('exo') ? 'francais' : null),
  /** Saute l'écran titre (et le choix du nom, avec « Moka » par défaut). */
  skip: flag('jouer'),
  /** Nom du chat imposé (saute le choix du nom). */
  name: value('name'),
};
