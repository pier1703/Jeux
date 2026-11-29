#!/bin/sh
# Télécharge les dépendances (Maven Central) puis construit android/build/UrbsNova.apk.
# Prérequis : JDK 17+ et Python 3.
set -e
cd "$(dirname "$0")"
DEPS=${DEPS:-deps}
MC=https://repo.maven.apache.org/maven2
mkdir -p "$DEPS"
get() { [ -f "$DEPS/$(basename "$1")" ] || curl -fL -o "$DEPS/$(basename "$1")" "$MC/$1"; }
get org/robolectric/android-all/14-robolectric-10818077/android-all-14-robolectric-10818077.jar
get com/jakewharton/android/repackaged/dalvik-dx/14.0.0_r21/dalvik-dx-14.0.0_r21.jar
get com/android/tools/build/apksig/2.3.0/apksig-2.3.0.jar
python3 build_apk.py "$DEPS"
