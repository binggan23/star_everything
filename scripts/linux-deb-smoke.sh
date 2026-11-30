#!/usr/bin/env bash
# Smoke-checks the packaged Linux desktop build: install the .deb, launch the installed
# binary on a private virtual display, and prove it starts, maps a window, and initializes
# its database — then launch it again on the same data directory to show it reads back.
#
# This complements, and does not replace, `npm run test:visual`: the browser comparison
# proves the UI matches the prototype; this proves the packaged binary runs. It does not
# drive the UI, so the WebGL glow and keyboard behaviour stay covered by the visual suite
# and the component tests.
#
# Usage: scripts/linux-deb-smoke.sh <path-to.deb> [--no-install]
#   --no-install  extract the package under a temp dir instead of installing it (no sudo).
#
# Environment:
#   SMOKE_DISPLAY  drive an existing X display (e.g. `:0`) instead of starting Xvfb.
#   SMOKE_DISPLAY_NUM  Xvfb display number to start, default 99.
#
# Requires: xdotool, and Xvfb unless SMOKE_DISPLAY is set.
# `sudo apt-get install -y xvfb xdotool` installs both.
set -euo pipefail

deb=${1:?usage: $0 <path-to.deb> [--no-install]}
mode=${2:-}

command -v xdotool >/dev/null 2>&1 || {
  echo "xdotool is required: sudo apt-get install -y xvfb xdotool" >&2
  exit 1
}
# A GPU-less Xvfb has no usable compositor, so WebKit's compositing path can hang or
# crash there; the smoke disables it only in that case. On a real display it is left
# alone — forcing it makes the app crawl and would misreport how the package behaves.
render_env=
if [ -z "${SMOKE_DISPLAY:-}" ]; then
  command -v Xvfb >/dev/null 2>&1 || {
    echo "Xvfb is required: sudo apt-get install -y xvfb xdotool" >&2
    exit 1
  }
fi

workdir=$(mktemp -d)
display=${SMOKE_DISPLAY:-:${SMOKE_DISPLAY_NUM:-99}}
app_pid=
xvfb_pid=

cleanup() {
  if [ -n "$app_pid" ] && kill -0 "$app_pid" 2>/dev/null; then
    kill "$app_pid" 2>/dev/null || true
    wait "$app_pid" 2>/dev/null || true
  fi
  if [ -n "$xvfb_pid" ] && kill -0 "$xvfb_pid" 2>/dev/null; then
    kill "$xvfb_pid" 2>/dev/null || true
  fi
  rm -rf "$workdir"
}
trap cleanup EXIT

if [ "$mode" = "--no-install" ]; then
  dpkg-deb -x "$deb" "$workdir/root"
  launcher="$workdir/root/usr/bin/star-everything"
else
  sudo dpkg -i "$deb" || {
    sudo apt-get update
    sudo apt-get install -fy
  }
  launcher=/usr/bin/star-everything
fi
[ -x "$launcher" ] || { echo "missing executable: $launcher" >&2; exit 1; }

# A GPU-less Xvfb has no usable compositor, so WebKit's compositing path can stall there and
# the smoke disables it in that case only. On a real display it is left alone: forcing it
# makes the app crawl, which would misreport how the installed package behaves.
render_env=
if [ -z "${SMOKE_DISPLAY:-}" ]; then
  render_env=WEBKIT_DISABLE_COMPOSITING_MODE=1
  Xvfb "$display" -screen 0 1440x900x24 >"$workdir/xvfb.log" 2>&1 &
  xvfb_pid=$!
  for _ in $(seq 1 40); do
    DISPLAY=$display xdotool getdisplaygeometry >/dev/null 2>&1 && break
    sleep 0.25
  done
fi
export DISPLAY=$display
xdotool getdisplaygeometry >/dev/null 2>&1 || { echo "no usable X display at $display" >&2; exit 1; }

home="$workdir/home"
mkdir -p "$home"/{config,data,cache,run}
db="$home/config/com.stareverything.desktop/star_everything.db"

# Bash recognises assignments before parameter expansion, so `$render_env` cannot be spliced
# into a bare `VAR=value cmd` prefix — it would be looked up as a command. Passing the
# environment through `env` keeps the optional variable an argument instead.
launch() {
  local env_args=(
    GDK_BACKEND=x11
    XDG_CONFIG_HOME="$home/config"
    XDG_DATA_HOME="$home/data"
    XDG_CACHE_HOME="$home/cache"
    XDG_RUNTIME_DIR="$home/run"
  )
  [ -n "$render_env" ] && env_args+=("$render_env")
  env "${env_args[@]}" "$launcher" > "$workdir/app.log" 2>&1 &
  app_pid=$!
}

wait_for_window() {
  for _ in $(seq 1 60); do
    xdotool search --name 'Star Everything' >/dev/null 2>&1 && return 0
    sleep 0.5
  done
  return 1
}

# The schema migration runs from the WebView, so on a software-rendered display it can
# take a while after the window appears; poll the verifier instead of sleeping once.
wait_for_database() {
  for _ in $(seq 1 60); do
    if out=$(node "$(dirname "$0")/verify-windows-smoke-db.mjs" "$db" 2>&1); then
      echo "$out"
      return 0
    fi
    sleep 1
  done
  echo "the database never reached the expected schema" >&2
  echo "$out" >&2
  return 1
}

open_app() {
  launch
  if ! wait_for_window; then
    echo "the packaged app did not open a window" >&2
    sed -n '1,40p' "$workdir/app.log" >&2
    exit 1
  fi
  echo "launched and mapped a window: pid $app_pid"
}

# 1. The packaged binary starts, maps a window, and migrates its database.
open_app
wait_for_database

# 2. A relaunch reuses the same data directory and reads it back.
kill "$app_pid" 2>/dev/null || true
wait "$app_pid" 2>/dev/null || true
app_pid=
open_app
wait_for_database
echo "relaunch read the existing database back"

echo "linux deb smoke passed"
