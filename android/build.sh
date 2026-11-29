#!/usr/bin/env bash
# Construit android/build/RomaCityWar.apk avec le SDK Android (aapt2, d8, zipalign, apksigner).
# Utilisé par la GitHub Action ; fonctionne aussi en local si ANDROID_HOME est défini (JDK 17+).
# Signature : variables KEYSTORE_B64 (keystore PKCS12 en base64) et KEYSTORE_PASS si présentes,
# sinon une clé temporaire est générée (il faudra alors désinstaller avant chaque mise à jour).
set -euo pipefail
cd "$(dirname "$0")"
ROOT=..
SDK=${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Définissez ANDROID_HOME}}
BT=$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)
PLATFORM=$(ls -d "$SDK"/platforms/android-* | sort -V | tail -1)/android.jar
VERSION_CODE=${VERSION_CODE:-1}
VERSION_NAME=${VERSION_NAME:-0.2}
echo "build-tools : $BT"; echo "plateforme : $PLATFORM"; echo "version : $VERSION_NAME ($VERSION_CODE)"

rm -rf build && mkdir -p build/assets build/classes

# 1. Le jeu web devient les assets de l'application
cp "$ROOT/index.html" build/assets/
cp -r "$ROOT/css" "$ROOT/js" "$ROOT/fonts" build/assets/
find build/assets -name '*.txt' -o -name '*LICENSE*' | xargs rm -f

# 2. Ressources et manifeste
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -o build/base.apk -I "$PLATFORM" --manifest AndroidManifest.xml -A build/assets \
  --min-sdk-version 24 --target-sdk-version 34 --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  build/res.zip

# 3. Code Java -> DEX
javac -source 8 -target 8 -nowarn -Xlint:-options -cp "$PLATFORM" -d build/classes src/fr/romacitywar/jeu/MainActivity.java
"$BT/d8" --min-api 24 --lib "$PLATFORM" --output build build/classes/fr/romacitywar/jeu/*.class
(cd build && zip -q base.apk classes.dex)

# 4. Alignement et signature
"$BT/zipalign" -f -p 4 build/base.apk build/aligned.apk
KS=build/romacitywar.p12
if [ -n "${KEYSTORE_B64:-}" ]; then
  echo "$KEYSTORE_B64" | base64 -d > "$KS"; PASS=${KEYSTORE_PASS:?KEYSTORE_PASS manquant}
else
  echo "Aucune clé fournie : génération d'une clé temporaire."
  PASS=urbsnova
  keytool -genkeypair -keystore "$KS" -storetype PKCS12 -storepass "$PASS" -alias romacitywar \
    -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Roma City and War" >/dev/null
fi
"$BT/apksigner" sign --ks "$KS" --ks-pass "pass:$PASS" --out build/RomaCityWar.apk build/aligned.apk
"$BT/apksigner" verify --print-certs build/RomaCityWar.apk
rm -f "$KS"
ls -la build/RomaCityWar.apk
