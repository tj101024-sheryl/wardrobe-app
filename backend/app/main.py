from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import CORS_ORIGINS, DATA_DIR, FRONTEND_DIST, UPLOAD_DIR
from .database import init_db, log_db_snapshot
from .routers import (
    auth,
    categories,
    content_categories,
    cutout,
    data,
    explore,
    feed,
    insights,
    inspiration,
    items,
    makeup,
    outfits,
    preferences,
    profile,
    scrape,
    uploads,
    users,
    weather,
)
from .services import ai_detect

app = FastAPI(title="穿搭衣櫃 API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    init_db()
    log_db_snapshot()
    # 訪客清理：啟動時跑一次，之後每小時跑一次
    from .services import guest

    guest.run_cleanup()
    guest.start_cleanup_thread(interval_seconds=3600)
    ai_detect.warmup_async()


@app.get("/api/health")
def health():
    return {"ok": True, "service": "wardrobe-api"}


app.include_router(auth.router, prefix="/api")
app.include_router(data.router, prefix="/api")
app.include_router(items.router, prefix="/api")
app.include_router(categories.router, prefix="/api")
app.include_router(content_categories.router, prefix="/api")
app.include_router(outfits.router, prefix="/api")
app.include_router(makeup.router, prefix="/api")
app.include_router(preferences.router, prefix="/api")
app.include_router(profile.router, prefix="/api")
app.include_router(users.router, prefix="/api")
app.include_router(uploads.router, prefix="/api")
app.include_router(explore.router, prefix="/api")
app.include_router(weather.router, prefix="/api")
app.include_router(feed.router, prefix="/api")
app.include_router(insights.router, prefix="/api")
app.include_router(inspiration.router, prefix="/api")
app.include_router(scrape.router, prefix="/api")
app.include_router(cutout.router, prefix="/api")

app.mount("/files", StaticFiles(directory=str(DATA_DIR)), name="files")


@app.get("/{full_path:path}", include_in_schema=False)
def serve_frontend(full_path: str):
    """同一個服務提供 Expo web；未知路徑回 index.html 給 SPA router。"""
    if full_path.startswith("api/"):
        raise HTTPException(404, "Not found")
    index = FRONTEND_DIST / "index.html"
    if FRONTEND_DIST.is_dir() and index.exists():
        candidate = (FRONTEND_DIST / full_path).resolve()
        if candidate == FRONTEND_DIST or FRONTEND_DIST in candidate.parents:
            if candidate.is_file():
                # 有 hash 的靜態檔可以長快取；index.html 一律不快取，
                # 免得更新後瀏覽器還拿舊的 JS。
                if full_path.startswith("_expo/static/"):
                    headers = {
                        "Cache-Control": "public, max-age=31536000, immutable"
                    }
                else:
                    headers = {"Cache-Control": "no-cache"}
                return FileResponse(candidate, headers=headers)
        return FileResponse(index, headers={"Cache-Control": "no-cache"})
    raise HTTPException(
        404,
        "前端尚未建置。請執行 cd frontend && npx expo export --platform web",
    )
