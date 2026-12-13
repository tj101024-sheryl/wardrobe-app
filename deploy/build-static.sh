#!/usr/bin/env bash
# 建置「純靜態示範版」，可部署到 Cloudflare Pages / 任何靜態空間。
# 不需要後端、不需要資料庫；資料存在瀏覽器 localStorage。
# 用法：bash deploy/build-static.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND="$ROOT/frontend"

cd "$FRONTEND"

if [ ! -d node_modules ]; then
  echo "== 安裝前端依賴 =="
  npm ci
fi

unset EXPO_PUBLIC_API_URL || true
export CI=1
export EXPO_PUBLIC_STATIC_DEMO=true

echo "== 建置靜態示範版 =="
npx expo export --platform web --output-dir dist-static

echo
echo "完成：$FRONTEND/dist-static"
echo "把這個資料夾上傳到 Cloudflare Pages（或任何靜態主機）即可。"
