#!/usr/bin/env bash
# उपयोग: prepare.sh girvi|developer android|windows
set -euo pipefail
APP=$1; OS=$2; VERSION=${APP_VERSION:-1.0.0}; ROOT=$(cd "$(dirname "$0")/.." && pwd); OUT="$ROOT/build/$APP-$OS"
if [ "$APP" = developer ]; then NAME="Girvi Developer"; ID=com.girvi.developer; else NAME="Girvi Khata"; ID=com.girvi.shop; fi
rm -rf "$OUT"; mkdir -p "$OUT/www"
cp -r "$ROOT/app/." "$OUT/www/"
echo "<!doctype html><script>location.replace('$APP/index.html')</script>" > "$OUT/www/index.html"
if [ "$OS" = android ]; then
  cat > "$OUT/package.json" <<J
{ "name": "$APP", "version": "1.0.0", "private": true }
J
  cat > "$OUT/capacitor.config.json" <<J
{ "appId": "$ID", "appName": "$NAME", "webDir": "www" }
J
else
  cp "$ROOT/native/electron/main.js" "$OUT/"
  cp "$ROOT/native/electron/preload.js" "$OUT/"
  echo "{\"start\":\"$APP\"}" > "$OUT/start.json"
  cat > "$OUT/package.json" <<J
{
  "name": "girvi-$APP", "version": "$VERSION", "private": true, "main": "main.js",
  "description": "$NAME", "author": "girvi",
  "build": { "appId": "$ID", "productName": "$NAME", "files": ["main.js", "preload.js", "start.json", "www/**"],
             "publish": [{ "provider": "github", "owner": "atulbuildapp", "repo": "girvi-khata", "channel": "$APP" }],
             "win": { "target": "nsis" },
             "nsis": { "oneClick": false, "allowToChangeInstallationDirectory": true,
                      "artifactName": "$APP-Setup-\${version}.\${ext}" } }
}
J
fi
