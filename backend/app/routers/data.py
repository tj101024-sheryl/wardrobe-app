import zipfile
from datetime import datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import User
from ..services import data_transfer

router = APIRouter(prefix="/data", tags=["data"])

MAX_IMPORT_BYTES = 500 * 1024 * 1024  # 500MB


@router.get("/export")
def export_data(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.is_guest:
        raise HTTPException(403, "訪客模式不支援匯出，請註冊帳號")
    blob = data_transfer.export_zip(db, user)
    filename = f"ootd-box-{datetime.now():%Y%m%d-%H%M}.zip"
    return Response(
        content=blob,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
        },
    )


@router.post("/import")
def import_data(
    file: UploadFile = File(...),
    dry_run: bool = Form(False),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.is_guest:
        raise HTTPException(403, "訪客模式不支援匯入，請註冊帳號")
    blob = file.file.read()
    if len(blob) > MAX_IMPORT_BYTES:
        raise HTTPException(413, "備份檔太大了（上限 500MB）")
    try:
        return data_transfer.import_zip(db, user, blob, dry_run=dry_run)
    except zipfile.BadZipFile:
        raise HTTPException(400, "這不是有效的 zip 備份檔")
    except ValueError as exc:
        raise HTTPException(400, str(exc))
