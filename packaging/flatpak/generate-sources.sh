#!/usr/bin/env bash
# Regenerates the offline dependency lists the Flatpak manifest needs:
#   package-lock.json  npm lockfile resolved from the repo's package.json
#   node-sources.json  npm packages for flatpak-builder (flatpak-node-generator)
#   cargo-sources.json crates for flatpak-builder (flatpak-cargo-generator)
#
# Usage: packaging/flatpak/generate-sources.sh [git-ref]   (default: HEAD)
# Needs: git, node/npm, python3. Commit the three outputs to the Flathub repo
# (flathub/online.pomozen.desktop), not to this repo.
set -euo pipefail

ref="${1:-HEAD}"
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(git -C "$here" rev-parse --show-toplevel)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

echo "Exporting $ref..."
git -C "$repo" archive "$ref" package.json src-tauri/Cargo.lock | tar -x -C "$work"

echo "Resolving an npm lockfile (Flathub tooling cannot read pnpm-lock.yaml)..."
(cd "$work" && npm install --package-lock-only --ignore-scripts --no-audit --no-fund >/dev/null)
cp "$work/package-lock.json" "$here/package-lock.json"

echo "Installing flatpak-builder-tools generators..."
git clone --depth 1 https://github.com/flatpak/flatpak-builder-tools.git "$work/fbt"
python3 -m venv "$work/venv"
"$work/venv/bin/pip" install -q "$work/fbt/node" "$work/fbt/cargo"

"$work/venv/bin/flatpak-node-generator" npm "$here/package-lock.json" -o "$here/node-sources.json"
"$work/venv/bin/flatpak-cargo-generator" "$work/src-tauri/Cargo.lock" -o "$here/cargo-sources.json"

echo "Done: package-lock.json, node-sources.json, cargo-sources.json in $here"
