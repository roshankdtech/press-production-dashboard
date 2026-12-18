#!/usr/bin/env bash
# Task 3.9: runs the daily import. Started by the systemd timer (prod-import.timer).
# Settings come from ~/.config/prodimport.env:
#   IMPORT_FOLDER  folder that holds ProdDaily.csv and ProdMonthly.csv
#   OUT_DIR        folder for results.json and history.csv (optional)
set -euo pipefail

PROJECT="$(cd "$(dirname "$0")/.." && pwd)"
NODE_BIN="${NODE_BIN:-/home/kdtech-engineer-pc2/.nvm/versions/node/v26.13.0/bin}"
export PATH="$NODE_BIN:$PATH"   # the service must use the same Node version as the project
NPX="$NODE_BIN/npx"
: "${IMPORT_FOLDER:?IMPORT_FOLDER is not set in ~/.config/prodimport.env}"
OUT_DIR="${OUT_DIR:-$HOME/prod-out}"

WEB_DIR="${WEB_DIR:-$HOME/prod-web}"

cd "$PROJECT"
"$NPX" tsx import/read-reports.ts "$IMPORT_FOLDER" "" "$OUT_DIR"

# Task 5.2: warn when a report file has not been updated recently (the export may have stopped).
# A failed import (missing file) is already reported by prod-import-alert.service.
MAX_AGE_MIN="${MAX_AGE_MIN:-1560}"   # 26 hours
for f in ProdDaily.csv ProdMonthly.csv; do
  path="$IMPORT_FOLDER/$f"
  if [ -f "$path" ] && [ -n "$(find "$path" -mmin +"$MAX_AGE_MIN" 2>/dev/null)" ]; then
    notify-send --urgency=critical --app-name="Production import" "No new report file" "$f has not been updated for more than 26 hours. Check the Windows export." || true
  fi
done

# Task 4.4: publish results.json to the web folder. Copy under a temporary name first, so the page never reads a partial file.
mkdir -p "$WEB_DIR"
cp "$OUT_DIR/results.json" "$WEB_DIR/results.json.tmp"
mv -f "$WEB_DIR/results.json.tmp" "$WEB_DIR/results.json"
