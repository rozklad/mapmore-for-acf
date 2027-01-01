#!/usr/bin/env bash
# Builds dist/mapmore-for-acf.zip, exactly as it is sent to wordpress.org.
set -euo pipefail
cd "$(dirname "$0")/.."
slug=mapmore-for-acf
rm -rf "dist/$slug" "dist/$slug.zip"
mkdir -p "dist/$slug"
rsync -a --exclude-from=.distignore ./ "dist/$slug/"
(cd dist && zip -qr "$slug.zip" "$slug")
unzip -l "dist/$slug.zip"
