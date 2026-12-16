from typing import Optional
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.config import AI_SERVICE_API_KEY, DEFAULT_SIMILARITY_THRESHOLD
from app.db import (
    match_embedding_against_photos,
    match_photo_against_profiles,
    store_face_profile_embedding,
    store_photo_face_embeddings,
)
from app.face_engine import FaceRecognitionEngine

app = FastAPI(
    title="Pixsendra AI Facial Recognition Service",
    version="1.0.0",
    description="Real multi-face detection (YuNet) + 128-D SFace embeddings + pgvector similarity search.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

engine: Optional[FaceRecognitionEngine] = None


def get_engine() -> FaceRecognitionEngine:
    global engine
    if engine is None:
        engine = FaceRecognitionEngine()
    return engine


def verify_internal_key(x_ai_key: Optional[str]) -> None:
    if AI_SERVICE_API_KEY and x_ai_key != AI_SERVICE_API_KEY:
        raise HTTPException(status_code=401, detail="Unauthorized AI service request")


@app.get("/health")
def health():
    eng = get_engine()
    return {
        "status": "ok",
        "model": "sface_yunet_v1",
        "yunet_loaded": eng is not None,
    }


@app.post("/detect-faces")
async def detect_faces(
    file: UploadFile = File(...),
    include_embeddings: bool = Form(False),
    x_ai_key: Optional[str] = Header(default=None),
):
    """Detect faces in an image. Embeddings are NEVER returned unless authenticated internally."""
    if include_embeddings:
        verify_internal_key(x_ai_key)

    data = await file.read()
    try:
        faces = get_engine().detect_and_embed(data)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {
        "faces_detected": len(faces),
        "faces": [
            {
                "face_index": f.face_index,
                "confidence": f.confidence,
                "bbox": f.bbox,
                **({"embedding_dim": len(f.embedding), "embedding": f.embedding} if include_embeddings else {}),
            }
            for f in faces
        ],
    }


@app.post("/enroll-selfie")
async def enroll_selfie(
    face_profile_id: str = Form(...),
    file: UploadFile = File(...),
    x_ai_key: Optional[str] = Header(default=None),
):
    """Validate selfie (must contain a clear primary face), extract 128-D embedding, store securely in pgvector."""
    verify_internal_key(x_ai_key)
    data = await file.read()
    try:
        faces = get_engine().detect_and_embed(data, score_threshold=0.65, max_faces=5)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    if len(faces) == 0:
        raise HTTPException(
            status_code=422,
            detail="No face detected in the selfie. Please upload a clear, well-lit front-facing photo.",
        )

    primary_face = faces[0]
    embedding_id = store_face_profile_embedding(
        face_profile_id=face_profile_id,
        embedding=primary_face.embedding,
        confidence=primary_face.confidence,
        bbox=primary_face.bbox,
    )
    matches = match_embedding_against_photos(
        query_embedding=primary_face.embedding,
        threshold=DEFAULT_SIMILARITY_THRESHOLD,
    )
    return {
        "enrolled": True,
        "embedding_id": embedding_id,
        "confidence": primary_face.confidence,
        "bbox": primary_face.bbox,
        "initial_matches": matches,
    }


@app.post("/process-photo")
async def process_photo(
    photo_id: str = Form(...),
    file: UploadFile = File(...),
    x_ai_key: Optional[str] = Header(default=None),
):
    """Detect all faces in an uploaded event photo, index embeddings in pgvector, and match registered profiles."""
    verify_internal_key(x_ai_key)
    data = await file.read()
    try:
        faces = get_engine().detect_and_embed(data, score_threshold=0.58, max_faces=30)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    serialized = [
        {
            "face_index": f.face_index,
            "confidence": f.confidence,
            "bbox": f.bbox,
            "embedding": f.embedding,
        }
        for f in faces
    ]
    indexed_count = store_photo_face_embeddings(photo_id=photo_id, faces=serialized)
    profile_matches = match_photo_against_profiles(photo_id=photo_id, faces=serialized)

    return {
        "photo_id": photo_id,
        "faces_detected": indexed_count,
        "profile_matches_count": len(profile_matches),
        "matched_user_ids": list({m["user_id"] for m in profile_matches}),
    }


@app.post("/search-selfie")
async def search_selfie(
    file: UploadFile = File(...),
    event_id: Optional[str] = Form(default=None),
    threshold: float = Form(default=DEFAULT_SIMILARITY_THRESHOLD),
    x_ai_key: Optional[str] = Header(default=None),
):
    """Run live selfie search against pgvector photo_face embeddings without exposing raw embeddings."""
    verify_internal_key(x_ai_key)
    data = await file.read()
    try:
        faces = get_engine().detect_and_embed(data, score_threshold=0.62, max_faces=3)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    if len(faces) == 0:
        raise HTTPException(
            status_code=422,
            detail="No face detected in the selfie. Please try another well-lit photo.",
        )

    matches = match_embedding_against_photos(
        query_embedding=faces[0].embedding,
        threshold=threshold,
        event_id=event_id or None,
    )
    return {
        "faces_in_selfie": len(faces),
        "confidence": faces[0].confidence,
        "matches_count": len(matches),
        "matches": matches,
    }
