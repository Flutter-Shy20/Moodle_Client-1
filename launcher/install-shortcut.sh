#!/usr/bin/env bash
# Crée le raccourci « Moodle Client » (menu des applications + Bureau).
# Usage : bash launcher/install-shortcut.sh [chemin/vers/image.png]
#   Sans argument, utilise moodle.png (racine du projet ou launcher/).

set -e
LAUNCHER="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
START="$LAUNCHER/start-moodle-client.sh"
STOP="$LAUNCHER/stop-moodle-client.sh"
ICON="$LAUNCHER/icon.png"

chmod +x "$START" "$STOP" "$LAUNCHER/install-shortcut.sh"

# ── Icône ───────────────────────────────────────────────────
# Image source : argument, sinon moodle.png à la racine du projet ou dans launcher/
SRC="${1:-}"
if [ -z "$SRC" ]; then
  for f in "$LAUNCHER/../moodle.png" "$LAUNCHER/moodle.png"; do
    [ -f "$f" ] && { SRC="$f"; break; }
  done
fi
if [ -n "$SRC" ]; then
  [ -f "$SRC" ] || { echo "Image introuvable : $SRC"; exit 1; }
  if command -v convert >/dev/null 2>&1; then
    convert "$SRC" -background none -resize 256x256 -gravity center -extent 256x256 "PNG32:$ICON"
  else
    cp "$SRC" "$ICON"
  fi
  echo "Icône : $SRC"
fi
if [ -f "$ICON" ]; then ICON_FIELD="$ICON"; else
  ICON_FIELD="applications-education"
  echo "Pas d'image moodle.png trouvée : icône système par défaut."
fi

# ── Fichier .desktop ────────────────────────────────────────
DESKTOP_CONTENT="[Desktop Entry]
Type=Application
Version=1.0
Name=Moodle Client
Comment=Lance Moodle Client (backend + frontend) dans le navigateur
Exec=bash \"$START\"
Icon=$ICON_FIELD
Terminal=false
Categories=Education;Network;
StartupNotify=false
Actions=stop;

[Desktop Action stop]
Name=Arrêter Moodle Client
Exec=bash \"$STOP\"
"

APPS="$HOME/.local/share/applications"
mkdir -p "$APPS"
printf '%s' "$DESKTOP_CONTENT" > "$APPS/moodle-client.desktop"
chmod +x "$APPS/moodle-client.desktop"
echo "Ajouté au menu des applications : $APPS/moodle-client.desktop"

DESK=""
for d in "$(xdg-user-dir DESKTOP 2>/dev/null || true)" "$HOME/Bureau" "$HOME/Desktop"; do
  if [ -n "$d" ] && [ "$d" != "$HOME" ] && [ -d "$d" ]; then DESK="$d"; break; fi
done
if [ -n "$DESK" ]; then
  printf '%s' "$DESKTOP_CONTENT" > "$DESK/moodle-client.desktop"
  chmod +x "$DESK/moodle-client.desktop"
  # GNOME / Ubuntu : marquer le lanceur comme fiable
  command -v gio >/dev/null 2>&1 && gio set "$DESK/moodle-client.desktop" metadata::trusted true 2>/dev/null || true
  echo "Raccourci créé sur le Bureau : $DESK/moodle-client.desktop"
  echo "Si l'icône est grisée : clic droit > « Autoriser le lancement »."
else
  echo "Dossier Bureau introuvable : lance le raccourci depuis le menu des applications."
fi
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$APPS" 2>/dev/null || true
