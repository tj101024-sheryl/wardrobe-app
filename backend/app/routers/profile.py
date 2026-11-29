from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import BodyProfile, User
from ..schemas import BodyProfileIn, BodyProfileOut

router = APIRouter(prefix="/profile", tags=["profile"])

SIZE_CATEGORIES = {"top", "pants", "skirt", "dress", "outer"}
SIZE_SYSTEMS = {"female", "male", "unisex"}
FIT_PREFERENCES = {"slim", "regular", "loose"}
SIZE_MODES = {"auto", "manual"}


def _clean(data: BodyProfileIn) -> dict:
    height = int(data.height_cm or 0)
    if height and not 120 <= height <= 220:
        raise HTTPException(400, "身高請填 120–220cm")

    weight = data.weight_kg
    if weight is not None and not 20 <= float(weight) <= 300:
        raise HTTPException(400, "體重請填 20–300kg")

    sizes: dict[str, dict] = {}
    for key, pref in data.sizes.items():
        if key not in SIZE_CATEGORIES:
            continue
        mode = pref.mode if pref.mode in SIZE_MODES else "auto"
        length = pref.preferred_length_cm
        if length is not None:
            length = round(float(length), 1)
            if not 20 <= length <= 200:
                length = None
        if mode == "manual" and length is None:
            mode = "auto"
        sizes[key] = {
            "mode": mode,
            "preferred_length_cm": length,
            "tolerance_cm": round(
                min(
                    10.0,
                    max(
                        0.0,
                        float(pref.tolerance_cm)
                        if pref.tolerance_cm is not None
                        else 3.0,
                    ),
                ),
                1,
            ),
            "preferred_size_label": (pref.preferred_size_label or "").strip()[:20],
        }

    return {
        "height_cm": height,
        "weight_kg": round(float(weight), 1) if weight is not None else None,
        "size_system": (
            data.size_system if data.size_system in SIZE_SYSTEMS else "unisex"
        ),
        "fit_preference": (
            data.fit_preference
            if data.fit_preference in FIT_PREFERENCES
            else "regular"
        ),
        "body_shape": (data.body_shape or "").strip()[:30],
        "measurements": data.measurements or {},
        "sizes": sizes,
    }


def _default() -> BodyProfileOut:
    return BodyProfileOut(
        height_cm=0,
        weight_kg=None,
        size_system="unisex",
        fit_preference="regular",
        body_shape="",
        measurements={},
        sizes={},
        updated_at=None,
    )


@router.get("/body", response_model=BodyProfileOut)
def get_body_profile(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(BodyProfile).filter(BodyProfile.user_id == user.id).first()
    )
    if not row:
        return _default()
    return BodyProfileOut.model_validate(row)


@router.put("/body", response_model=BodyProfileOut)
def save_body_profile(
    data: BodyProfileIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cleaned = _clean(data)
    row = (
        db.query(BodyProfile).filter(BodyProfile.user_id == user.id).first()
    )
    if not row:
        row = BodyProfile(user_id=user.id)
        db.add(row)
    for field, value in cleaned.items():
        setattr(row, field, value)
    db.commit()
    db.refresh(row)
    return BodyProfileOut.model_validate(row)
