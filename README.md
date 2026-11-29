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
L'APK est construit automatiquement par GitHub Actions (`.github/workflows/android.yml`) à chaque
modification du jeu, avec le SDK Android des serveurs GitHub.

- **Télécharger** : release `apk-latest` du dépôt (fichier `UrbsNova.apk`), ou artefact `UrbsNova-apk`
  dans l'onglet Actions.
- **Installer** : ouvrir l'APK sur le téléphone et autoriser l'installation depuis cette source.
- **Clé de signature stable** (recommandé) : sans elle, chaque build est signé avec une clé différente
  et il faut désinstaller l'ancienne version avant d'installer la nouvelle. Créez une fois une clé :

  ```sh
  keytool -genkeypair -keystore urbsnova.p12 -storetype PKCS12 -alias urbsnova \
    -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Urbs Nova"
  base64 -w0 urbsnova.p12
  ```

  puis ajoutez deux secrets dans *Settings → Secrets and variables → Actions* :
  `ANDROID_KEYSTORE_B64` (le texte base64) et `ANDROID_KEYSTORE_PASS` (le mot de passe).
- **Construire en local** : `android/build.sh` avec `ANDROID_HOME` défini et un JDK 17+.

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
