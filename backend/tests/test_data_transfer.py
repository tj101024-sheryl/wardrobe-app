import io
import os
import zipfile
from pathlib import Path

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.models import Base, Item, Outfit, OutfitItem, User
from app.services import data_transfer

os.environ.setdefault("SECRET_KEY", "test-secret-key-for-pytest-only-0123456789abcdef")

PNG = (
    b"\x89PNG\r\n\x1a\n" + b"\x00" * 40
)  # 內容不重要，匯入只看位元組與名稱


@pytest.fixture()
def env(tmp_path: Path):
    db_path = tmp_path / "test.db"
    engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine)
    db = Session()

    uploads = tmp_path / "uploads"
    cutouts = tmp_path / "cutouts"
    shares = tmp_path / "shares"
    for folder in (uploads, cutouts, shares):
        folder.mkdir(parents=True, exist_ok=True)

    source = User(email="a@example.com", username="a", password_hash="x")
    target = User(email="b@example.com", username="b", password_hash="x")
    db.add_all([source, target])
    db.commit()
    db.refresh(source)
    db.refresh(target)

    yield db, source, target, uploads, cutouts, shares, db_path
    db.close()


def _add_item(db, user, uploads: Path, name: str, payload: bytes) -> Item:
    filename = f"{name.replace(' ', '_')}.png"
    (uploads / filename).write_bytes(payload)
    item = Item(user_id=user.id, name=name, item_type="clothes", image_path=filename)
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


def test_export_and_import_moves_data_and_files(env):
    db, source, target, uploads, cutouts, shares, db_path = env
    item = _add_item(db, source, uploads, "白T", PNG)

    outfit = Outfit(user_id=source.id, title="週一", date="2026-12-01")
    db.add(outfit)
    db.commit()
    db.refresh(outfit)
    db.add(OutfitItem(outfit_id=outfit.id, item_id=item.id))
    db.commit()

    blob = data_transfer.export_zip(
        db, source, upload_dir=uploads, cutout_dir=cutouts, share_dir=shares
    )

    preview = data_transfer.import_zip(
        db,
        target,
        blob,
        dry_run=True,
        upload_dir=uploads,
        cutout_dir=cutouts,
        db_path=db_path,
    )
    assert preview["added"]["items"] == 1
    assert preview["added"]["outfits"] == 1
    # dry-run 不能寫入
    assert db.query(Item).filter(Item.user_id == target.id).count() == 0

    result = data_transfer.import_zip(
        db,
        target,
        blob,
        upload_dir=uploads,
        cutout_dir=cutouts,
        db_path=db_path,
    )
    assert result["added"]["items"] == 1
    assert result["added"]["outfits"] == 1
    assert result["backup"]

    imported = db.query(Item).filter(Item.user_id == target.id).one()
    assert imported.id != item.id
    assert imported.name == "白T"
    assert (uploads / imported.image_path).exists()

    imported_outfit = db.query(Outfit).filter(Outfit.user_id == target.id).one()
    link = (
        db.query(OutfitItem)
        .filter(OutfitItem.outfit_id == imported_outfit.id)
        .one()
    )
    assert link.item_id == imported.id


def test_import_twice_is_idempotent(env):
    db, source, target, uploads, cutouts, shares, db_path = env
    _add_item(db, source, uploads, "黑褲", PNG + b"1")

    blob = data_transfer.export_zip(
        db, source, upload_dir=uploads, cutout_dir=cutouts, share_dir=shares
    )
    first = data_transfer.import_zip(
        db, target, blob, upload_dir=uploads, cutout_dir=cutouts, db_path=db_path
    )
    second = data_transfer.import_zip(
        db, target, blob, upload_dir=uploads, cutout_dir=cutouts, db_path=db_path
    )

    assert first["added"]["items"] == 1
    assert second["added"]["items"] == 0
    assert second["skipped"]["duplicates"] == 1
    assert db.query(Item).filter(Item.user_id == target.id).count() == 1


def test_import_does_not_touch_other_users(env):
    db, source, target, uploads, cutouts, shares, db_path = env
    _add_item(db, source, uploads, "來源衣", PNG + b"a")
    _add_item(db, target, uploads, "自己的衣服", PNG + b"b")

    blob = data_transfer.export_zip(
        db, source, upload_dir=uploads, cutout_dir=cutouts, share_dir=shares
    )
    data_transfer.import_zip(
        db, target, blob, upload_dir=uploads, cutout_dir=cutouts, db_path=db_path
    )

    names = {
        row.name
        for row in db.query(Item).filter(Item.user_id == target.id).all()
    }
    assert names == {"自己的衣服", "來源衣"}
    # 來源帳號完全沒變
    assert db.query(Item).filter(Item.user_id == source.id).count() == 1


def test_bad_zip_raises(env):
    db, source, target, uploads, cutouts, shares, db_path = env
    with pytest.raises(ValueError):
        data_transfer.import_zip(
            db,
            target,
            b"not a zip",
            upload_dir=uploads,
            cutout_dir=cutouts,
            db_path=db_path,
        )


def test_missing_image_in_zip_is_skipped(env):
    db, source, target, uploads, cutouts, shares, db_path = env
    _add_item(db, source, uploads, "缺圖衣", PNG + b"c")

    blob = data_transfer.export_zip(
        db, source, upload_dir=uploads, cutout_dir=cutouts, share_dir=shares
    )

    # 把圖片從 zip 拿掉
    buffer = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(blob)) as source_zip:
        with zipfile.ZipFile(buffer, "w") as target_zip:
            for entry in source_zip.namelist():
                if entry.startswith("files/"):
                    continue
                target_zip.writestr(entry, source_zip.read(entry))
    buffer.seek(0)

    result = data_transfer.import_zip(
        db,
        target,
        buffer.read(),
        upload_dir=uploads,
        cutout_dir=cutouts,
        db_path=db_path,
    )
    assert result["added"]["items"] == 0
    assert result["skipped"]["items"] == 1

def test_outfit_is_skipped_when_all_its_items_are_skipped(env):
    """穿搭引用的單品全部缺圖 → 不要留下空穿搭。"""
    db, source, target, uploads, cutouts, shares, db_path = env
    item = _add_item(db, source, uploads, "有圖衣", PNG + b"d")
    outfit = Outfit(user_id=source.id, title="約會", date="2026-12-02")
    db.add(outfit)
    db.commit()
    db.refresh(outfit)
    db.add(OutfitItem(outfit_id=outfit.id, item_id=item.id))
    db.commit()

    blob = data_transfer.export_zip(
        db, source, upload_dir=uploads, cutout_dir=cutouts, share_dir=shares
    )

    # 移除所有圖片檔
    buffer = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(blob)) as source_zip:
        with zipfile.ZipFile(buffer, "w") as target_zip:
            for entry in source_zip.namelist():
                if entry.startswith("files/"):
                    continue
                target_zip.writestr(entry, source_zip.read(entry))
    buffer.seek(0)

    preview = data_transfer.import_zip(
        db,
        target,
        buffer.getvalue(),
        dry_run=True,
        upload_dir=uploads,
        cutout_dir=cutouts,
        db_path=db_path,
    )
    assert preview["added"]["items"] == 0
    assert preview["added"]["outfits"] == 0
    assert preview["skipped"]["empty_outfits"] == 1

    result = data_transfer.import_zip(
        db,
        target,
        buffer.getvalue(),
        upload_dir=uploads,
        cutout_dir=cutouts,
        db_path=db_path,
    )
    assert result["added"]["outfits"] == 0
    assert result["skipped"]["empty_outfits"] == 1
    assert db.query(Outfit).filter(Outfit.user_id == target.id).count() == 0
