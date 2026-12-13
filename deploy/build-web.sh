#!/usr/bin/env bash
# 建置 Expo web 靜態檔到 frontend/dist，FastAPI 會直接提供它。
# 用法：bash deploy/build-web.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND="$ROOT/frontend"

if ! command -v node >/dev/null 2>&1; then
  echo "找不到 node，請先安裝 Node.js 20 以上" >&2
  exit 1
fi

cd "$FRONTEND"

# 不要讓 EXPO_PUBLIC_API_URL 影響建置：同一個服務會同時提供 API，
# 前端要用相對路徑。
unset EXPO_PUBLIC_API_URL || true
export CI=1

if [ ! -d node_modules ]; then
  echo "== 安裝前端依賴 =="
  npm ci
fi

echo "== 建置 Expo web =="
npx expo export --platform web --output-dir dist

echo
echo "完成：$FRONTEND/dist"
echo "FastAPI 會用 FRONTEND_DIST（預設 ../frontend/dist）提供這個資料夾。"
