from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import User, UserPreference
from ..schemas import PreferencesOut, PreferencesUpdate

router = APIRouter(prefix="/preferences", tags=["preferences"])

OUTFIT_TABS = {"outfit", "makeup"}


def _get_or_create(db: Session, user: User) -> UserPreference:
    pref = (
        db.query(UserPreference)
        .filter(UserPreference.user_id == user.id)
        .first()
    )
    if pref is None:
        pref = UserPreference(
            user_id=user.id,
            last_outfit_tab="outfit",
            last_subcategory={},
            recent_subcategories={},
            color_palette=[],
            theme_mode="system",
            accent_color="black",
            notify_likes=True,
            notify_comments=True,
            notify_follows=True,
            quiet_start="22:00",
            quiet_end="08:00",
            reduce_motion=False,
            cold_max_c=15,
            hot_min_c=28,
            weather_city="",
        )
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return pref


@router.get("", response_model=PreferencesOut)
def get_preferences(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _get_or_create(db, user)


@router.patch("", response_model=PreferencesOut)
def update_preferences(
    data: PreferencesUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = _get_or_create(db, user)
    payload = data.model_dump(exclude_unset=True)

    tab = payload.get("last_outfit_tab")
    if tab is not None and tab in OUTFIT_TABS:
        pref.last_outfit_tab = tab
    if "last_subcategory" in payload and payload["last_subcategory"] is not None:
        pref.last_subcategory = payload["last_subcategory"]
    if (
        "recent_subcategories" in payload
        and payload["recent_subcategories"] is not None
    ):
        pref.recent_subcategories = payload["recent_subcategories"]
    if "color_palette" in payload and payload["color_palette"] is not None:
        colors = []
        for entry in payload["color_palette"]:
            if not isinstance(entry, dict):
                continue
            hex_value = str(entry.get("hex") or "").strip()
            if not hex_value.startswith("#") or len(hex_value) not in (4, 7):
                continue
            family_value = entry.get("family")
            colors.append(
                {
                    "hex": hex_value.upper(),
                    "family": str(family_value) if family_value else None,
                }
            )
        pref.color_palette = colors
    if payload.get("theme_mode") in {"light", "dark", "system"}:
        pref.theme_mode = payload["theme_mode"]
    if payload.get("accent_color") in {
        "black",
        "gold",
        "pink",
        "blue",
        "green",
        "purple",
    }:
        pref.accent_color = payload["accent_color"]
    for key in (
        "notify_likes",
        "notify_comments",
        "notify_follows",
        "reduce_motion",
    ):
        if key in payload and payload[key] is not None:
            setattr(pref, key, bool(payload[key]))
    for key in ("quiet_start", "quiet_end"):
        value = payload.get(key)
        if isinstance(value, str) and len(value) == 5 and value[2] == ":":
            setattr(pref, key, value)
    cold = payload.get("cold_max_c")
    hot = payload.get("hot_min_c")
    if isinstance(cold, int) and -30 <= cold <= 40:
        pref.cold_max_c = cold
    if isinstance(hot, int) and -30 <= hot <= 50:
        pref.hot_min_c = hot
    if pref.cold_max_c >= pref.hot_min_c:
        raise HTTPException(400, "冷的界線要比熱低")
    if "weather_city" in payload and payload["weather_city"] is not None:
        pref.weather_city = str(payload["weather_city"]).strip()[:100]
    if "weather_lat" in payload:
        pref.weather_lat = payload["weather_lat"]
    if "weather_lon" in payload:
        pref.weather_lon = payload["weather_lon"]

    db.commit()
    db.refresh(pref)
    return pref
