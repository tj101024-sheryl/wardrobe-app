import io
from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import config
from app.auth import ALGORITHM, SECRET_KEY
from app.database import get_db
from app.main import app
from app.models import Base, Item, User
from app.services import guest as guest_service


@pytest.fixture()
def env(tmp_path: Path):
    db_path = tmp_path / "guests.db"
    engine = create_engine(
        f"sqlite:///{db_path}", connect_args={"check_same_thread": False}
    )
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine)

    def override():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override
    client = TestClient(app)
    yield client, Session, tmp_path
    app.dependency_overrides.clear()


def _headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_each_anonymous_call_creates_new_account(env):
    client, _, _ = env
    a = client.post("/api/auth/anonymous")
    b = client.post("/api/auth/anonymous")
    assert a.status_code == 200 and b.status_code == 200

    me_a = client.get("/api/auth/me", headers=_headers(a.json()["access_token"]))
    me_b = client.get("/api/auth/me", headers=_headers(b.json()["access_token"]))
    assert me_a.status_code == 200 and me_b.status_code == 200
    assert me_a.json()["id"] != me_b.json()["id"]
    assert me_a.json()["is_guest"] is True
    assert me_b.json()["is_guest"] is True


def test_guest_token_expires_in_three_days(env):
    client, _, _ = env
    token = client.post("/api/auth/anonymous").json()["access_token"]
    payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    exp = datetime.fromtimestamp(payload["exp"], tz=timezone.utc)
    delta = exp - datetime.now(timezone.utc)
    assert timedelta(days=2, hours=23) < delta <= timedelta(days=3, minutes=1)


def test_guest_cannot_read_other_accounts_item(env):
    client, Session, _ = env
    db = Session()
    owner = User(email="owner@example.com", username="owner", password_hash="x")
    db.add(owner)
    db.commit()
    db.refresh(owner)
    item = Item(user_id=owner.id, name="別人的衣服", image_path="x.png")
    db.add(item)
    db.commit()
    item_id = item.id
    db.close()

    token = client.post("/api/auth/anonymous").json()["access_token"]
    res = client.get(f"/api/items/{item_id}", headers=_headers(token))
    assert res.status_code == 404


def test_guest_cap_returns_503(env, monkeypatch):
    client, _, _ = env
    monkeypatch.setattr(config, "GUEST_MAX_ACTIVE", 1)
    assert client.post("/api/auth/anonymous").status_code == 200
    res = client.post("/api/auth/anonymous")
    assert res.status_code == 503
    assert "人數已滿" in res.json()["detail"]


def test_guest_cannot_export_or_import(env):
    client, _, _ = env
    token = client.post("/api/auth/anonymous").json()["access_token"]
    assert client.get("/api/data/export", headers=_headers(token)).status_code == 403
    res = client.post(
        "/api/data/import",
        headers=_headers(token),
        files={"file": ("a.zip", io.BytesIO(b"x"), "application/zip")},
    )
    assert res.status_code == 403


def test_guest_cannot_share(env):
    client, Session, _ = env
    token = client.post("/api/auth/anonymous").json()["access_token"]
    me = client.get("/api/auth/me", headers=_headers(token)).json()
    db = Session()
    from app.models import Outfit

    outfit = Outfit(user_id=me["id"], title="訪客穿搭", date="2026-12-14")
    db.add(outfit)
    db.commit()
    outfit_id = outfit.id
    db.close()

    res = client.get(
        f"/api/outfits/{outfit_id}/share-text", headers=_headers(token)
    )
    assert res.status_code == 403


def test_cleanup_deletes_expired_guests_and_images(env):
    client, Session, tmp_path = env
    uploads = tmp_path / "uploads"
    cutouts = tmp_path / "cutouts"
    shares = tmp_path / "shares"
    for folder in (uploads, cutouts, shares):
        folder.mkdir(exist_ok=True)

    db = Session()
    now = datetime(2026, 12, 14, 12, 0, 0)
    old_guest = User(
        email="guest_old@guest.local",
        username="guest_old",
        password_hash="x",
        is_guest=True,
        created_at=now - timedelta(hours=25),
    )
    fresh_guest = User(
        email="guest_new@guest.local",
        username="guest_new",
        password_hash="x",
        is_guest=True,
        created_at=now - timedelta(hours=1),
    )
    normal_old = User(
        email="normal@example.com",
        username="normal",
        password_hash="x",
        is_guest=False,
        created_at=now - timedelta(days=30),
    )
    db.add_all([old_guest, fresh_guest, normal_old])
    db.commit()
    for user in (old_guest, fresh_guest, normal_old):
        db.refresh(user)
    old_id, fresh_id, normal_id = old_guest.id, fresh_guest.id, normal_old.id

    old_file = uploads / "old.png"
    old_file.write_bytes(b"old")
    fresh_file = uploads / "fresh.png"
    fresh_file.write_bytes(b"fresh")
    db.add(Item(user_id=old_id, name="舊訪客衣", image_path="old.png"))
    db.add(Item(user_id=fresh_id, name="新訪客衣", image_path="fresh.png"))
    db.commit()

    result = guest_service.cleanup_guests(
        db,
        upload_dir=uploads,
        cutout_dir=cutouts,
        share_dir=shares,
        ttl_hours=24,
        now=now,
    )
    db.commit()

    assert result["guests"] == 1
    assert result["files"] == 1
    assert not old_file.exists()
    assert fresh_file.exists()
    assert db.get(User, old_id) is None
    assert db.get(User, fresh_id) is not None
    assert db.get(User, normal_id) is not None
    db.close()
