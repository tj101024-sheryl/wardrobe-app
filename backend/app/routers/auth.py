from pathlib import Path
import hashlib
import hmac
import secrets
import uuid
from datetime import datetime, timedelta

import jwt
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from ..auth import (
    bearer_scheme,
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from .. import config
from ..config import ALGORITHM, DEMO_MODE, DEV_VERIFICATION_CODES, SECRET_KEY, UPLOAD_DIR
from ..database import get_db
from ..models import User, VerificationCode
from ..schemas import (
    LoginIn,
    PasswordChangeIn,
    ProfileUpdate,
    RegisterIn,
    TokenOut,
    UserOut,
    VerificationConfirmIn,
    VerificationRequestOut,
)
from ..services import ai_detect, rate_limit

router = APIRouter(prefix="/auth", tags=["auth"])

# 同一組 Email 10 分鐘內錯 8 次、同一 IP 錯 30 次就先擋。
login_by_email = rate_limit.SlidingCounter(limit=8, window_seconds=600)
login_by_ip = rate_limit.SlidingCounter(limit=30, window_seconds=600)


def client_ip(request: Request) -> str:
    """Cloudflare 通道後面 request.client 永遠是 127.0.0.1，改看標頭。"""
    for header in ("cf-connecting-ip", "x-forwarded-for", "x-real-ip"):
        value = request.headers.get(header)
        if value:
            return value.split(",")[0].strip()
    return request.client.host if request.client else "unknown"

ALLOWED_AVATAR_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
AVATAR_EXT_BY_TYPE = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}
MAX_AVATAR_BYTES = 15 * 1024 * 1024


def _sniff_image_ext(content: bytes) -> str:
    """用檔案內容判斷圖片格式，避免瀏覽器沒給副檔名或 MIME。"""
    try:
        import io

        from PIL import Image

        with Image.open(io.BytesIO(content)) as image:
            fmt = (image.format or "").lower()
    except Exception:
        return ""
    return {
        "jpeg": ".jpg",
        "jpg": ".jpg",
        "png": ".png",
        "webp": ".webp",
        "gif": ".gif",
    }.get(fmt, "")
VISIBILITIES = {"public", "followers", "private"}


def _avatar_url(user: User) -> str | None:
    if not user.avatar_path:
        return None
    return f"/files/uploads/{user.avatar_path}"


def user_to_out(user: User) -> UserOut:
    out = UserOut.model_validate(user)
    out.avatar_url = _avatar_url(user)
    return out


def _verification_hash(user_id: int, channel: str, code: str) -> str:
    message = f"{user_id}:{channel}:{code}".encode("utf-8")
    return hmac.new(
        SECRET_KEY.encode("utf-8"), message, hashlib.sha256
    ).hexdigest()


@router.post("/anonymous", response_model=TokenOut)
def anonymous_login(db: Session = Depends(get_db)):
    """以訪客身分試用：每次都建立全新的獨立帳號，絕不登入既有帳號。"""
    active = db.query(User).filter(User.is_guest.is_(True)).count()
    if active >= config.GUEST_MAX_ACTIVE:
        raise HTTPException(503, "目前試用人數已滿，請稍後再試")

    suffix = secrets.token_hex(4)
    user = User(
        email=f"guest_{suffix}@guest.local",
        username=f"guest_{suffix}",
        display_name="訪客",
        password_hash=hash_password(secrets.token_urlsafe(24)),
        is_guest=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    minutes = config.GUEST_TOKEN_DAYS * 24 * 60
    return TokenOut(
        access_token=create_access_token(user.id, expire_minutes=minutes)
    )


@router.post("/demo", response_model=TokenOut)
def demo_login(db: Session = Depends(get_db)):
    """Demo 版專用：直接登入固定的 demo 帳號。

    僅在 DEMO_MODE=true 時啟用；demo 資料由 backend/demo_seed.py 建立。
    """
    if not DEMO_MODE:
        raise HTTPException(404, "Not found")
    user = db.query(User).filter(User.username == "demo").first()
    if not user or not user.is_active:
        raise HTTPException(503, "Demo 資料尚未建立，請先執行 demo_seed.py")
    return TokenOut(access_token=create_access_token(user.id))


@router.post("/register", response_model=TokenOut)
def register(
    data: RegisterIn,
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    # 如果目前是訪客，註冊時直接升級這個帳號，衣櫃與穿搭都會留著。
    guest: User | None = None
    if creds is not None:
        try:
            payload = jwt.decode(
                creds.credentials, SECRET_KEY, algorithms=[ALGORITHM]
            )
            candidate = db.get(User, int(payload["sub"]))
            if candidate is not None and candidate.is_guest:
                guest = candidate
        except (jwt.PyJWTError, KeyError, ValueError):
            guest = None

    email_owner = db.query(User).filter(User.email == data.email).first()
    if email_owner is not None and email_owner is not guest:
        raise HTTPException(400, "這個 Email 已被註冊")
    name_owner = db.query(User).filter(User.username == data.username).first()
    if name_owner is not None and name_owner is not guest:
        raise HTTPException(400, "這個使用者名稱已被使用")

    if guest is not None:
        guest.email = data.email
        guest.username = data.username
        guest.password_hash = hash_password(data.password)
        guest.is_guest = False
        if not guest.display_name or guest.display_name == "訪客":
            guest.display_name = data.username
        db.commit()
        db.refresh(guest)
        return TokenOut(access_token=create_access_token(guest.id))

    user = User(
        email=data.email,
        username=data.username,
        password_hash=hash_password(data.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return TokenOut(access_token=create_access_token(user.id))


@router.post("/login", response_model=TokenOut)
def login(
    data: LoginIn,
    request: Request,
    db: Session = Depends(get_db),
):
    ip = client_ip(request)
    email_key = data.email.strip().lower()

    wait = max(
        login_by_email.retry_after(email_key),
        login_by_ip.retry_after(ip),
    )
    if wait > 0:
        raise HTTPException(
            429, f"嘗試次數過多，請 {max(1, wait // 60)} 分鐘後再試"
        )

    user = db.query(User).filter(User.email == data.email).first()
    if not user or not verify_password(data.password, user.password_hash):
        login_by_email.hit(email_key)
        login_by_ip.hit(ip)
        raise HTTPException(401, "Email 或密碼錯誤")

    login_by_email.clear(email_key)
    return TokenOut(access_token=create_access_token(user.id))


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user_to_out(user)


@router.patch("/me", response_model=UserOut)
def update_me(
    data: ProfileUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    payload = data.model_dump(exclude_unset=True)

    if "username" in payload and payload["username"] is not None:
        username = payload["username"].strip()
        if len(username) < 2:
            raise HTTPException(400, "使用者名稱至少 2 個字")
        exists = (
            db.query(User)
            .filter(User.username == username, User.id != user.id)
            .first()
        )
        if exists:
            raise HTTPException(400, "這個使用者名稱已被使用")
        user.username = username

    if "display_name" in payload and payload["display_name"] is not None:
        user.display_name = payload["display_name"].strip()[:100]
    if "bio" in payload and payload["bio"] is not None:
        user.bio = payload["bio"].strip()[:500]

    if "email" in payload and payload["email"] is not None:
        email = str(payload["email"]).strip().lower()
        exists = (
            db.query(User)
            .filter(User.email == email, User.id != user.id)
            .first()
        )
        if exists:
            raise HTTPException(400, "這個 Email 已被使用")
        if email != user.email:
            user.email = email
            user.email_verified = False

    if "phone" in payload and payload["phone"] is not None:
        phone = payload["phone"].strip()[:30]
        if phone != user.phone:
            user.phone = phone
            user.phone_verified = False

    for key in ("default_outfit_visibility", "default_makeup_visibility"):
        if key in payload and payload[key] in VISIBILITIES:
            setattr(user, key, payload[key])
    for key in ("allow_search", "allow_follow"):
        if key in payload and payload[key] is not None:
            setattr(user, key, bool(payload[key]))

    db.commit()
    db.refresh(user)
    return user_to_out(user)


@router.delete("/me/avatar", response_model=UserOut)
def delete_avatar(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    old = user.avatar_path
    user.avatar_path = None
    db.commit()
    db.refresh(user)
    if old:
        old_path = UPLOAD_DIR / Path(old).name
        if old_path.exists():
            old_path.unlink()
    return user_to_out(user)


@router.post(
    "/me/verify/{channel}/request",
    response_model=VerificationRequestOut,
)
def request_verification(
    channel: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if channel not in {"email", "phone"}:
        raise HTTPException(400, "不支援的驗證方式")
    target = user.email if channel == "email" else user.phone
    if not target:
        raise HTTPException(
            400, "請先填寫 Email" if channel == "email" else "請先填寫電話號碼"
        )
    verified = user.email_verified if channel == "email" else user.phone_verified
    if verified:
        raise HTTPException(400, "這個聯絡方式已經驗證")

    db.query(VerificationCode).filter(
        VerificationCode.user_id == user.id,
        VerificationCode.channel == channel,
    ).delete(synchronize_session=False)
    code = f"{secrets.randbelow(900000) + 100000}"
    row = VerificationCode(
        user_id=user.id,
        channel=channel,
        target=target,
        code_hash=_verification_hash(user.id, channel, code),
        expires_at=datetime.utcnow() + timedelta(minutes=10),
    )
    db.add(row)
    db.commit()
    return VerificationRequestOut(
        ok=True,
        channel=channel,
        target=target,
        dev_code=code if DEV_VERIFICATION_CODES else None,
    )


@router.post("/me/verify/{channel}/confirm", response_model=UserOut)
def confirm_verification(
    channel: str,
    data: VerificationConfirmIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if channel not in {"email", "phone"}:
        raise HTTPException(400, "不支援的驗證方式")
    target = user.email if channel == "email" else user.phone
    row = (
        db.query(VerificationCode)
        .filter(
            VerificationCode.user_id == user.id,
            VerificationCode.channel == channel,
        )
        .order_by(VerificationCode.id.desc())
        .first()
    )
    if row is None:
        raise HTTPException(400, "請先取得驗證碼")
    if row.expires_at < datetime.utcnow():
        db.delete(row)
        db.commit()
        raise HTTPException(400, "驗證碼已過期，請重新取得")
    if row.attempts >= 5:
        db.delete(row)
        db.commit()
        raise HTTPException(400, "嘗試次數過多，請重新取得驗證碼")
    if row.target != target:
        db.delete(row)
        db.commit()
        raise HTTPException(400, "聯絡方式已變更，請重新取得驗證碼")

    code = data.code.strip()
    if not hmac.compare_digest(
        row.code_hash, _verification_hash(user.id, channel, code)
    ):
        row.attempts += 1
        db.commit()
        raise HTTPException(400, "驗證碼不正確")

    if channel == "email":
        user.email_verified = True
    else:
        user.phone_verified = True
    db.delete(row)
    db.commit()
    db.refresh(user)
    return user_to_out(user)


@router.post("/me/password")
def change_password(
    data: PasswordChangeIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(400, "目前密碼不正確")
    user.password_hash = hash_password(data.new_password)
    db.commit()
    return {"ok": True}


@router.post("/me/avatar", response_model=UserOut)
async def upload_avatar(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    content = await file.read()
    if len(content) > MAX_AVATAR_BYTES:
        raise HTTPException(413, "圖片不可超過 15MB")

    # 瀏覽器（Expo web）給的檔名常常沒有副檔名，甚至 content-type 是
    # application/octet-stream，所以三段都試：檔名 → MIME → 看圖片內容。
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_AVATAR_EXT:
        ext = AVATAR_EXT_BY_TYPE.get((file.content_type or "").lower(), "")
    if ext not in ALLOWED_AVATAR_EXT:
        ext = _sniff_image_ext(content)
    if ext not in ALLOWED_AVATAR_EXT:
        raise HTTPException(400, "只接受 jpg、png、webp 或 gif")

    check = await run_in_threadpool(ai_detect.check_image, content)
    if ai_detect.should_block(check):
        raise HTTPException(422, ai_detect.block_message(check, "圖片"))
    filename = f"avatar_{user.id}_{uuid.uuid4().hex}{ext}"
    (UPLOAD_DIR / filename).write_bytes(content)
    old = user.avatar_path
    user.avatar_path = filename
    db.commit()
    db.refresh(user)
    if old and old != filename:
        old_path = UPLOAD_DIR / Path(old).name
        if old_path.exists():
            old_path.unlink()
    return user_to_out(user)
