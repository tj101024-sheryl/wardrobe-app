import re

from fastapi import APIRouter, Depends, HTTPException
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_user
from ..database import get_db
from ..models import (
    Comment,
    Follow,
    InspirationItem,
    Item,
    Like,
    Outfit,
    OutfitItem,
    OutfitProduct,
    User,
    UserPreference,
    UserSocialAccount,
    WearLog,
)
from ..schemas import (
    FollowOut,
    NotificationSettingsIn,
    NotificationSettingsOut,
    SocialLinkIn,
    SocialLinkOut,
    UserOut,
    UserProfileOut,
)
from ..services.social import can_view_outfit, is_following
from .auth import _avatar_url, user_to_out
from .inspiration import _to_out as inspiration_to_out
from .items import item_to_out
from .outfits import _to_out

router = APIRouter(prefix="/users", tags=["users"])

TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
SOCIAL_PROVIDERS = {"instagram", "facebook", "discord", "apple"}


def _settings(user: User) -> NotificationSettingsOut:
    return NotificationSettingsOut(
        enabled=bool(user.notify_enabled),
        time=user.notify_time or "08:00",
    )


@router.get("/me/notifications", response_model=NotificationSettingsOut)
def get_notification_settings(
    user: User = Depends(get_current_user),
):
    return _settings(user)


@router.patch("/me/notifications", response_model=NotificationSettingsOut)
def update_notification_settings(
    data: NotificationSettingsIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.enabled is not None:
        user.notify_enabled = data.enabled
    if data.time is not None:
        value = data.time.strip()
        if not TIME_RE.match(value):
            raise HTTPException(400, "時間格式應為 HH:MM（00:00–23:59）")
        user.notify_time = value
    db.commit()
    db.refresh(user)
    return _settings(user)


@router.get("/me/social", response_model=list[SocialLinkOut])
def get_social_links(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(UserSocialAccount)
        .filter(UserSocialAccount.user_id == user.id)
        .order_by(UserSocialAccount.provider.asc())
        .all()
    )
    return [SocialLinkOut.model_validate(row) for row in rows]


@router.put("/me/social/{provider}", response_model=SocialLinkOut)
def upsert_social_link(
    provider: str,
    data: SocialLinkIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if provider not in SOCIAL_PROVIDERS:
        raise HTTPException(400, "不支援的社群平台")
    handle = data.handle.strip()[:100]
    url_value = data.url.strip()[:500]
    if not handle and not url_value:
        raise HTTPException(400, "請填寫帳號或網址")
    row = (
        db.query(UserSocialAccount)
        .filter(
            UserSocialAccount.user_id == user.id,
            UserSocialAccount.provider == provider,
        )
        .first()
    )
    if row is None:
        row = UserSocialAccount(
            user_id=user.id,
            provider=provider,
            handle=handle,
            url=url_value,
        )
        db.add(row)
    else:
        row.handle = handle
        row.url = url_value
    db.commit()
    db.refresh(row)
    return SocialLinkOut.model_validate(row)


@router.delete("/me/social/{provider}")
def delete_social_link(
    provider: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(UserSocialAccount).filter(
        UserSocialAccount.user_id == user.id,
        UserSocialAccount.provider == provider,
    ).delete(synchronize_session=False)
    db.commit()
    return {"ok": True}


@router.post("/me/deactivate", response_model=UserOut)
def deactivate_me(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user.is_active = False
    db.commit()
    db.refresh(user)
    return user_to_out(user)


@router.post("/me/reactivate", response_model=UserOut)
def reactivate_me(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user.is_active = True
    db.commit()
    db.refresh(user)
    return user_to_out(user)


@router.get("/me/export")
def export_me(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.query(Item).filter(Item.user_id == user.id).all()
    outfits = db.query(Outfit).filter(Outfit.user_id == user.id).all()
    inspiration = (
        db.query(InspirationItem)
        .filter(InspirationItem.user_id == user.id)
        .all()
    )
    prefs = (
        db.query(UserPreference)
        .filter(UserPreference.user_id == user.id)
        .first()
    )
    social = (
        db.query(UserSocialAccount)
        .filter(UserSocialAccount.user_id == user.id)
        .all()
    )
    data = {
        "user": user_to_out(user),
        "items": [item_to_out(row) for row in items],
        "outfits": [_to_out(row, user) for row in outfits],
        "inspiration": [inspiration_to_out(row) for row in inspiration],
        "preferences": (
            {
                "last_outfit_tab": prefs.last_outfit_tab,
                "last_subcategory": prefs.last_subcategory,
                "recent_subcategories": prefs.recent_subcategories,
                "color_palette": prefs.color_palette,
                "theme_mode": prefs.theme_mode,
                "accent_color": prefs.accent_color,
            }
            if prefs
            else {}
        ),
        "social_links": [SocialLinkOut.model_validate(row) for row in social],
    }
    return JSONResponse(
        content=jsonable_encoder(data),
        headers={
            "Content-Disposition": 'attachment; filename="ootd-box-export.json"'
        },
    )


@router.get("/{user_id}", response_model=UserProfileOut)
def get_user_profile(
    user_id: int,
    viewer: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(404, "找不到使用者")
    if not target.is_active and target.id != viewer.id:
        raise HTTPException(404, "找不到使用者")

    rows = (
        db.query(Outfit)
        .options(
            joinedload(Outfit.owner),
            joinedload(Outfit.items).joinedload(OutfitItem.item),
            joinedload(Outfit.products).joinedload(OutfitProduct.item),
        )
        .filter(Outfit.user_id == target.id)
        .order_by(Outfit.id.desc())
        .limit(60)
        .all()
    )
    visible = [row for row in rows if can_view_outfit(db, row, viewer)]
    social = (
        db.query(UserSocialAccount)
        .filter(UserSocialAccount.user_id == target.id)
        .order_by(UserSocialAccount.provider.asc())
        .all()
    )

    return UserProfileOut(
        id=target.id,
        username=target.username,
        display_name=target.display_name or "",
        bio=target.bio,
        avatar_url=_avatar_url(target),
        is_active=bool(target.is_active),
        created_at=target.created_at,
        outfit_count=len(visible),
        follower_count=(
            db.query(Follow)
            .filter(Follow.following_id == target.id)
            .count()
        ),
        following_count=(
            db.query(Follow)
            .filter(Follow.follower_id == target.id)
            .count()
        ),
        is_following=is_following(db, viewer.id, target.id),
        is_me=target.id == viewer.id,
        social_links=[SocialLinkOut.model_validate(row) for row in social],
        outfits=[_to_out(row, viewer) for row in visible[:30]],
    )


@router.post("/{user_id}/follow", response_model=FollowOut)
def follow_user(
    user_id: int,
    viewer: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user_id == viewer.id:
        raise HTTPException(400, "不能追蹤自己")
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(404, "找不到使用者")
    if not target.allow_follow:
        raise HTTPException(403, "對方目前不開放追蹤")
    existing = (
        db.query(Follow)
        .filter(
            Follow.follower_id == viewer.id,
            Follow.following_id == target.id,
        )
        .first()
    )
    if not existing:
        db.add(
            Follow(follower_id=viewer.id, following_id=target.id)
        )
        db.commit()
    return FollowOut(
        following=True,
        follower_count=(
            db.query(Follow)
            .filter(Follow.following_id == target.id)
            .count()
        ),
    )


@router.delete("/{user_id}/follow", response_model=FollowOut)
def unfollow_user(
    user_id: int,
    viewer: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(404, "找不到使用者")
    db.query(Follow).filter(
        Follow.follower_id == viewer.id,
        Follow.following_id == target.id,
    ).delete(synchronize_session=False)
    db.commit()
    return FollowOut(
        following=False,
        follower_count=(
            db.query(Follow)
            .filter(Follow.following_id == target.id)
            .count()
        ),
    )
