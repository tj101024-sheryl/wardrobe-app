import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from starlette.concurrency import run_in_threadpool

from ..auth import get_current_user
from .. import config
from ..config import UPLOAD_DIR
from ..models import User
from ..services import ai_detect

router = APIRouter(prefix="/uploads", tags=["uploads"])

ALLOWED_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
MAX_BYTES = 15 * 1024 * 1024

ALLOWED_VIDEO_EXT = {".mp4", ".mov", ".m4v", ".webm"}
MAX_VIDEO_BYTES = 1024 * 1024 * 1024


@router.post("/video")
async def upload_video(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
):
    if user.is_guest:
        raise HTTPException(403, "訪客模式不支援上傳影片，請註冊帳號")
    ext = Path(file.filename or "video.mp4").suffix.lower()
    if ext not in ALLOWED_VIDEO_EXT:
        raise HTTPException(400, "影片格式只支援 MP4、MOV、M4V、WEBM")
    filename = f"{uuid.uuid4().hex}{ext}"
    dest = UPLOAD_DIR / filename
    total = 0
    try:
        with dest.open("wb") as out:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_VIDEO_BYTES:
                    raise HTTPException(413, "影片太大了，請選 1GB 以內的影片")
                out.write(chunk)
    except Exception:
        dest.unlink(missing_ok=True)
        raise
    finally:
        await file.close()

    # 影片存下來才有辦法抽幀，所以先落地、檢查後再決定去留。
    check = await run_in_threadpool(ai_detect.check_video, dest)
    if ai_detect.should_block(check):
        dest.unlink(missing_ok=True)
        raise HTTPException(422, ai_detect.block_message(check, "影片"))

    return {
        "path": filename,
        "url": f"/files/uploads/{filename}",
        "size": total,
        "content_type": file.content_type or "",
        "ai_check": check.as_dict(),
    }


@router.post("/check")
async def check_image(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
):
    """只做 AI 檢查、不存檔；前端選完圖就能先顯示結果。"""
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "圖片太大了，請選 15MB 以內的照片")
    if user.is_guest and len(data) > config.GUEST_MAX_IMAGE_BYTES:
        raise HTTPException(413, "訪客模式單張圖片上限 5MB，請註冊帳號")
    check = await run_in_threadpool(ai_detect.check_image, data)
    return {"ai_check": check.as_dict()}


@router.post("")
async def upload_image(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
):
    ext = Path(file.filename or "img.jpg").suffix.lower()
    if ext not in ALLOWED_EXT:
        raise HTTPException(400, "只支援 JPG、PNG、WEBP、GIF 圖片")
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "圖片太大了，請選 15MB 以內的照片")
    if user.is_guest and len(data) > config.GUEST_MAX_IMAGE_BYTES:
        raise HTTPException(413, "訪客模式單張圖片上限 5MB，請註冊帳號")

    check = await run_in_threadpool(ai_detect.check_image, data)
    if ai_detect.should_block(check):
        raise HTTPException(422, ai_detect.block_message(check, "圖片"))

    filename = f"{uuid.uuid4().hex}{ext}"
    (UPLOAD_DIR / filename).write_bytes(data)
    return {
        "path": filename,
        "url": f"/files/uploads/{filename}",
        "ai_check": check.as_dict(),
    }
