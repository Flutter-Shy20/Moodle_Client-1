#!/usr/bin/env bash
# Lance Moodle Client (backend Express + frontend Vite) en arrière-plan
# puis ouvre l'application dans le navigateur par défaut.
# Relancer ce script quand tout tourne déjà ouvre simplement le navigateur.
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
nvm use default

ROOT="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.." && pwd)"
BACK="$ROOT/backend"
FRONT="$ROOT/frontend"
RUN="$ROOT/launcher/.run"
LOGS="$ROOT/launcher/logs"
ICON="$ROOT/launcher/icon.png"

BACK_PORT=5000
FRONT_PORT=5173
URL="http://localhost:$FRONT_PORT"

mkdir -p "$RUN" "$LOGS"

# ── Utilitaires ─────────────────────────────────────────────
notify() {
  echo "[Moodle Client] $1"
  if command -v notify-send >/dev/null 2>&1; then
    if [ -f "$ICON" ]; then notify-send -i "$ICON" "Moodle Client" "$1"
    else notify-send "Moodle Client" "$1"; fi
  fi
}

port_open() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

wait_port() { # $1 port, $2 timeout (s)
  local i=0
  while ! port_open "$1"; do
    sleep 1; i=$((i+1))
    [ "$i" -ge "$2" ] && return 1
  done
  return 0
}

open_browser() {
  local log="$LOGS/browser.log" cmd pid i
  echo "[$(date '+%F %T')] ouverture de $URL (DISPLAY=${DISPLAY:-} WAYLAND=${WAYLAND_DISPLAY:-})" >>"$log"
  for cmd in "xdg-open" "gio open" "sensible-browser" "x-www-browser" "firefox" "google-chrome" "chromium-browser" "chromium"; do
    # shellcheck disable=SC2086
    set -- $cmd
    command -v "$1" >/dev/null 2>&1 || continue
    echo "  essai : $cmd" >>"$log"
    setsid nohup "$@" "$URL" >>"$log" 2>&1 </dev/null &
    pid=$!
    # Une commande qui reste active après 3 s a lancé le navigateur (elle attend sa fermeture)
    for i in 1 2 3; do
      sleep 1
      kill -0 "$pid" 2>/dev/null || break
    done
    if kill -0 "$pid" 2>/dev/null; then echo "  ok (actif)" >>"$log"; return 0; fi
    if wait "$pid" 2>/dev/null; then echo "  ok" >>"$log"; return 0; fi
    echo "  échec, méthode suivante" >>"$log"
  done
  notify "Impossible d'ouvrir le navigateur. Ouvre $URL à la main."
  return 1
}

# ── Node / npm (le lanceur graphique ne charge pas ~/.bashrc) ─
if ! command -v npm >/dev/null 2>&1; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  # shellcheck disable=SC1091
  [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" >/dev/null 2>&1
fi
if ! command -v npm >/dev/null 2>&1; then
  notify "Node.js / npm introuvable. Installe Node.js puis relance."
  exit 1
fi

# ── Déjà lancé ? On ouvre juste le navigateur ───────────────
if port_open "$BACK_PORT" && port_open "$FRONT_PORT"; then
  notify "Déjà en cours d'exécution — ouverture du navigateur."
  open_browser
  exit 0
fi

# ── Première exécution : préparation ────────────────────────
notify "Démarrage de Moodle Client…"

# Fichiers .env : à la création, on génère les secrets obligatoires (le backend refuse
# de démarrer s'ils sont vides). ENCRYPTION_KEYS chiffre les mots de passe et tokens :
# ne jamais la changer ni la perdre ensuite.
if [ ! -f "$BACK/.env" ]; then
  cp "$BACK/.env.example" "$BACK/.env"
  JWT=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")
  KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('base64'))")
  sed -i -e "s|^JWT_SECRET=.*|JWT_SECRET=$JWT|" \
         -e "s|^ENCRYPTION_KEYS=.*|ENCRYPTION_KEYS=v1:$KEY|" \
         -e "s|^ACTIVE_KEY_ID=.*|ACTIVE_KEY_ID=v1|" "$BACK/.env"
fi
[ ! -f "$FRONT/.env" ] && [ -f "$FRONT/.env.example" ] && cp "$FRONT/.env.example" "$FRONT/.env"

SETUP_LOG="$LOGS/setup.log"
: > "$SETUP_LOG"

setup_fail() {
  notify "Échec de la préparation ($1). Voir launcher/logs/setup.log"
  exit 1
}

if [ ! -d "$BACK/node_modules" ]; then
  notify "Installation des dépendances du backend (première fois)…"
  (cd "$BACK" && npm install) >>"$SETUP_LOG" 2>&1 || setup_fail "npm install backend"
fi
if [ ! -d "$FRONT/node_modules" ]; then
  notify "Installation des dépendances du frontend (première fois)…"
  (cd "$FRONT" && npm install) >>"$SETUP_LOG" 2>&1 || setup_fail "npm install frontend"
fi
if [ ! -d "$BACK/prisma/master/generated" ] || [ ! -d "$BACK/prisma/user/generated" ]; then
  (cd "$BACK" && npm run db:generate) >>"$SETUP_LOG" 2>&1 || setup_fail "prisma generate"
fi
# master.db n'est PAS créée ici : le backend applique lui-même les migrations au démarrage
# ("prisma db push" créerait une base sans historique de migrations, que "migrate deploy" refuse : P3005)
mkdir -p "$BACK/data"

# ── Lancement en arrière-plan (sessions détachées) ──────────
if ! port_open "$BACK_PORT"; then
  cd "$BACK" || exit 1
  setsid nohup npm run dev >"$LOGS/backend.log" 2>&1 </dev/null &
  echo $! >"$RUN/backend.pid"
fi
if ! port_open "$FRONT_PORT"; then
  cd "$FRONT" || exit 1
  setsid nohup npm run dev -- --port "$FRONT_PORT" --strictPort >"$LOGS/frontend.log" 2>&1 </dev/null &
  echo $! >"$RUN/frontend.pid"
fi

wait_port "$BACK_PORT" 60 || { notify "Le backend ne démarre pas. Voir launcher/logs/backend.log"; exit 1; }
wait_port "$FRONT_PORT" 60 || { notify "Le frontend ne démarre pas. Voir launcher/logs/frontend.log"; exit 1; }

notify "Prêt — ouverture de $URL"
open_browser
