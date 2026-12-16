import io
import numpy as np
from PIL import Image, ImageDraw
import pytest

from app.face_engine import FaceRecognitionEngine


def _make_blank_image_bytes() -> bytes:
    img = Image.new("RGB", (256, 256), color=(240, 240, 245))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def test_engine_rejects_invalid_bytes():
    eng = FaceRecognitionEngine()
    with pytest.raises(ValueError):
        eng.detect_and_embed(b"not-an-image")


def test_engine_returns_zero_faces_on_blank_image():
    eng = FaceRecognitionEngine()
    faces = eng.detect_and_embed(_make_blank_image_bytes())
    assert faces == []


def test_cosine_similarity_identity_and_orthogonal():
    v1 = [1.0, 0.0, 0.0]
    v2 = [1.0, 0.0, 0.0]
    v3 = [0.0, 1.0, 0.0]
    assert pytest.approx(FaceRecognitionEngine.cosine_similarity(v1, v2), 0.001) == 1.0
    assert pytest.approx(FaceRecognitionEngine.cosine_similarity(v1, v3), 0.001) == 0.0
