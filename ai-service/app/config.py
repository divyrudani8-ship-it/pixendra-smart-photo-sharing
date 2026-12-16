import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = Path(os.getenv("AI_MODELS_DIR", str(BASE_DIR / "models")))
MODELS_DIR.mkdir(parents=True, exist_ok=True)

YUNET_FILENAME = "face_detection_yunet_2023mar.onnx"
SFACE_FILENAME = "face_recognition_sface_2021dec.onnx"

YUNET_URL = "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx"
SFACE_URL = "https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx"

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/pixsendra")
AI_SERVICE_API_KEY = os.getenv("AI_SERVICE_API_KEY", "pixsendra-internal-ai-key")
DEFAULT_SIMILARITY_THRESHOLD = float(os.getenv("AI_DEFAULT_SIMILARITY_THRESHOLD", "0.363"))
DETECTION_SCORE_THRESHOLD = float(os.getenv("AI_DETECTION_SCORE_THRESHOLD", "0.60"))
MAX_DETECTION_DIM = int(os.getenv("AI_MAX_DETECTION_DIM", "1600"))
