#!/usr/bin/env bash
set -euo pipefail
kind="${BUILD_TYPE:-debug}"
apk="${1:-android/app/build/outputs/apk/$kind/app-$kind.apk}"
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK}}"
tools="$(find "$sdk/build-tools" -name aapt2 -type f | sort -V | tail -n 1)"
test -x "$tools" && test -s "$apk" || { echo "Missing APK or aapt2"; exit 1; }
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
"$tools" dump resources "$apk" > "$temp/values"
for key in google_app_id google_api_key project_id default_web_client_id; do
  grep -Eq "string/${key}([[:space:]]|$)" "$temp/values" || { echo "Missing Android resource $key"; exit 1; }
done
unzip -p "$apk" assets/capacitor.plugins.json > "$temp/plugins.json"
unzip -p "$apk" assets/capacitor.config.json > "$temp/config.json"
unzip -p "$apk" 'assets/public/assets/index-*.js' > "$temp/bundle.js"
AX_TEMP="$temp" node --input-type=module <<'NODE'
import {readFileSync} from 'node:fs';
import {appId,requireOrigin} from './scripts/config.mjs';
const read = file=>readFileSync(process.env.AX_TEMP + '/' + file,'utf8');
const plugins=JSON.parse(read('plugins.json')), config=JSON.parse(read('config.json'));
if (config.appId !== appId || !plugins.some(p=>p.pkg==='@capacitor-firebase/authentication' && p.classpath.endsWith('.FirebaseAuthenticationPlugin')) ||
  !config.plugins?.FirebaseAuthentication?.providers?.includes('google.com')) throw Error('Google sign-in registration missing.');
if (process.env.BUILD_TYPE==='release' && config.android?.webContentsDebuggingEnabled) throw Error('Unexpected WebView debugging.');
const bundle=read('bundle.js');
if (!bundle.includes(requireOrigin(process.env.VITE_API_BASE_URL)) || /https:\/\/ais-(pre|dev)-[\w.-]+\.run\.app/i.test(bundle))
  throw Error('Incorrect API base inside the Android web bundle.');
NODE
cert="$("${tools%/*}/apksigner" verify --print-certs "$apk")"
sha1="$(awk '/certificate SHA-1 digest:/{print $NF;exit}' <<<"$cert")"
sha256="$(awk '/certificate SHA-256 digest:/{print $NF;exit}' <<<"$cert")"
[[ "${#sha1}" == 40 && "${#sha256}" == 64 ]] || { echo 'Could not read Android certificate.'; exit 1; }
node scripts/android.mjs cert "$sha1"
echo 'APK signature, Android resources, Google OAuth client, Capacitor and API origin verified.'
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  printf '### Academic X %s\n\n- Package `com.academicx.vucse`\n- SHA-1 `%s`\n- SHA-256 `%s`\n' "$kind" "$sha1" "$sha256" >> "$GITHUB_STEP_SUMMARY"
fi
