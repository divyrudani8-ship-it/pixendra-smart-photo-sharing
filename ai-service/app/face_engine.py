from dataclasses import dataclass
from typing import List, Optional, Tuple
import cv2
import numpy as np

from app.config import DETECTION_SCORE_THRESHOLD, MAX_DETECTION_DIM
from app.models_downloader import ensure_models


@dataclass
class DetectedFace:
    face_index: int
    confidence: float
    bbox: dict  # {x, y, width, height} normalized 0..1 plus pixel values
    embedding: List[float]  # 128-D L2-normalized vector


class FaceRecognitionEngine:
    """Real multi-face detection (YuNet) + 128-D embedding extraction (SFace ONNX)."""

    def __init__(self) -> None:
        self._yunet_path, self._sface_path = ensure_models()
        self._recognizer = cv2.FaceRecognizerSF.create(str(self._sface_path), "")

    def _create_detector(self, width: int, height: int, score_threshold: float):
        return cv2.FaceDetectorYN.create(
            str(self._yunet_path),
            "",
            (width, height),
            score_threshold,
            0.3,
            5000,
        )

    def decode_image(self, image_bytes: bytes) -> Optional[np.ndarray]:
        arr = np.frombuffer(image_bytes, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        return img

    def _resize_for_detection(self, img: np.ndarray) -> Tuple[np.ndarray, float]:
        h, w = img.shape[:2]
        max_dim = max(h, w)
        if max_dim <= MAX_DETECTION_DIM:
            return img, 1.0
        scale = MAX_DETECTION_DIM / float(max_dim)
        resized = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
        return resized, scale

    def detect_and_embed(
        self,
        image_bytes: bytes,
        score_threshold: float = DETECTION_SCORE_THRESHOLD,
        max_faces: int = 30,
    ) -> List[DetectedFace]:
        img = self.decode_image(image_bytes)
        if img is None:
            raise ValueError("Invalid or unsupported image format")

        proc_img, scale = self._resize_for_detection(img)
        h, w = proc_img.shape[:2]
        detector = self._create_detector(w, h, score_threshold)
        _, faces = detector.detect(proc_img)

        if faces is None or len(faces) == 0:
            return []

        results: List[DetectedFace] = []
        # Sort by detection confidence descending
        sorted_faces = sorted(faces, key=lambda f: float(f[14]), reverse=True)[:max_faces]

        for idx, face in enumerate(sorted_faces):
            aligned_face = self._recognizer.alignCrop(proc_img, face)
            feature = self._recognizer.feature(aligned_face)
            vec = feature.flatten().astype(np.float32)
            norm = np.linalg.norm(vec)
            if norm > 0:
                vec = vec / norm

            x, y, bw, bh = float(face[0]), float(face[1]), float(face[2]), float(face[3])
            conf = float(face[14])

            results.append(
                DetectedFace(
                    face_index=idx,
                    confidence=round(conf, 4),
                    bbox={
                        "x": round(x / w, 4),
                        "y": round(y / h, 4),
                        "width": round(bw / w, 4),
                        "height": round(bh / h, 4),
                        "pixelX": int(x / scale),
                        "pixelY": int(y / scale),
                        "pixelWidth": int(bw / scale),
                        "pixelHeight": int(bh / scale),
                    },
                    embedding=vec.tolist(),
                )
            )

        return results

    @staticmethod
    def cosine_similarity(vec_a: List[float], vec_b: List[float]) -> float:
        a = np.asarray(vec_a, dtype=np.float32)
        b = np.asarray(vec_b, dtype=np.float32)
        denom = np.linalg.norm(a) * np.linalg.norm(b)
        if denom == 0:
            return 0.0
        return float(np.dot(a, b) / denom)
