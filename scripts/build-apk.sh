#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_VERSION="${APP_VERSION:-1.1.0}"
VERSION_CODE="${VERSION_CODE:-10100}"
MIN_SDK="${MIN_SDK:-24}"
TARGET_SDK="${TARGET_SDK:-35}"

ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
BUILD_TOOLS="${ANDROID_BUILD_TOOLS:-$(ls -d "$ANDROID_HOME"/build-tools/* 2>/dev/null | sort -V | tail -n 1)}"
PLATFORM_JAR="${ANDROID_PLATFORM_JAR:-$ANDROID_HOME/platforms/android-${TARGET_SDK}/android.jar}"

if [[ ! -f "$PLATFORM_JAR" ]]; then
  PLATFORM_JAR="$(ls "$ANDROID_HOME"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -n 1)"
fi

for tool in "$BUILD_TOOLS/aapt2" "$BUILD_TOOLS/d8" "$BUILD_TOOLS/zipalign" "$BUILD_TOOLS/apksigner"; do
  if [[ ! -x "$tool" ]]; then
    echo "ERROR: Required Android SDK tool not found: $tool" >&2
    exit 1
  fi
done

if [[ ! -f "$PLATFORM_JAR" ]]; then
  echo "ERROR: Android platform android.jar not found under $ANDROID_HOME/platforms" >&2
  exit 1
fi

BUILD_DIR="$ROOT_DIR/build/android"
DIST_DIR="$ROOT_DIR/dist"
RES_DIR="$ROOT_DIR/android/app/src/main/res"
MANIFEST="$ROOT_DIR/android/app/src/main/AndroidManifest.xml"
JAVA_SRC="$ROOT_DIR/android/app/src/main/java/io/github/nnick5/lotussanctuary/MainActivity.java"

rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/res_flat" "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$BUILD_DIR/assets/www" "$DIST_DIR"

echo "==> Staging offline web sanctuary bundle..."
cp "$ROOT_DIR/index.html" "$ROOT_DIR/manifest.webmanifest" "$BUILD_DIR/assets/www/"
cp -R "$ROOT_DIR/assets" "$ROOT_DIR/data" "$ROOT_DIR/design-system" "$ROOT_DIR/src" "$BUILD_DIR/assets/www/"

echo "==> Compiling Android resources with aapt2..."
"$BUILD_TOOLS/aapt2" compile --dir "$RES_DIR" -o "$BUILD_DIR/res_compiled.zip"

echo "==> Linking base APK and generating R.java..."
"$BUILD_TOOLS/aapt2" link \
  -o "$BUILD_DIR/base-unsigned.apk" \
  -I "$PLATFORM_JAR" \
  --manifest "$MANIFEST" \
  --java "$BUILD_DIR/gen" \
  --min-sdk-version "$MIN_SDK" \
  --target-sdk-version "$TARGET_SDK" \
  --version-code "$VERSION_CODE" \
  --version-name "$APP_VERSION" \
  -A "$BUILD_DIR/assets" \
  -R "$BUILD_DIR/res_compiled.zip" \
  --auto-add-overlay

echo "==> Compiling Java sources..."
javac --release 11 \
  -classpath "$PLATFORM_JAR" \
  -d "$BUILD_DIR/classes" \
  "$JAVA_SRC" \
  $(find "$BUILD_DIR/gen" -name '*.java')

echo "==> Converting bytecode to classes.dex with d8..."
"$BUILD_TOOLS/d8" \
  --release \
  --min-api "$MIN_SDK" \
  --lib "$PLATFORM_JAR" \
  --output "$BUILD_DIR/dex" \
  $(find "$BUILD_DIR/classes" -name '*.class')

echo "==> Packaging classes.dex into APK..."
python3 - "$BUILD_DIR/base-unsigned.apk" "$BUILD_DIR/dex/classes.dex" <<'PY'
import sys, zipfile
apk_path, dex_path = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(apk_path, 'a', compression=zipfile.ZIP_DEFLATED) as zf:
    zf.write(dex_path, arcname='classes.dex')
PY

echo "==> Zipaligning APK (4-byte alignment)..."
"$BUILD_TOOLS/zipalign" -f -p 4 "$BUILD_DIR/base-unsigned.apk" "$BUILD_DIR/aligned-unsigned.apk"

KEYSTORE_PATH="${KEYSTORE_PATH:-$ROOT_DIR/android/.keystore/lotus-release.jks}"
KEY_ALIAS="${KEY_ALIAS:-lotus-sanctuary}"
KEYSTORE_PASS="${KEYSTORE_PASS:-lotus-sanctuary-release-key}"
KEY_PASS="${KEY_PASS:-$KEYSTORE_PASS}"

if [[ ! -f "$KEYSTORE_PATH" ]]; then
  echo "==> Generating local release signing keystore (gitignored)..."
  mkdir -p "$(dirname "$KEYSTORE_PATH")"
  keytool -genkeypair \
    -v \
    -keystore "$KEYSTORE_PATH" \
    -storetype PKCS12 \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass "$KEYSTORE_PASS" \
    -keypass "$KEY_PASS" \
    -dname "CN=Lotus Sanctuary, OU=Sanctuary, O=Nnick5, L=Kuala Lumpur, S=KL, C=MY" >/dev/null 2>&1
fi

OUT_APK="$DIST_DIR/LotusSanctuary-v${APP_VERSION}.apk"
echo "==> Signing APK (v1 + v2 + v3) -> $OUT_APK"
"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE_PATH" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEYSTORE_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "$OUT_APK" \
  "$BUILD_DIR/aligned-unsigned.apk"

echo "==> Verifying APK signature & badging..."
"$BUILD_TOOLS/apksigner" verify --verbose "$OUT_APK"
"$BUILD_TOOLS/aapt2" dump badging "$OUT_APK" | head -n 12
ls -lh "$OUT_APK"
echo "APK_BUILD_OK: $OUT_APK"
