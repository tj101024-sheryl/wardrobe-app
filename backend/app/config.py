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

SECRET_KEY = os.getenv("SECRET_KEY", "").strip()
if len(SECRET_KEY) < 32:
    raise RuntimeError(
        "SECRET_KEY 未設定（或太短）。請在啟動前設定環境變數 SECRET_KEY，"
        "長度至少 32 字元，例如：\n"
        "  PowerShell: $env:SECRET_KEY = \"<亂數字串>\"\n"
        "  bash:       export SECRET_KEY=\"<亂數字串>\"\n"
        "設定一次後就不要再更換，換了所有已登入的使用者都會被登出。"
    )
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 14

# 免登入模式已移除：早期 GUEST_MODE=true 會讓所有未登入的人共用同一個帳號
# （等於別人看得到、改得到你的資料）。要「不用註冊就能用」請改用
# POST /api/auth/anonymous，每個瀏覽器各自一組獨立帳號。

# 課堂專題沒有寄信／簡訊服務：驗證碼直接回傳給前端顯示。
# 正式上線請改成 False，並接上 Email／SMS 寄送。
DEV_VERIFICATION_CODES = os.getenv(
    "DEV_VERIFICATION_CODES", "true"
).strip().lower() in {"1", "true", "yes", "on"}

# 上傳內容是否為 AI 生成（詳見 services/ai_detect.py）
# metadata = 只擋有 AI 生成標記的檔案（預設，零誤判）
# model = 連模型分數超過門檻也擋（誤判率高）、warn = 只記錄、off = 不檢查
AI_DETECT_MODE = os.getenv("AI_DETECT_MODE", "metadata").strip().lower()
AI_DETECT_THRESHOLD = float(os.getenv("AI_DETECT_THRESHOLD", "0.65"))
AI_DETECT_MODEL = os.getenv("AI_DETECT_MODEL", "Organika/sdxl-detector")
AI_DETECT_VIDEO_FRAMES = int(os.getenv("AI_DETECT_VIDEO_FRAMES", "6"))

# 測試／展示用：DEMO_MODE=true 時，/api/auth/demo 會直接登入固定的 demo 帳號
DEMO_MODE = os.getenv("DEMO_MODE", "false").strip().lower() in {"1", "true", "yes", "on"}

# 訪客模式（POST /api/auth/anonymous）
# 同時存在的訪客帳號上限（超過回 503）
GUEST_MAX_ACTIVE = int(os.getenv("GUEST_MAX_ACTIVE", "200"))
# 訪客帳號保留時數（超過就自動刪除帳號、資料與圖片）
GUEST_TTL_HOURS = float(os.getenv("GUEST_TTL_HOURS", "24"))
# 訪客 token 有效期（天）
GUEST_TOKEN_DAYS = int(os.getenv("GUEST_TOKEN_DAYS", "3"))
# 每位訪客最多幾件單品（圖片）
GUEST_MAX_ITEMS = int(os.getenv("GUEST_MAX_ITEMS", "20"))
# 訪客單張圖片大小上限（bytes）
GUEST_MAX_IMAGE_BYTES = int(
    os.getenv("GUEST_MAX_IMAGE_BYTES", str(5 * 1024 * 1024))
)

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
