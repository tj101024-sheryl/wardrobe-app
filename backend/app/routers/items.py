import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from ..auth import get_current_user
from .. import config
from ..color_utils import family_from_text
from ..config import CUTOUT_DIR, UPLOAD_DIR
from ..database import get_db
from ..models import (
    Item,
    MakeupRecipeItem,
    Outfit,
    OutfitItem,
    OutfitProduct,
    User,
)
from ..schemas import ItemCreate, ItemOut, ItemUpdate
from ..services import ai_detect
from ..services.social import can_view_makeup, can_view_outfit

router = APIRouter(prefix="/items", tags=["items"])

ALLOWED_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
MAX_IMAGE_BYTES = 15 * 1024 * 1024


def _file_url(path: str | None) -> str | None:
    if not path:
        return None
    return f"/files/uploads/{path}"


def _cutout_url(path: str | None) -> str | None:
    if not path:
        return None
    return f"/files/cutouts/{path}"


def item_to_out(item: Item) -> ItemOut:
    out = ItemOut.model_validate(item)
    out.image_path = _file_url(item.image_path) or ""
    out.cutout_path = _cutout_url(item.cutout_path)
    return out


@router.get("", response_model=list[ItemOut])
def list_items(
    item_type: str | None = None,
    category: str | None = None,
    efficacy: str | None = None,
    q: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Item).filter(Item.user_id == user.id)
    if item_type and item_type != "all":
        query = query.filter(Item.item_type == item_type)
    if category and category != "all":
        query = query.filter(Item.category == category)
    if efficacy:
        query = query.filter(Item.efficacy.like(f"%{efficacy}%"))
    if q:
        like = f"%{q}%"
        query = query.filter(
            (Item.name.like(like))
            | (Item.brand.like(like))
            | (Item.color.like(like))
            | (Item.style.like(like))
            | (Item.tags.cast(str).like(like))
        )
    items = query.order_by(Item.created_at.desc()).all()
    return [item_to_out(i) for i in items]


@router.post("", response_model=ItemOut)
async def create_item(
    file: UploadFile = File(...),
    name: str = Form(""),
    item_type: str = Form("clothes"),
    category: str = Form("other"),
    color: str = Form(""),
    color_family: str = Form(""),
    color_hex: str = Form(""),
    season: str = Form(""),
    occasion: str = Form(""),
    weather: str = Form(""),
    style: str = Form(""),
    expiry: str = Form(""),
    opened_on: str = Form(""),
    brand: str = Form(""),
    shade: str = Form(""),
    price: str = Form(""),
    length_cm: float | None = Form(None),
    efficacy: str = Form(""),
    tags: str = Form(""),
    source_url: str = Form(""),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await _save_upload(
        file, name, item_type, category, color, color_family, color_hex,
        season, occasion, weather, style, expiry, opened_on, brand, shade,
        price, length_cm, efficacy, tags, source_url, user, db,
    )


async def _save_upload(
    file: UploadFile,
    name: str,
    item_type: str,
    category: str,
    color: str,
    color_family: str,
    color_hex: str,
    season: str,
    occasion: str,
    weather: str,
    style: str,
    expiry: str,
    opened_on: str,
    brand: str,
    shade: str,
    price: str,
    length_cm: float | None,
    efficacy: str,
    tags: str,
    source_url: str,
    user: User,
    db: Session,
) -> Item:
    ext = Path(file.filename or "img.png").suffix.lower()
    if ext not in ALLOWED_EXT:
        ext = ".png"
    data = await file.read()
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "圖片太大了，請選 15MB 以內的照片")
    if user.is_guest and len(data) > config.GUEST_MAX_IMAGE_BYTES:
        raise HTTPException(413, "訪客模式單張圖片上限 5MB，請註冊帳號")
    if user.is_guest:
        count = db.query(Item).filter(Item.user_id == user.id).count()
        if count >= config.GUEST_MAX_ITEMS:
            raise HTTPException(
                403,
                f"訪客模式最多 {config.GUEST_MAX_ITEMS} 件單品，請註冊帳號保留資料",
            )

    check = await run_in_threadpool(ai_detect.check_image, data)
    if ai_detect.should_block(check):
        raise HTTPException(422, ai_detect.block_message(check, "圖片"))

    filename = f"{uuid.uuid4().hex}{ext}"
    dest = UPLOAD_DIR / filename
    dest.write_bytes(data)

    import json

    try:
        tag_list = json.loads(tags) if tags else []
    except json.JSONDecodeError:
        tag_list = [t for t in tags.split(",") if t] if tags else []

    item = Item(
        user_id=user.id,
        name=name or "未命名衣物",
        item_type=item_type or "clothes",
        category=category or "other",
        color=color,
        color_family=color_family or family_from_text(color),
        color_hex=color_hex,
        season=season,
        occasion=occasion,
        weather=weather,
        style=style,
        expiry=expiry,
        opened_on=opened_on,
        brand=brand,
        shade=shade,
        price=price,
        length_cm=length_cm,
        efficacy=efficacy,
        tags=tag_list,
        image_path=filename,
        source_url=source_url or None,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.get("/{item_id}", response_model=ItemOut)
def get_item(
    item_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.get(Item, item_id)
    if not item:
        raise HTTPException(404, "找不到項目")
    if item.user_id == user.id:
        return item_to_out(item)

    linked = (
        db.query(Outfit)
        .join(OutfitItem, OutfitItem.outfit_id == Outfit.id)
        .filter(OutfitItem.item_id == item_id)
        .all()
    )
    for outfit in linked:
        if can_view_outfit(db, outfit, user):
            return item_to_out(item)

    products = (
        db.query(Outfit)
        .join(OutfitProduct, OutfitProduct.outfit_id == Outfit.id)
        .filter(OutfitProduct.item_id == item_id)
        .all()
    )
    for outfit in products:
        if can_view_outfit(db, outfit, user) and can_view_makeup(
            db, outfit, user
        ):
            return item_to_out(item)

    raise HTTPException(404, "找不到項目")


@router.patch("/{item_id}", response_model=ItemOut)
def update_item(
    item_id: int,
    data: ItemUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.get(Item, item_id)
    if not item or item.user_id != user.id:
        raise HTTPException(404, "找不到衣物")
    payload = data.model_dump(exclude_unset=True)
    for field, value in payload.items():
        setattr(item, field, value)
    if "color" in payload and "color_family" not in payload:
        item.color_family = family_from_text(item.color)
    db.commit()
    db.refresh(item)
    return item_to_out(item)


@router.delete("/{item_id}")
def delete_item(
    item_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.get(Item, item_id)
    if not item or item.user_id != user.id:
        raise HTTPException(404, "找不到衣物")
    for folder, p in ((UPLOAD_DIR, item.image_path), (CUTOUT_DIR, item.cutout_path)):
        if p:
            f = folder / p
            if f.exists():
                f.unlink()
    # 先清掉所有引用，否則穿搭會指向已刪除的單品而整頁 500。
    db.query(MakeupRecipeItem).filter(
        MakeupRecipeItem.item_id == item.id
    ).delete(synchronize_session=False)
    db.query(OutfitItem).filter(
        OutfitItem.item_id == item.id
    ).delete(synchronize_session=False)
    db.query(OutfitProduct).filter(
        OutfitProduct.item_id == item.id
    ).delete(synchronize_session=False)
    db.delete(item)
    db.commit()
    return {"ok": True}
