#!/usr/bin/env bash
set -eu
SRC="public/pwa-512x512.png"
[ -f "$SRC" ] || SRC="public/assets/images/logo.png"
FG_SRC="public/pwa-maskable-512x512.png"
[ -f "$FG_SRC" ] || FG_SRC="$SRC"

if [ ! -f "$SRC" ]; then
  echo "::error::Academic X icon source not found ($SRC)"
  exit 1
fi

if ! command -v magick >/dev/null 2>&1 && ! command -v convert >/dev/null 2>&1; then
  echo "Install ImageMagick to generate Android icons." >&2
  exit 1
fi

TOOL=""
IDENTIFY_TOOL=""
if command -v magick >/dev/null 2>&1; then
  TOOL="magick"
  IDENTIFY_TOOL="magick identify"
elif command -v convert >/dev/null 2>&1; then
  TOOL="convert"
  IDENTIFY_TOOL="identify"
else
  echo "::error::ImageMagick (magick/convert) failed to install."
  exit 1
fi

BG_XML="android/app/src/main/res/values/ic_launcher_background.xml"
mkdir -p "$(dirname "$BG_XML")"
printf '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#060029</color>\n</resources>\n' > "$BG_XML"

declare -A SIZES=( ["mdpi"]=48 ["hdpi"]=72 ["xhdpi"]=96 ["xxhdpi"]=144 ["xxxhdpi"]=192 )
declare -A FG_SIZES=( ["mdpi"]=108 ["hdpi"]=162 ["xhdpi"]=216 ["xxhdpi"]=324 ["xxxhdpi"]=432 )
for D in "${!SIZES[@]}"; do
  SZ="${SIZES[$D]}"
  FG_SZ="${FG_SIZES[$D]}"
  INNER_SZ=$((FG_SZ * 82 / 100))
  DIR="android/app/src/main/res/mipmap-$D"
  mkdir -p "$DIR"
  $TOOL "$SRC" -resize "${SZ}x${SZ}" "$DIR/ic_launcher.png"
  $TOOL "$SRC" -resize "${SZ}x${SZ}" "$DIR/ic_launcher_round.png"
  $TOOL "$FG_SRC" -resize "${INNER_SZ}x${INNER_SZ}" -gravity center -background "#060029" -extent "${FG_SZ}x${FG_SZ}" "$DIR/ic_launcher_foreground.png"
done

# Replace default Capacitor splash screens with Academic X branded splash
SPLASH_COUNT=0
while IFS= read -r SPLASH_FILE; do
  DIM="$($IDENTIFY_TOOL -format '%wx%h' "$SPLASH_FILE" 2>/dev/null || echo '1280x1280')"
  W="${DIM%x*}"
  H="${DIM#*x}"
  MIN_DIM=$((W < H ? W : H))
  LOGO_DIM=$((MIN_DIM * 42 / 100))
  [ "$LOGO_DIM" -lt 128 ] && LOGO_DIM=128
  $TOOL "$FG_SRC" -resize "${LOGO_DIM}x${LOGO_DIM}" -gravity center -background "#060029" -extent "${W}x${H}" "$SPLASH_FILE"
  SPLASH_COUNT=$((SPLASH_COUNT + 1))
done < <(find android/app/src/main/res -name "splash.png" -type f)

echo "Applied Academic X icon across 5 mipmap densities and $SPLASH_COUNT splash screens using $TOOL."
