#!/usr/bin/env bash
# Scentra Code installer for macOS.
#
#   curl -fsSL https://scentrahq.github.io/scentra-code/install.sh | bash
#
# Downloads the latest release for this Mac (Apple Silicon or Intel), copies
# "Scentra Code.app" into /Applications (replacing an older copy), clears the
# download quarantine flag and opens the app.
#
# Free and open source (MIT): https://github.com/scentrahq/scentra-code

set -euo pipefail

APP_NAME="Scentra Code"
RELEASES="https://github.com/scentrahq/scentra-code/releases/latest/download"
DEST_DIR="${SCENTRA_INSTALL_DIR:-/Applications}"
DEST="${DEST_DIR}/${APP_NAME}.app"

if [ -t 1 ]; then
  BOLD=$'\033[1m'
  DIM=$'\033[2m'
  GREEN=$'\033[32m'
  RED=$'\033[31m'
  RESET=$'\033[0m'
else
  BOLD=""
  DIM=""
  GREEN=""
  RED=""
  RESET=""
fi

say() { printf '%s\n' "${BOLD}==>${RESET} $*"; }
note() { printf '%s\n' "    ${DIM}$*${RESET}"; }
fail() {
  printf '%s\n' "${RED}error:${RESET} $*" >&2
  exit 1
}

if [ "$(uname -s)" != "Darwin" ]; then
  fail "Scentra Code is a Mac app, and this installer only runs on macOS.
       See https://github.com/scentrahq/scentra-code for other options."
fi

for tool in curl hdiutil ditto xattr; do
  command -v "$tool" >/dev/null 2>&1 || fail "'$tool' is missing; it ships with macOS, so this Mac looks unusual."
done

case "$(uname -m)" in
  arm64) ARCH="arm64"; ARCH_LABEL="Apple Silicon" ;;
  x86_64)
    # An Intel shell on an Apple Silicon Mac (Rosetta) should still get the native build.
    if [ "$(sysctl -in hw.optional.arm64 2>/dev/null || echo 0)" = "1" ]; then
      ARCH="arm64"; ARCH_LABEL="Apple Silicon"
    else
      ARCH="x64"; ARCH_LABEL="Intel"
    fi
    ;;
  *) fail "Unsupported processor: $(uname -m)." ;;
esac

DMG_URL="${RELEASES}/Scentra-Code-${ARCH}.dmg"

TMP_DIR="$(mktemp -d -t scentra-code)"
MOUNT_DIR=""
cleanup() {
  if [ -n "$MOUNT_DIR" ] && [ -d "$MOUNT_DIR" ]; then
    hdiutil detach "$MOUNT_DIR" -quiet >/dev/null 2>&1 || hdiutil detach "$MOUNT_DIR" -force -quiet >/dev/null 2>&1 || true
  fi
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

printf '\n%s\n\n' "${BOLD}Scentra Code installer${RESET}"

say "Downloading ${APP_NAME} for ${ARCH_LABEL}"
note "$DMG_URL"
DMG="${TMP_DIR}/Scentra-Code-${ARCH}.dmg"
if ! curl -fL --progress-bar --retry 3 -o "$DMG" "$DMG_URL"; then
  fail "Download failed. Check your connection, or download it by hand from
       https://github.com/scentrahq/scentra-code/releases/latest"
fi

say "Opening the disk image"
MOUNT_DIR="${TMP_DIR}/mount"
mkdir -p "$MOUNT_DIR"
hdiutil attach "$DMG" -nobrowse -noautoopen -readonly -quiet -mountpoint "$MOUNT_DIR" \
  || fail "Couldn't open the downloaded disk image."

SRC="${MOUNT_DIR}/${APP_NAME}.app"
if [ ! -d "$SRC" ]; then
  SRC="$(find "$MOUNT_DIR" -maxdepth 1 -name '*.app' -print -quit)"
fi
if [ -z "$SRC" ] || [ ! -d "$SRC" ]; then
  fail "No app found inside the disk image."
fi

if pgrep -f "${DEST}/Contents/MacOS/" >/dev/null 2>&1; then
  say "Quitting the running copy of ${APP_NAME}"
  osascript -e "tell application \"${APP_NAME}\" to quit" >/dev/null 2>&1 || true
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    pgrep -f "${DEST}/Contents/MacOS/" >/dev/null 2>&1 || break
    sleep 1
  done
  if pgrep -f "${DEST}/Contents/MacOS/" >/dev/null 2>&1; then
    fail "${APP_NAME} is still running. Quit it and run the installer again."
  fi
fi

USE_SUDO=0
as_root() {
  if [ "$USE_SUDO" = 1 ]; then sudo "$@"; else "$@"; fi
}
if [ ! -w "$DEST_DIR" ] || { [ -e "$DEST" ] && [ ! -w "$DEST" ]; }; then
  say "Your password is needed to write to ${DEST_DIR}"
  USE_SUDO=1
fi

if [ -e "$DEST" ]; then
  say "Replacing the existing ${APP_NAME} in ${DEST_DIR}"
  as_root rm -rf "$DEST"
else
  say "Copying ${APP_NAME} to ${DEST_DIR}"
fi
as_root ditto "$SRC" "$DEST" || fail "Couldn't copy the app to ${DEST_DIR}."

hdiutil detach "$MOUNT_DIR" -quiet >/dev/null 2>&1 || true
MOUNT_DIR=""

say "Clearing the download quarantine flag"
as_root xattr -dr com.apple.quarantine "$DEST" 2>/dev/null || true

if [ "${SCENTRA_NO_OPEN:-0}" != 1 ]; then
  say "Opening ${APP_NAME}"
  open "$DEST" || note "Open it from your Applications folder."
fi

printf '\n%s\n' "${GREEN}✓${RESET} ${BOLD}${APP_NAME} is installed${RESET} in ${DEST_DIR}."
printf '%s\n\n' "  ${DIM}Pick an agent (Claude, Codex, …) inside the app to get started.${RESET}"
