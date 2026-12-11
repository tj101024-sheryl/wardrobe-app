import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.getenv("DATA_DIR", str(BASE_DIR / "data"))).resolve()
UPLOAD_DIR = DATA_DIR / "uploads"
CUTOUT_DIR = DATA_DIR / "cutouts"
SHARE_DIR = DATA_DIR / "shares"
DB_PATH = Path(os.getenv("DB_PATH", str(DATA_DIR / "wardrobe.db"))).resolve()

# 私人靈感庫封面：不可掛在公開的 /files 底下，需經登入端點讀取。
INSPIRATION_DIR = Path(
    os.getenv("INSPIRATION_DIR", str(BASE_DIR / "private" / "inspiration"))
).resolve()

# Expo web 靜態輸出；雲端部署時由 Dockerfile 複製進來。
FRONTEND_DIST = Path(
    os.getenv("FRONTEND_DIST", str(BASE_DIR.parent / "frontend" / "dist"))
).resolve()

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
CUTOUT_DIR.mkdir(parents=True, exist_ok=True)
SHARE_DIR.mkdir(parents=True, exist_ok=True)
INSPIRATION_DIR.mkdir(parents=True, exist_ok=True)

# 連結抓取限制（避免 SSRF 與過大回應）
SAFE_FETCH_TIMEOUT = 8.0
SAFE_FETCH_MAX_BYTES = 3_000_000
SAFE_IMAGE_MAX_BYTES = 6_000_000
SAFE_FETCH_MAX_REDIRECTS = 3

SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-change-me-in-production")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 14

# 測試階段免登入：改 False 即恢復需登入。公開部署務必設 GUEST_MODE=false。
GUEST_MODE = os.getenv("GUEST_MODE", "true").strip().lower() in {
    "1",
    "true",
    "yes",
    "on",
}

# 課堂專題沒有寄信／簡訊服務：驗證碼直接回傳給前端顯示。
# 正式上線請改成 False，並接上 Email／SMS 寄送。
DEV_VERIFICATION_CODES = os.getenv(
    "DEV_VERIFICATION_CODES", "true"
).strip().lower() in {"1", "true", "yes", "on"}

_default_origins = [
    "http://localhost:8190",
    "http://127.0.0.1:8190",
    "http://localhost:19006",
    "http://127.0.0.1:19006",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
CORS_ORIGINS = [
    value.strip()
    for value in os.getenv("CORS_ORIGINS", ",".join(_default_origins)).split(",")
    if value.strip()
]
