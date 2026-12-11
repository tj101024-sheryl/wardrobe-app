"""AI 生成內容偵測：上傳的圖片／影片必須是真人拍攝。

兩層判斷：

1. 中介資料：檔案裡是否帶有生成工具簽章（Midjourney、DALL·E、Stable Diffusion、
   ComfyUI、Firefly…）。命中就直接擋，因為這是工具自己寫進去的，不會誤判。
2. 影像模型：HuggingFace 的影像分類模型算「AI 生成」機率，只作為參考分數。
   實測這類免費模型會把真實照片判成 0.95 以上，所以預設不拿來擋人。

環境變數（見 config.py）：

- ``AI_DETECT_MODE``：
  - ``metadata``（預設）只擋有 AI 生成標記的檔案，零誤判
  - ``model`` 連模型分數超過門檻也擋（誤判率高，不建議）
  - ``warn`` 只記錄不擋
  - ``off`` 完全不檢查
- ``AI_DETECT_THRESHOLD``：0～1，預設 0.65
- ``AI_DETECT_MODEL``：HuggingFace 模型名稱
- ``AI_DETECT_VIDEO_FRAMES``：影片抽幀數，預設 6

若沒安裝 ``torch``／``transformers``，只會做中介資料檢查，不會擋下正常照片。
"""

from __future__ import annotations

import io
import logging
import re
import subprocess
import tempfile
import threading
from dataclasses import dataclass, field
from pathlib import Path

from ..config import (
    AI_DETECT_MODEL,
    AI_DETECT_THRESHOLD,
    AI_DETECT_VIDEO_FRAMES,
)

logger = logging.getLogger(__name__)

# 生成工具會留在檔案裡的簽章（不分大小寫）。
GENERATOR_SIGNATURES: tuple[tuple[str, str], ...] = (
    ("midjourney", "Midjourney"),
    ("dall-e", "DALL·E"),
    ("dall·e", "DALL·E"),
    ("openai", "OpenAI 影像工具"),
    ("stable diffusion", "Stable Diffusion"),
    ("stablediffusion", "Stable Diffusion"),
    ("automatic1111", "Stable Diffusion WebUI"),
    ("comfyui", "ComfyUI"),
    ("invokeai", "InvokeAI"),
    ("novelai", "NovelAI"),
    ("adobe firefly", "Adobe Firefly"),
    ("firefly", "Adobe Firefly"),
    ("black forest labs", "FLUX"),
    ("flux.1", "FLUX"),
    ("leonardo.ai", "Leonardo.Ai"),
    ("nightcafe", "NightCafe"),
    ("bing image creator", "Bing Image Creator"),
    ("trainedalgorithmicmedia", "AI 生成標記（C2PA）"),
)

# 模型輸出中代表「真人拍攝」的標籤；其餘都算 AI。
HUMAN_LABELS = {"human", "real", "authentic", "photo"}

_SCAN_BYTES = 512 * 1024

_model_lock = threading.Lock()
_infer_lock = threading.Lock()
_pipeline = None
_model_failed = False


@dataclass
class AiCheck:
    """一次偵測的結果。"""

    verdict: str = "unknown"  # human / ai / unknown
    score: float = 0.0  # AI 機率 0～1
    reasons: list[str] = field(default_factory=list)
    frames: int = 1
    engine: str = "metadata"

    def as_dict(self) -> dict:
        return {
            "verdict": self.verdict,
            "score": round(self.score, 4),
            "reasons": self.reasons,
            "frames": self.frames,
            "engine": self.engine,
        }


def mode() -> str:
    from ..config import AI_DETECT_MODE

    return AI_DETECT_MODE


def enabled() -> bool:
    return mode() != "off"


def should_block(check: AiCheck) -> bool:
    """依模式決定要不要擋。

    - ``metadata``（預設）：只擋檔案本身帶 AI 生成標記的，零誤判。
    - ``model``：連模型分數超過門檻也擋（實測誤判率高，不建議）。
    - ``warn``／``off``：不擋。
    """
    current = mode()
    if current == "metadata":
        return check.verdict == "ai"
    if current == "model":
        return check.verdict in {"ai", "suspicious"}
    return False


def block_message(check: AiCheck, kind: str = "圖片") -> str:
    if check.reasons:
        return (
            f"這{'張' if kind == '圖片' else '段'}影像帶有 AI 生成標記"
            f"（{check.reasons[0]}），請上傳你自己拍攝的{kind}。"
        )
    percent = round(check.score * 100)
    return (
        f"這{'張' if kind == '圖片' else '段'}影像疑似 AI 生成"
        f"（AI 機率 {percent}%），請上傳你自己拍攝的{kind}。"
    )


def _signatures(data: bytes) -> list[str]:
    """從檔頭找生成工具簽章。"""
    head = data[:_SCAN_BYTES]
    lowered = head.lower()
    found: list[str] = []
    for token, label in GENERATOR_SIGNATURES:
        if token.encode("utf-8") in lowered and label not in found:
            found.append(label)
    return found


def _get_pipeline():
    """延遲載入模型；載入失敗只記錄一次，之後不再重試。"""
    global _pipeline, _model_failed
    if _pipeline is not None or _model_failed:
        return _pipeline
    with _model_lock:
        if _pipeline is not None or _model_failed:
            return _pipeline
        try:
            from transformers import pipeline

            logger.info("載入 AI 偵測模型：%s", AI_DETECT_MODEL)
            _pipeline = pipeline(
                "image-classification", model=AI_DETECT_MODEL, device=-1
            )
            logger.info("AI 偵測模型載入完成")
        except Exception as exc:  # 沒裝 torch／沒網路時走這裡
            _model_failed = True
            logger.warning("AI 偵測模型無法載入（%s），只做中介資料檢查", exc)
        return _pipeline


def warmup() -> None:
    """啟動時先載入模型，避免第一次上傳卡住。"""
    if enabled():
        _get_pipeline()


def warmup_async() -> None:
    """在背景執行緒預熱，不拖慢啟動。"""
    if not enabled():
        return
    threading.Thread(target=warmup, name="ai-detect-warmup", daemon=True).start()


def _score_image(data: bytes) -> float | None:
    pipe = _get_pipeline()
    if pipe is None:
        return None
    try:
        from PIL import Image

        image = Image.open(io.BytesIO(data))
        image.load()
        image = image.convert("RGB")
    except Exception:
        return None
    try:
        with _infer_lock:
            results = pipe(image, top_k=None)
    except Exception as exc:
        logger.warning("AI 偵測推論失敗：%s", exc)
        return None

    ai_score = 0.0
    matched = False
    for row in results or []:
        label = str(row.get("label", "")).strip().lower()
        if label in HUMAN_LABELS:
            continue
        ai_score += float(row.get("score", 0.0))
        matched = True
    if not matched:
        return None
    return min(ai_score, 1.0)


def _combine(score: float | None, reasons: list[str], frames: int) -> AiCheck:
    engine = "metadata+model" if score is not None else "metadata"
    if reasons:
        return AiCheck(
            verdict="ai",
            score=max(score or 0.0, 0.99),
            reasons=reasons,
            frames=frames,
            engine=engine,
        )
    if score is None:
        return AiCheck(verdict="unknown", frames=frames, engine=engine)
    # 模型分數只當參考：實測真實照片也常拿到 0.95 以上，不能直接擋。
    verdict = "suspicious" if score >= AI_DETECT_THRESHOLD else "human"
    return AiCheck(verdict=verdict, score=score, frames=frames, engine=engine)


def check_image(data: bytes) -> AiCheck:
    """檢查單張圖片。"""
    if not enabled():
        return AiCheck(verdict="human", engine="disabled")
    reasons = _signatures(data)
    score = _score_image(data)
    return _combine(score, reasons, 1)


def _ffmpeg_exe() -> str | None:
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def _duration(path: Path) -> float:
    exe = _ffmpeg_exe()
    if not exe:
        return 0.0
    try:
        proc = subprocess.run(
            [exe, "-hide_banner", "-i", str(path)],
            capture_output=True,
            text=True,
            errors="ignore",
            timeout=60,
        )
    except Exception:
        return 0.0
    match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", proc.stderr or "")
    if not match:
        return 0.0
    hours, minutes, seconds = match.groups()
    return int(hours) * 3600 + int(minutes) * 60 + float(seconds)


def _sample_frames(path: Path, count: int) -> list[bytes]:
    """用 ffmpeg 平均抽幀，回傳 JPEG bytes。"""
    exe = _ffmpeg_exe()
    if not exe:
        return []
    duration = _duration(path)
    if duration > 1:
        interval = max(duration / count, 0.4)
        vf = f"fps=1/{interval:.4f},scale=448:-2"
    else:
        vf = "fps=1,scale=448:-2"

    with tempfile.TemporaryDirectory() as tmp:
        target = Path(tmp) / "frame_%02d.jpg"
        try:
            subprocess.run(
                [
                    exe,
                    "-y",
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-i",
                    str(path),
                    "-vf",
                    vf,
                    "-frames:v",
                    str(count),
                    "-q:v",
                    "3",
                    str(target),
                ],
                capture_output=True,
                timeout=180,
            )
        except Exception as exc:
            logger.warning("影片抽幀失敗：%s", exc)
            return []
        return [p.read_bytes() for p in sorted(Path(tmp).glob("frame_*.jpg"))]


def check_video(path: Path) -> AiCheck:
    """檢查影片：先看檔頭有沒有生成工具簽章，再抽幀判斷。"""
    if not enabled():
        return AiCheck(verdict="human", engine="disabled")

    # 影片檔頭（MP4 metadata 常放在最前面）先做一次簽章比對，成本很低。
    reasons: list[str] = []
    try:
        with path.open("rb") as handle:
            reasons = _signatures(handle.read(_SCAN_BYTES))
    except OSError:
        reasons = []

    if not _ffmpeg_exe():
        logger.warning("找不到 ffmpeg（imageio-ffmpeg），略過影片抽幀檢查")
        return _combine(None, reasons, 1)

    frames = _sample_frames(path, max(1, AI_DETECT_VIDEO_FRAMES))
    if not frames:
        return _combine(None, reasons, 1)

    best_score: float | None = None
    for data in frames:
        for label in _signatures(data):
            if label not in reasons:
                reasons.append(label)
        score = _score_image(data)
        if score is not None and (best_score is None or score > best_score):
            best_score = score
    return _combine(best_score, reasons, len(frames))
