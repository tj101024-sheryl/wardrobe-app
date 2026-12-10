from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import BodyProfile, ThermalProfile, User, WearSample
from ..schemas import (
    BodyProfileIn,
    BodyProfileOut,
    ThermalProfileIn,
    ThermalProfileOut,
    ThermalSampleOut,
)
from ..services.thermal import combined_offset, learned_offset
from ..taxonomy import AUDIENCE_IDS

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
        "body_type": (data.body_type or "").strip()[:20],
        "audiences": [
            value
            for value in dict.fromkeys(data.audiences or [])
            if value in AUDIENCE_IDS
        ],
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
        body_type="",
        audiences=[],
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


THERMAL_PRESETS = {
    "very_cold",
    "cold",
    "normal",
    "hot",
    "very_hot",
    "custom",
}


def _clean_thermal(data: ThermalProfileIn) -> dict:
    offset = float(data.offset_c or 0)
    offset = round(min(8.0, max(-8.0, offset)), 1)
    return {
        "offset_c": offset,
        "preset": data.preset if data.preset in THERMAL_PRESETS else "custom",
        "enabled": bool(data.enabled),
        "learn_from_history": bool(data.learn_from_history),
        "calibration": data.calibration or {},
    }


def _thermal_out(db: Session, user: User, row: ThermalProfile | None) -> ThermalProfileOut:
    sample_rows = (
        db.query(WearSample)
        .filter(WearSample.user_id == user.id)
        .order_by(WearSample.date.desc(), WearSample.id.desc())
        .limit(60)
        .all()
    )
    sample_count = (
        db.query(WearSample).filter(WearSample.user_id == user.id).count()
    )
    learned = learned_offset(sample_rows)
    manual = float(row.offset_c or 0) if row else 0.0
    enabled = bool(row.enabled) if row else True
    learn_enabled = bool(row.learn_from_history) if row else True
    effective = combined_offset(
        manual, learned, learn_enabled, sample_count
    )
    return ThermalProfileOut(
        offset_c=manual,
        preset=row.preset if row else "normal",
        enabled=enabled,
        learn_from_history=learn_enabled,
        calibration=(row.calibration if row else {}) or {},
        learned_offset_c=learned,
        effective_offset_c=effective,
        sample_count=sample_count,
        minimum_samples=3,
        samples=[
            ThermalSampleOut.model_validate(sample)
            for sample in sample_rows[:8]
        ],
        updated_at=row.updated_at if row else None,
    )


@router.get("/thermal", response_model=ThermalProfileOut)
def get_thermal_profile(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(ThermalProfile)
        .filter(ThermalProfile.user_id == user.id)
        .first()
    )
    return _thermal_out(db, user, row)


@router.put("/thermal", response_model=ThermalProfileOut)
def save_thermal_profile(
    data: ThermalProfileIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cleaned = _clean_thermal(data)
    row = (
        db.query(ThermalProfile)
        .filter(ThermalProfile.user_id == user.id)
        .first()
    )
    if not row:
        row = ThermalProfile(user_id=user.id)
        db.add(row)
    for field, value in cleaned.items():
        setattr(row, field, value)
    db.commit()
    db.refresh(row)
    return _thermal_out(db, user, row)
