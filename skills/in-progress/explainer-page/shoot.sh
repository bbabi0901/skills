#!/bin/sh
# Screenshots of a flow page: the whole picture, every step at both sizes, and the picture with dimming off,
# at the two sizes the page must fit (1440x860, 1200x760) plus a narrow one (760).
# Usage: sh shoot.sh page.html 9 shots [book]   (book: 2 for the second bookmark; shoot each bookmark into its own folder)
set -e
PAGE=$1; STEPS=$2; OUT=$3; BOOK=${4:-}
Q=?; [ -n "$BOOK" ] && Q="?book=$BOOK&"
[ -n "$OUT" ] || { echo "usage: sh shoot.sh page.html steps outdir" >&2; exit 2; }
node "$(dirname "$0")/check.mjs" "$PAGE"  # rule check first; a failure stops here (set -e)
B=
for c in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
         "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" \
         "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
         "$(command -v google-chrome 2>/dev/null || true)" "$(command -v chromium 2>/dev/null || true)"; do
  if [ -n "$c" ] && [ -x "$c" ]; then B=$c; break; fi
done
[ -n "$B" ] || { echo "Chrome or Edge not found" >&2; exit 1; }
mkdir -p "$OUT"
ABS="$(cd "$(dirname "$PAGE")" && pwd)/$(basename "$PAGE")"
DIR="$(cd "$OUT" && pwd)"  # the browser needs absolute paths
case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*) URL="file:///$(cygpath -m "$ABS")"; DIR="$(cygpath -m "$DIR")";;
  *) URL="file://$ABS";;
esac
shot() {
  "$B" --headless=new --disable-gpu --hide-scrollbars --window-size="$2" --virtual-time-budget=3000 \
    --screenshot="$DIR/$1.png" "$URL$3" >/dev/null 2>&1 || true
  echo "$OUT/$1.png"
}
shot all-1440 1440,860 "$Q"
shot all-1200 1200,760 "$Q"
shot all-760 760,1400 "$Q"
shot nodim 1440,860 "${Q}nodim#1"
i=1
while [ "$i" -le "$STEPS" ]; do
  shot "$(printf 'step%02d' "$i")" 1440,860 "$Q#$i"
  shot "$(printf 'step%02d-1200' "$i")" 1200,760 "$Q#$i"
  shot "$(printf 'more%02d' "$i")" 1440,860 "${Q}more#$i"
  i=$((i + 1))
done
