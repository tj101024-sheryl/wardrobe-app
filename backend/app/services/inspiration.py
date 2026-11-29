"""靈感庫：平台辨識、Open Graph 預覽、封面副本。"""

from __future__ import annotations

import mimetypes
import shutil
import uuid
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urljoin, urlparse, urlunparse

from bs4 import BeautifulSoup

from ..config import INSPIRATION_DIR, SAFE_IMAGE_MAX_BYTES, UPLOAD_DIR
from ..inspiration_config import classify
from .safe_fetch import safe_fetch

TRACKING_PARAMS = {
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "fbclid",
    "gclid",
    "igshid",
    "share_source",
    "share_medium",
    "share_plat",
    "share_session_id",
    "share_tag",
    "timestamp",
    "xsec_token",
    "xsec_source",
}

IMAGE_EXT = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}


def normalize_url(url: str) -> str:
    raw = (url or "").strip()
    if not raw:
        return ""
    parsed = urlparse(raw)
    if not parsed.scheme:
        parsed = urlparse(f"https://{raw}")
    scheme = parsed.scheme.lower()
    host = (parsed.hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    port = parsed.port
    netloc = host
    if port and not (
        (scheme == "http" and port == 80)
        or (scheme == "https" and port == 443)
    ):
        netloc = f"{host}:{port}"
    query = [
        (key, value)
        for key, value in parse_qsl(parsed.query, keep_blank_values=True)
        if key.lower() not in TRACKING_PARAMS
        and not key.lower().startswith("utm_")
    ]
    path = parsed.path.rstrip("/") or "/"
    return urlunparse((scheme, netloc, path, "", urlencode(query), ""))


def platform_of(url: str) -> str:
    host = (urlparse(url).hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    if host in {"xhslink.com"} or host.endswith("xiaohongshu.com"):
        return "xhs"
    if host in {"instagram.com"} or host.endswith(".instagram.com"):
        return "instagram"
    if host in {"threads.net", "threads.com"} or host.endswith(
        (".threads.net", ".threads.com")
    ):
        return "threads"
    return "other_link"


def _meta(soup: BeautifulSoup, *names: str) -> str:
    for name in names:
        tag = soup.find("meta", attrs={"property": name}) or soup.find(
            "meta", attrs={"name": name}
        )
        if tag and tag.get("content"):
            return str(tag.get("content")).strip()
    return ""


def preview(url: str) -> dict[str, object]:
    normalized = normalize_url(url)
    source_type = platform_of(normalized)
    base: dict[str, object] = {
        "url": normalized,
        "resolved_url": normalized,
        "source_type": source_type,
        "title": "",
        "cover_url": "",
        "content_type": "image_text",
        "detected_kind": None,
        "detected_subcategory": None,
        "also_kind": False,
        "fetched": False,
    }

    try:
        result = safe_fetch(
            normalized,
            headers={
                "Accept": "text/html,application/xhtml+xml",
                "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8",
            },
        )
    except Exception:
        # 平台常擋外部讀取；抓不到不是錯誤，讓使用者手動補。
        return base

    soup = BeautifulSoup(result.content, "html.parser")
    title = _meta(soup, "og:title", "twitter:title")
    if not title and soup.title and soup.title.string:
        title = soup.title.string.strip()
    image = _meta(soup, "og:image", "twitter:image", "og:image:url")
    video = _meta(soup, "og:video", "og:video:url", "twitter:player")
    if not video:
        video_tag = soup.find("video")
        if video_tag and video_tag.get("src"):
            video = str(video_tag.get("src"))
    description = _meta(soup, "og:description", "description")
    text = " ".join(value for value in (title, description) if value)
    detection = classify(text, has_video=bool(video))

    base.update(
        {
            "resolved_url": normalize_url(result.url or normalized),
            "title": title[:500],
            "cover_url": urljoin(result.url, image) if image else "",
            "content_type": detection["content_type"],
            "detected_kind": detection["detected_kind"],
            "detected_subcategory": detection["detected_subcategory"],
            "also_kind": detection["also_kind"],
            "fetched": True,
        }
    )
    return base


def cover_filename(token: str) -> str | None:
    name = Path(token or "").name
    if not name or name != token:
        return None
    if Path(name).suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp", ".gif"}:
        return None
    return name


def save_upload(content: bytes, content_type: str, filename: str = "") -> str:
    suffix = Path(filename or "").suffix.lower()
    if suffix not in {".jpg", ".jpeg", ".png", ".webp", ".gif"}:
        suffix = IMAGE_EXT.get((content_type or "").split(";")[0].lower(), ".jpg")
    name = f"{uuid.uuid4().hex}{suffix}"
    (INSPIRATION_DIR / name).write_bytes(content)
    return name


def download_cover(url: str) -> str | None:
    if not url:
        return None
    try:
        result = safe_fetch(url, max_bytes=SAFE_IMAGE_MAX_BYTES)
    except Exception:
        return None
    content_type = (result.content_type or "").split(";")[0].lower()
    if not content_type.startswith("image/"):
        return None
    suffix = IMAGE_EXT.get(content_type)
    if not suffix:
        suffix = Path(urlparse(result.url).path).suffix.lower()
    if suffix not in {".jpg", ".jpeg", ".png", ".webp", ".gif"}:
        suffix = ".jpg"
    name = f"{uuid.uuid4().hex}{suffix}"
    (INSPIRATION_DIR / name).write_bytes(result.content)
    return name


def copy_feed_cover(relative_path: str | None) -> str | None:
    if not relative_path:
        return None
    source = UPLOAD_DIR / Path(relative_path).name
    if not source.exists():
        return None
    suffix = source.suffix.lower() or ".jpg"
    name = f"{uuid.uuid4().hex}{suffix}"
    shutil.copyfile(source, INSPIRATION_DIR / name)
    return name


def media_type_for(name: str) -> str:
    return mimetypes.guess_type(name)[0] or "application/octet-stream"


def delete_cover(name: str | None) -> None:
    if not name:
        return
    path = INSPIRATION_DIR / Path(name).name
    if path.exists():
        path.unlink()
