#!/bin/sh
# Starts the overlay on Linux. Downloads and system changes only happen after a yes.
cd "$(dirname "$0")" || exit 1
electron=node_modules/electron/dist/electron
helper=node_modules/electron/dist/chrome-sandbox

agree() {
  printf '%s [y/N] ' "$1"
  read -r answer
  case "$answer" in [Yy]*) return 0 ;; *) return 1 ;; esac
}

if [ ! -x "$electron" ] || [ ! -f node_modules/electron/path.txt ]; then
  [ "$1" = --quit ] && exit 0
  command -v npm >/dev/null 2>&1 || { echo "Install Node.js from https://nodejs.org first, then run this again."; exit 1; }
  echo "The overlay needs Electron, a free download of about 125 MB."
  agree "Download it now?" || exit 0
  npm ci --no-fund --no-audit && node node_modules/electron/install.js || { echo "The download didn't finish. Check your connection and try again."; exit 1; }
fi

missing=$(ldd "$electron" 2>/dev/null | awk '/not found/ { print "  " $1 }')
if [ -n "$missing" ]; then
  echo "Your system is missing these libraries. Install them, then run this again:"
  echo "$missing"
  exit 1
fi

# Electron keeps web pages in a sandbox. Where the system doesn't allow that to every program, its helper needs root's permission.
if ! unshare --user --map-root-user true 2>/dev/null && [ ! -u "$helper" ]; then
  echo "Electron's sandbox needs permission on this system. These commands give it:"
  echo "  sudo chown root:root \"$PWD/$helper\""
  echo "  sudo chmod 4755 \"$PWD/$helper\""
  agree "Run them now?" || exit 0
  sudo chown root:root "$helper" && sudo chmod 4755 "$helper" || exit 1
fi

log=profile/overlay.log
mkdir -p profile
nohup "$electron" --ozone-platform=x11 . "$@" >"$log" 2>&1 &
sleep 2
if ! kill -0 $! 2>/dev/null && ! wait $!; then
  echo "The overlay didn't start. Its log is in $PWD/$log"
  exit 1
fi
