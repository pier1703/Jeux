# Lumibrume — Les Lanternes du Vieux Port

Jeu éducatif d'exploration en 3D pour le CM2 (10-11 ans). On dirige un petit chat agile sur les toits
d'une ville portuaire envahie par la Brume Grise. Chaque lanterne rallumée (en réussissant 3 questions de
français, maths ou anglais) fait reculer la brume, rend ses couleurs à la ville et ouvre un nouveau passage.

- 100 % hors ligne : aucune publicité, aucun appel réseau, sauvegarde locale (`localStorage`).
- Tablette Android en paysage (référence 1280 × 800) et ordinateur (clavier/souris).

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
npm test         # tests : questions, physique, parcours du niveau, sauvegarde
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
src/cat.ts            modèle 3D du chat, pelages et accessoires
src/world/level.ts    zone 1 : Place de la Fontaine, Cour des Horlogers, Tour de l'Horloge
src/world/builder.ts  fusion du décor en un seul maillage (rapide sur tablette)
src/world/props.ts    lanternes, croquettes, brume, Lumo
src/edu/questions.ts  banque d'exercices CM2
src/edu/exercise.ts   fenêtre d'exercice
src/save.ts           sauvegarde locale, statistiques, temps de jeu
tests/                tests automatiques (dont la faisabilité de chaque saut du niveau)
```
