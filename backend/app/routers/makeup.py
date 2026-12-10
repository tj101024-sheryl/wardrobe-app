from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_user
from ..database import get_db
from ..models import Item, MakeupRecipe, MakeupRecipeItem, User
from ..schemas import (
    MakeupRecipeIn,
    MakeupRecipeOut,
    MakeupRecipeUpdate,
    OutfitOut,
)
from .items import item_to_out
from .outfits import (
    _photo_url,
    _to_out,
    _today,
    ensure_record,
    merge_record_products,
)

router = APIRouter(prefix="/makeup", tags=["makeup"])

PRODUCT_TYPES = {"makeup", "skincare"}


def _owned_recipe(db: Session, user: User, recipe_id: int) -> MakeupRecipe:
    recipe = (
        db.query(MakeupRecipe)
        .options(
            joinedload(MakeupRecipe.items).joinedload(MakeupRecipeItem.item)
        )
        .filter(
            MakeupRecipe.id == recipe_id,
            MakeupRecipe.user_id == user.id,
        )
        .first()
    )
    if not recipe:
        raise HTTPException(404, "找不到配方")
    return recipe


def _out(recipe: MakeupRecipe) -> MakeupRecipeOut:
    return MakeupRecipeOut(
        id=recipe.id,
        name=recipe.name,
        cover_url=_photo_url(recipe.cover_path),
        created_at=recipe.created_at,
        updated_at=recipe.updated_at,
        items=[
            item_to_out(row.item)
            for row in recipe.items
            if row.item is not None
        ],
    )


def _products(db: Session, user: User, ids: list[int]) -> list[Item]:
    result: list[Item] = []
    seen: set[int] = set()
    for item_id in ids or []:
        if item_id in seen:
            continue
        seen.add(item_id)
        item = db.get(Item, item_id)
        if (
            item
            and item.user_id == user.id
            and item.item_type in PRODUCT_TYPES
        ):
            result.append(item)
    return result


def _sync_items(
    db: Session, recipe: MakeupRecipe, items: list[Item]
) -> None:
    for old in list(recipe.items):
        db.delete(old)
    db.flush()
    for position, item in enumerate(items):
        db.add(
            MakeupRecipeItem(
                recipe_id=recipe.id,
                item_id=item.id,
                position=position,
            )
        )
    db.flush()


@router.get("/recipes", response_model=list[MakeupRecipeOut])
def list_recipes(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(MakeupRecipe)
        .options(
            joinedload(MakeupRecipe.items).joinedload(MakeupRecipeItem.item)
        )
        .filter(MakeupRecipe.user_id == user.id)
        .order_by(MakeupRecipe.updated_at.desc(), MakeupRecipe.id.desc())
        .all()
    )
    return [_out(row) for row in rows]


@router.post("/recipes", response_model=MakeupRecipeOut)
def create_recipe(
    data: MakeupRecipeIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    name = data.name.strip()
    if not name:
        raise HTTPException(400, "配方名稱不能是空的")
    recipe = MakeupRecipe(
        user_id=user.id,
        name=name,
        cover_path=(data.cover_path or "").strip() or None,
    )
    db.add(recipe)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(400, "已經有同名配方")
    _sync_items(db, recipe, _products(db, user, data.product_ids))
    db.commit()
    return _out(_owned_recipe(db, user, recipe.id))


@router.patch("/recipes/{recipe_id}", response_model=MakeupRecipeOut)
def update_recipe(
    recipe_id: int,
    data: MakeupRecipeUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    recipe = _owned_recipe(db, user, recipe_id)
    if data.name is not None:
        name = data.name.strip()
        if not name:
            raise HTTPException(400, "配方名稱不能是空的")
        recipe.name = name
    if data.cover_path is not None:
        recipe.cover_path = data.cover_path.strip() or None
    if data.product_ids is not None:
        _sync_items(db, recipe, _products(db, user, data.product_ids))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(400, "已經有同名配方")
    return _out(_owned_recipe(db, user, recipe.id))


@router.delete("/recipes/{recipe_id}")
def delete_recipe(
    recipe_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    recipe = _owned_recipe(db, user, recipe_id)
    db.delete(recipe)
    db.commit()
    return {"ok": True}


@router.post("/recipes/{recipe_id}/apply", response_model=OutfitOut)
def apply_recipe(
    recipe_id: int,
    date: str = Query(default=""),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    recipe = _owned_recipe(db, user, recipe_id)
    day = date or _today()
    try:
        from datetime import datetime

        day = datetime.strptime(day, "%Y-%m-%d").date().isoformat()
    except (ValueError, TypeError):
        raise HTTPException(400, "日期格式應為 YYYY-MM-DD")
    record = ensure_record(db, user, day)
    merge_record_products(
        db,
        user,
        record,
        [row.item_id for row in recipe.items if row.item],
    )
    db.commit()
    from .outfits import _owned

    return _to_out(_owned(db, user, record.id), user)
