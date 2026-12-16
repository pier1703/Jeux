# Lumibrume — Les Lanternes du Vieux Port

Jeu éducatif d'exploration en 3D pour le CM2 (10-11 ans). On dirige un petit chat agile sur les toits
d'une ville portuaire envahie par la Brume Grise. Chaque lanterne rallumée (en réussissant 3 questions de
français, maths ou anglais) fait reculer la brume, rend ses couleurs à la ville et ouvre un nouveau passage.

- **Zone 1, la vieille ville** — 4 lanternes : Mots (français), Nombres (maths), Voyageurs (anglais,
  sur la Capitainerie) et la Grande Lanterne de l'Horloge (tout mélangé, en haut de la tour).
- **Zone 2, le Port et les Quais** — on y descend par l'escalier taillé dans la falaise (brèche à l'ouest
  du garde-corps, ouverte par la Grande Lanterne). 4 lanternes : la Halle aux Poissons (français),
  la Grue des docks (maths, au bout de sa flèche), La Mouette dans la marina (anglais, en haut du mât)
  et le Grand Phare (tout mélangé, escalier en spirale). Tomber à l'eau ramène simplement au dernier sol sûr.
- **Zone 3, la Colline aux Jardins** — derrière la Porte des Jardins (nord de la place, ouverte par le
  Grand Phare), trois terrasses reliées par des escaliers. 4 lanternes : la Serre (français), le Moulin
  (maths, ses ailes se remettent à tourner), le Château d'eau au bout de l'aqueduc (anglais) et
  l'Observatoire (tout mélangé, sur le dôme). Feu d'artifice à la fin.
- **Zone 4, le Quartier des Canaux** — derrière la Porte du Canal (ouest de la place, ouverte par
  l'Observatoire). 4 lanternes : le Marché couvert (français), l'Écluse (maths), la Bibliothèque au bout
  d'une course sur les toits (anglais) et la Montgolfière en haut de la Tour d'amarrage (tout mélangé).
- Récompenses : croquettes (83), accessoires cachés (écharpe, casquette, nœud, bonnet de pêcheur,
  chapeau de paille, foulard jaune) et 4 récompenses de quartier : Grelot doré, Médaille du Phare,
  Cape étoilée et Lunettes d'aviateur.
- **Carte** (menu pause) : voyage rapide vers chaque quartier débloqué, avec les lanternes et
  croquettes trouvées par quartier.
- **Sons** fabriqués par le jeu lui-même (aucun fichier, aucun réseau) : sauts, croquettes, lanternes,
  bonnes et mauvaises réponses, vent et petite boîte à musique. Coupables dans le menu pause.
- Exercices : environ 130 questions de français et d'anglais, plus des générateurs de maths
  (calcul, fractions, décimaux, mesures, durées, géométrie, proportionnalité, problèmes).
- 100 % hors ligne : aucune publicité, aucun appel réseau, sauvegarde locale (`localStorage`).
- Tablette Android en paysage (référence 1280 × 800) et ordinateur (clavier/souris).

## Garde-fous et espace parent

- Rappel de pause toutes les 30 min (20 s d'attente). Pas de limite quotidienne dans le jeu :
  elle se règle avec le contrôle parental de la tablette (Family Link).
- Code parent par défaut : **1703** (modifiable). Il ouvre l'espace parent
  (écran titre ou pause → « Espace parent »).
- Espace parent : temps de jeu sur 7 jours, réussite par matière, notions sous 80 %, dernières erreurs,
  réglages (pause, nombre de bonnes réponses, qualité graphique), nom du chat, code, remise à zéro.
- Après 3 codes faux, le clavier est bloqué 30 s.

## Commandes

| Action  | Tablette                    | Ordinateur                  |
|---------|-----------------------------|-----------------------------|
| Marcher | glisser sur la moitié gauche | Z Q S D ou flèches         |
| Caméra  | glisser sur la moitié droite | glisser la souris, molette |
| Sauter  | bouton Sauter               | Espace                      |
| Agir    | bouton qui apparaît         | E ou Entrée                 |
| Pause   | bouton en haut à droite     | Échap ou P                  |

## Développement

```sh
cd lumibrume
npm install
npm run dev      # serveur local avec rechargement (http://localhost:5173)
npm run check    # vérification TypeScript
npm test         # tests : questions, physique, parcours des quatre zones, objets bien placés, sauvegarde
npm run build    # vérifie + teste + construit dist/index.html (un seul fichier autonome)
```

`dist/index.html` s'ouvre directement dans Chrome, sans serveur.

### Paramètres de test (dans l'adresse)

| Paramètre            | Effet                                                  |
|----------------------|--------------------------------------------------------|
| `?debug` / `#debug`  | FPS et position ; touche **T** = aller à la lanterne suivante, **L** = l'allumer |
| `?reset` / `#reset`  | efface la sauvegarde                                    |
| `?jouer` / `#jouer`  | saute l'écran titre                                     |
| `?name=Moka`         | démarre une partie avec ce nom                          |
| `?exo=maths` / `#exo-maths` | ouvre un exercice d'entraînement (`francais`, `maths`, `anglais`) |
| `?low` / `#low`      | qualité graphique minimale                              |

Les paramètres `?…` se combinent : `?debug&name=Moka&exo=anglais`.

## Structure

```
src/main.ts           démarrage
src/game.ts           boucle de jeu, états, interface, lanternes, sauvegarde
src/physics.ts        déplacement du chat (sauts, rebords agrippés, marches)
src/camera.ts         caméra à la troisième personne avec anti-collision
src/input.ts          clavier, souris, tactile (joystick + boutons)
src/cat.ts            modèle 3D du chat (corps souple, pattes articulées), animation, accessoires
src/catFur.ts         pelages peints par le code (rayures, ventre, yeux)
src/world/level.ts    les 4 quartiers : ville, port, colline, canaux
src/world/builder.ts  fusion du décor en blocs de 18 m (rapide sur tablette)
src/world/material.ts matière du décor : pavés, tuiles, briques, bois, usure, pluie
src/world/props.ts    lanternes, croquettes, brume, enseignes, flaques, poussière, Lumo, feu d'artifice, moulin
src/audio.ts          sons synthétisés (Web Audio, sans fichier)
src/edu/questions.ts  banque d'exercices CM2
src/edu/exercise.ts   fenêtre d'exercice
src/save.ts           sauvegarde locale (aventure + profil parent), statistiques, temps de jeu
src/ui/parent.ts      clavier du code parent et espace parent
tests/                tests automatiques (dont la faisabilité de chaque saut du niveau)
```
