#!/usr/bin/env bash
# Baut Tiefgang als Android-App (APK) – ohne Android Studio.
# Benötigt (Ubuntu 24.04): apt-get install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 default-jdk
# Server-Adresse einbauen:  SERVER_URL=https://mein-server.example ./build.sh   (in der App später änderbar)
set -euo pipefail
cd "$(dirname "$0")"
SDK=/usr/lib/android-sdk/platforms/android-23/android.jar
VER=${VER:-1}
B=build
rm -rf "$B" && mkdir -p "$B/gen" "$B/obj" "$B/gensrc/ch/tiefgang/app"
cat > "$B/gensrc/ch/tiefgang/app/Config.java" <<JAVA
package ch.tiefgang.app;
final class Config { static final String SERVER_URL = "${SERVER_URL:-}"; private Config() {} }
JAVA
aapt package -f -m -J "$B/gen" -M AndroidManifest.xml -S res -I "$SDK" \
  --min-sdk-version 24 --target-sdk-version 29 --version-code "$VER" --version-name "1.$VER" \
  -F "$B/app.unsigned.apk"
javac --release 8 -nowarn -classpath "$SDK" -d "$B/obj" $(find src "$B/gen" "$B/gensrc" -name '*.java') 2>&1 | grep -v 'warning' || true
dalvik-exchange --dex --output="$B/classes.dex" "$B/obj"
(cd "$B" && aapt add app.unsigned.apk classes.dex >/dev/null)
zipalign -f 4 "$B/app.unsigned.apk" "$B/app.aligned.apk"
# Debug-Signatur reicht zum Installieren per Sideload; fuer den Play Store einen eigenen Schluessel verwenden.
[ -f tiefgang.keystore ] || keytool -genkeypair -keystore tiefgang.keystore -alias tiefgang -keyalg RSA -keysize 2048 \
  -validity 10000 -storepass tiefgang -keypass tiefgang -dname "CN=Tiefgang, O=Game, C=CH" >/dev/null 2>&1
apksigner sign --ks tiefgang.keystore --ks-key-alias tiefgang --ks-pass pass:tiefgang --key-pass pass:tiefgang \
  --out "Tiefgang.apk" "$B/app.aligned.apk"
apksigner verify "Tiefgang.apk"
rm -rf "$B"
ls -la Tiefgang.apk
