import pytest

from app.services import ai_detect


def _fake_image() -> bytes:
    # 只放檔頭與簽章，測試不會真的解碼圖片。
    return b"\xff\xd8\xff\xe0JFIF\x00" + b"x" * 64


def test_signature_detects_generator_tag():
    data = b"JFIF" + b"Software: Midjourney v6" + b"\x00" * 32
    assert ai_detect._signatures(data) == ["Midjourney"]


def test_signature_ignores_plain_photo():
    data = b"\xff\xd8\xff\xe0JFIF" + b"Apple iPhone 15 Pro" + b"\x00" * 32
    assert ai_detect._signatures(data) == []


def test_signature_flags_c2pa_marker():
    data = b"\x89PNG" + b"trainedAlgorithmicMedia" + b"\x00" * 32
    assert "AI 生成標記（C2PA）" in ai_detect._signatures(data)


def test_metadata_hit_blocks_even_if_model_says_human(monkeypatch):
    monkeypatch.setattr(ai_detect, "_score_image", lambda data: 0.01)
    check = ai_detect.check_image(b"JFIF Midjourney")
    assert check.verdict == "ai"
    assert check.reasons == ["Midjourney"]
    assert ai_detect.should_block(check) is True


def test_high_score_is_only_advisory(monkeypatch):
    monkeypatch.setattr(ai_detect, "_score_image", lambda data: 0.91)
    check = ai_detect.check_image(_fake_image())
    assert check.verdict == "suspicious"
    assert check.score == pytest.approx(0.91)
    # 預設 metadata 模式：分數再高也不擋
    assert ai_detect.should_block(check) is False


def test_model_mode_blocks_high_score(monkeypatch):
    monkeypatch.setattr(ai_detect, "mode", lambda: "model")
    monkeypatch.setattr(ai_detect, "_score_image", lambda data: 0.91)
    check = ai_detect.check_image(_fake_image())
    assert ai_detect.should_block(check) is True


def test_model_mode_allows_low_score(monkeypatch):
    monkeypatch.setattr(ai_detect, "mode", lambda: "model")
    monkeypatch.setattr(ai_detect, "_score_image", lambda data: 0.08)
    check = ai_detect.check_image(_fake_image())
    assert check.verdict == "human"
    assert ai_detect.should_block(check) is False


def test_missing_engine_does_not_block(monkeypatch):
    monkeypatch.setattr(ai_detect, "_score_image", lambda data: None)
    check = ai_detect.check_image(_fake_image())
    assert check.verdict == "unknown"
    assert check.engine == "metadata"
    assert ai_detect.should_block(check) is False


def test_warn_mode_never_blocks(monkeypatch):
    monkeypatch.setattr(ai_detect, "mode", lambda: "warn")
    monkeypatch.setattr(ai_detect, "_score_image", lambda data: 0.99)
    check = ai_detect.check_image(_fake_image())
    assert check.verdict == "suspicious"
    assert ai_detect.should_block(check) is False


def test_off_mode_skips_everything(monkeypatch):
    monkeypatch.setattr(ai_detect, "mode", lambda: "off")
    monkeypatch.setattr(ai_detect, "_score_image", lambda data: 0.99)
    check = ai_detect.check_image(b"JFIF Midjourney")
    assert check.verdict == "human"
    assert check.engine == "disabled"


def test_block_message_includes_score(monkeypatch):
    monkeypatch.setattr(ai_detect, "mode", lambda: "model")
    monkeypatch.setattr(ai_detect, "_score_image", lambda data: 0.87)
    check = ai_detect.check_image(_fake_image())
    message = ai_detect.block_message(check, "圖片")
    assert "87%" in message
    assert "AI" in message


def test_block_message_prefers_metadata_reason(monkeypatch):
    monkeypatch.setattr(ai_detect, "_score_image", lambda data: None)
    check = ai_detect.check_image(b"JFIF ComfyUI")
    message = ai_detect.block_message(check, "影片")
    assert "ComfyUI" in message
    assert "影片" in message
