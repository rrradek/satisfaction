#!/usr/bin/env bash
# Exports every app icon size from the one master SVG, docs/design/icon.svg (issue #27).
#
#   icon-512-maskable.png   full bleed, 512   (manifest purpose "maskable")
#   apple-touch-icon.png    full bleed, 180   (iOS masks it itself)
#   icon-192.png, icon-512.png  rounded square with a transparent margin (purpose "any",
#                           macOS Dock grid: body 80.5% of the canvas, corner 22.5% of the body)
#   favicon.svg             rounded mask, no margin, cropped to the S and without the dial ticks:
#                           at 16-32 px the ticks merge with the S and it reads as a dollar sign
#   favicon-32.png          the same, 32 px fallback for browsers without SVG favicons
#
# Rendering uses headless Chromium. Set CHROME to its binary if the default is missing.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
src="$here/icon.svg"
out="$root/public/icons"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$out"

# favicon.svg: the master's content minus the ticks group (the only <g>), cropped and masked.
inner="$(sed -e '1d' -e '$d' -e '/<!--/,/-->/d' -e '/<g /,/<\/g>/d' "$src")"
cat > "$out/favicon.svg" <<EOF
<svg xmlns="http://www.w3.org/2000/svg" viewBox="76 76 360 360">
  <clipPath id="r"><rect x="76" y="76" width="360" height="360" rx="81"/></clipPath>
  <g clip-path="url(#r)">
$inner
  </g>
</svg>
EOF

# render <name> <size> <css for the <img>> [source svg]
render() {
  local name="$1" size="$2" style="$3" from="${4:-$src}"
  cat > "$tmp/$name.html" <<EOF
<!DOCTYPE html><html><body style="margin:0;background:transparent">
<img src="file://$from" style="display:block;$style">
</body></html>
EOF
  "$CHROME" --headless --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --default-background-color=00000000 --window-size="$size,$size" \
    --screenshot="$out/$name" "file://$tmp/$name.html" >/dev/null 2>&1
  echo "  $name ($size px)"
}

echo "Exporting to public/icons:"
render icon-512-maskable.png 512 "width:512px;height:512px"
render apple-touch-icon.png 180 "width:180px;height:180px"
for s in 192 512; do
  body=$(awk "BEGIN{printf \"%.2f\", $s*0.805}")
  pad=$(awk "BEGIN{printf \"%.2f\", ($s-$body)/2}")
  render "icon-$s.png" "$s" "width:${body}px;height:${body}px;margin:${pad}px;border-radius:22.5%"
done
render favicon-32.png 32 "width:32px;height:32px" "$out/favicon.svg"
echo "  favicon.svg"
