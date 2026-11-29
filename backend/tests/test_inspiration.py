import socket

import pytest

from app.inspiration_config import (
    classify,
    detect_content_type,
    detect_kind,
    detect_subcategory,
    valid_subcategory,
)
from app.services.inspiration import normalize_url, platform_of
from app.services.safe_fetch import SafeFetchError, validate_public_url


def test_detect_kind_outfit():
    kind, both = detect_kind("今天通勤穿搭 OOTD，外套與裙的搭配")
    assert kind == "outfit"
    assert both is False


def test_detect_kind_makeup():
    kind, _ = detect_kind("眼影教學：底妝與唇彩的搭配")
    assert kind == "makeup"


def test_detect_kind_both_is_not_forced_to_one_side():
    kind, both = detect_kind("穿搭 外套 妝容 眼影")
    assert both is True
    assert kind is None


def test_subcategory_detection():
    assert detect_subcategory("outfit", "上班通勤穿搭") == "commute"
    assert detect_subcategory("outfit", "約會穿搭") == "date"
    assert detect_subcategory("makeup", "眼影教學步驟") == "tutorial"
    assert detect_subcategory("makeup", "唇釉推薦") == "review"


def test_content_type_priority():
    assert detect_content_type("化妝教學") == "tutorial"
    assert detect_content_type("日常妝容", has_video=True) == "video"
    assert detect_content_type("日常妝容") == "image_text"


def test_classify_payload():
    result = classify("通勤穿搭 OOTD")
    assert result["detected_kind"] == "outfit"
    assert result["detected_subcategory"] == "commute"
    assert result["content_type"] == "image_text"


def test_valid_subcategory():
    assert valid_subcategory("outfit", "commute")
    assert valid_subcategory("outfit", None)
    assert not valid_subcategory("outfit", "eye")
    assert not valid_subcategory("makeup", "commute")


def test_platform_detection():
    assert platform_of("https://www.xiaohongshu.com/explore/abc") == "xhs"
    assert platform_of("https://xhslink.com/abc") == "xhs"
    assert platform_of("https://www.instagram.com/p/abc") == "instagram"
    assert platform_of("https://www.threads.net/@a/post/abc") == "threads"
    assert platform_of("https://example.com/post") == "other_link"


def test_normalize_url_removes_tracking_and_fragment():
    assert (
        normalize_url(
            "https://WWW.Example.com/p/abc/?utm_source=x&igshid=y&keep=1#top"
        )
        == "https://example.com/p/abc?keep=1"
    )
    assert normalize_url("example.com/post/") == "https://example.com/post"


def test_safe_fetch_blocks_private_addresses():
    for url in (
        "http://127.0.0.1/",
        "http://10.0.0.1/",
        "http://192.168.1.1/",
        "http://169.254.169.254/latest/meta-data",
        "http://[::1]/",
    ):
        with pytest.raises(SafeFetchError):
            validate_public_url(url)


def test_safe_fetch_blocks_hostname_resolving_to_private(monkeypatch):
    def fake_getaddrinfo(host, port, type=0):
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", port))]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)
    with pytest.raises(SafeFetchError):
        validate_public_url("https://example.com")


def test_safe_fetch_allows_public_hostname(monkeypatch):
    def fake_getaddrinfo(host, port, type=0):
        return [
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", port))
        ]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)
    validate_public_url("https://example.com")


def test_safe_fetch_rejects_non_http_scheme():
    with pytest.raises(SafeFetchError):
        validate_public_url("file:///etc/passwd")
    with pytest.raises(SafeFetchError):
        validate_public_url("ftp://example.com/file")


class _FakeFetch:
    url = "https://www.xiaohongshu.com/explore/abc"
    content_type = "text/html; charset=utf-8"
    content = (
        "<html><head><title>頁面標題</title>"
        '<meta property="og:title" content="通勤穿搭 OOTD" />'
        '<meta property="og:image" content="/cover.jpg" />'
        '<meta property="og:description" content="上班族的搭配" />'
        "</head><body></body></html>"
    ).encode("utf-8")


def test_preview_parses_open_graph(monkeypatch):
    from app.services import inspiration as module

    monkeypatch.setattr(module, "safe_fetch", lambda *args, **kwargs: _FakeFetch())
    result = module.preview("https://www.xiaohongshu.com/explore/abc")
    assert result["fetched"] is True
    assert result["title"] == "通勤穿搭 OOTD"
    assert result["cover_url"] == "https://www.xiaohongshu.com/cover.jpg"
    assert result["source_type"] == "xhs"
    assert result["detected_kind"] == "outfit"
    assert result["detected_subcategory"] == "commute"


def test_preview_failure_is_not_an_error(monkeypatch):
    from app.services import inspiration as module

    def fail(*args, **kwargs):
        raise SafeFetchError("blocked")

    monkeypatch.setattr(module, "safe_fetch", fail)
    result = module.preview("https://www.instagram.com/p/abc")
    assert result["fetched"] is False
    assert result["source_type"] == "instagram"
    assert result["title"] == ""
    assert result["cover_url"] == ""
