#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Rebuild in an isolated local directory; no application environment is mounted.
set -euo pipefail
here=$(cd -- "$(dirname -- "$0")" && pwd)
destination=${1:?Supply a new empty build directory}
mkdir -p "$destination"
destination=$(cd -- "$destination" && pwd)
if [[ -e "$destination/native" || -e "$destination/wasm" || -e "$destination/output" ]]; then
  echo 'Use a fresh build directory.' >&2
  exit 1
fi
if [[ ! -f "$destination/espeak-source.tar.gz" ]]; then
  curl -fLsS https://codeload.github.com/espeak-ng/espeak-ng/tar.gz/0dfd1d77dd7f96ef1ea6856c9fa5cfac01599582 -o "$destination/espeak-source.tar.gz"
fi
docker run --rm --platform linux/amd64 \
  -v "$destination:/build" -v "$here:/input:ro" \
  emscripten/emsdk@sha256:3977e19edd48f8370b1fe43bfe0368439d3521f0bbe0d96e6d018fc076241491 \
  bash -lc 'apt-get update -qq && apt-get install -y --no-install-recommends autoconf=2.71-2 automake=1:1.16.5-1.3 libtool=2.4.6-15build2 pkg-config=0.29.2-1ubuntu3 python-is-python3=3.9.2-2 && dpkg-query -W autoconf automake libtool pkg-config python-is-python3 patch > /build/tool-versions.txt && bash /input/build-in-container.sh'
