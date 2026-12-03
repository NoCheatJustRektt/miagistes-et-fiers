#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
BLENDER="${BLENDER:-$(command -v blender || echo /opt/homebrew/bin/blender)}"
mkdir -p public/models
for nom in vaisseau planete anneau sol mur pilier socle cadre porte banc; do
  echo "→ $nom"
  "$BLENDER" -b --factory-startup --python-exit-code 1 -P "scripts/blender/$nom.py" -- "public/models/$nom.glb" >/dev/null
done
echo "Modèles générés dans public/models/"
