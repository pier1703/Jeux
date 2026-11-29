# Urbs Nova

City-builder romain en 3D isométrique, inspiré des classiques du genre de la fin des années 90.
Jeu original en HTML/JavaScript ([Three.js](https://threejs.org/)), jouable à la souris ou au doigt.

## Lancer le jeu

- **PC** : ouvrez `index.html` dans Chrome, Edge ou Firefox. Three.js et les polices sont inclus :
  le jeu fonctionne hors ligne.
- **Android** : voir plus bas.

## Principe

Les immigrants arrivent par l'arche à l'ouest de la carte et ne circulent que sur les routes.
Les maisons évoluent de la petite tente à la Domus selon les services reçus :

| Niveau | Habitation | Besoin pour atteindre ce niveau |
|---|---|---|
| 1 | Petite tente | des habitants |
| 2 | Grande tente | eau (puits ou fontaine) |
| 3 | Cabane | nourriture (ferme → grenier → marché) |
| 4 | Casa | religion (temple) |
| 5 | Insula | fontaine (avec réservoir) et théâtre |
| 6 | Domus | jardin ou temple à proximité |

Les services passent par des marcheurs : préfet (incendies), ingénieur (usure), prêtre,
marchande, acteur, percepteur (impôts, via le forum). Chaque mois : impôts encaissés,
salaires versés, nourriture consommée. La partie est sauvegardée automatiquement.

## Commandes

| Action | Souris / clavier | Tactile |
|---|---|---|
| Construire | clic gauche (glisser pour routes, logements, dégagement) | outil choisi : glisser puis relâcher |
| Inspecter | clic sur un bâtiment | toucher un bâtiment |
| Déplacer la vue | clic droit glissé, Z Q S D ou flèches | 1 doigt (sans outil), 2 doigts |
| Zoom | molette | pincer |
| Pivoter | A / E | boutons ⟲ ⟳ |
| Annuler l'outil | clic droit ou Échap | bouton ✕ ou retour Android |
| Pause | Espace | bouton ❚❚ |

## Application Android

Le dossier `android/` contient une coquille Android (WebView plein écran, paysage) qui embarque le jeu.
Elle se construit sans le SDK Android : `build_apk.py` encode lui-même le manifeste binaire et la
table de ressources, et utilise trois outils Java de Maven Central (classpath Android de Robolectric,
`dx`, `apksig`).

```sh
# Prérequis : JDK 17+, Python 3, curl
android/build.sh          # produit android/build/UrbsNova.apk
```

Installation sur le téléphone : copier l'APK, l'ouvrir et autoriser l'installation depuis cette source.
Pour une signature stable entre versions, conservez `android/deps/urbsnova.p12` (créé au premier build).

## Structure

```
index.html            page et interface
css/                  style, polices embarquées
fonts/                Cinzel et Source Sans 3 (SIL OFL)
js/config.js          paramètres et définitions des bâtiments
js/world.js           génération de la carte
js/models.js          modèles 3D procéduraux
js/sim.js             simulation (économie, maisons, marcheurs, incendies)
js/render.js          rendu Three.js (caméra, terrain, effets)
js/ui.js              interface, souris, tactile, clavier
js/main.js            démarrage, boucle, sauvegarde automatique
android/              coquille Android et script de construction de l'APK
```
