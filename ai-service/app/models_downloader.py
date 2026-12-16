import urllib.request
from pathlib import Path
from typing import Tuple

from app.config import MODELS_DIR, SFACE_FILENAME, SFACE_URL, YUNET_FILENAME, YUNET_URL


def ensure_models() -> Tuple[Path, Path]:
    """Download official Apache-2.0 OpenCV Zoo YuNet & SFace ONNX models if not present."""
    yunet_path = MODELS_DIR / YUNET_FILENAME
    sface_path = MODELS_DIR / SFACE_FILENAME

    if not yunet_path.exists() or yunet_path.stat().st_size < 100_000:
        urllib.request.urlretrieve(YUNET_URL, str(yunet_path))

    if not sface_path.exists() or sface_path.stat().st_size < 10_000_000:
        urllib.request.urlretrieve(SFACE_URL, str(sface_path))

    return yunet_path, sface_path
