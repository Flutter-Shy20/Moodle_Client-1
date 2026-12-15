#!/usr/bin/env bash
# Arrête le backend et le frontend lancés par start-moodle-client.sh

ROOT="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.." && pwd)"
RUN="$ROOT/launcher/.run"
ICON="$ROOT/launcher/icon.png"

kill_group() { # $1 = fichier pid
  [ -f "$1" ] || return 0
  local pid; pid="$(cat "$1")"
  if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
    kill -- "-$pid" 2>/dev/null || kill "$pid" 2>/dev/null
  fi
  rm -f "$1"
}

kill_group "$RUN/backend.pid"
kill_group "$RUN/frontend.pid"

# Filet de sécurité : libère les ports si des processus orphelins subsistent
if command -v fuser >/dev/null 2>&1; then
  fuser -k 5000/tcp 5173/tcp >/dev/null 2>&1
fi

msg="Moodle Client arrêté."
echo "[Moodle Client] $msg"
if command -v notify-send >/dev/null 2>&1; then
  if [ -f "$ICON" ]; then notify-send -i "$ICON" "Moodle Client" "$msg"
  else notify-send "Moodle Client" "$msg"; fi
fi
