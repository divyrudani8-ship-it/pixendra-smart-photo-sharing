import json
from typing import List, Optional, Dict, Any
import psycopg
from pgvector.psycopg import register_vector

from app.config import DATABASE_URL


def get_connection():
    conn = psycopg.connect(DATABASE_URL)
    register_vector(conn)
    return conn


def store_face_profile_embedding(
    face_profile_id: str,
    embedding: List[float],
    confidence: float,
    bbox: dict,
) -> str:
    with get_connection() as conn:
        with conn.cursor() as cur:
            # Replace previous embedding for this face profile to keep biometrics clean
            cur.execute(
                "DELETE FROM public.face_embeddings WHERE owner_type = 'face_profile' AND face_profile_id = %s",
                (face_profile_id,),
            )
            cur.execute(
                """
                INSERT INTO public.face_embeddings (
                    owner_type, face_profile_id, embedding, model_name, detection_confidence, bounding_box
                ) VALUES ('face_profile', %s, %s::vector, 'sface_yunet_v1', %s, %s::jsonb)
                RETURNING id
                """,
                (face_profile_id, embedding, confidence, json.dumps(bbox)),
            )
            row = cur.fetchone()
            conn.commit()
            return str(row[0])


def store_photo_face_embeddings(
    photo_id: str,
    faces: List[Dict[str, Any]],
) -> int:
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM public.face_embeddings WHERE owner_type = 'photo_face' AND photo_id = %s",
                (photo_id,),
            )
            for face in faces:
                cur.execute(
                    """
                    INSERT INTO public.face_embeddings (
                        owner_type, photo_id, embedding, model_name, detection_confidence, bounding_box
                    ) VALUES ('photo_face', %s, %s::vector, 'sface_yunet_v1', %s, %s::jsonb)
                    RETURNING id
                    """,
                    (photo_id, face["embedding"], face["confidence"], json.dumps(face["bbox"])),
                )
                emb_id = cur.fetchone()[0]
                cur.execute(
                    """
                    INSERT INTO public.photo_face_mappings (
                        photo_id, face_embedding_id, face_index, bounding_box, confidence
                    ) VALUES (%s, %s, %s, %s::jsonb, %s)
                    ON CONFLICT (photo_id, face_index) DO UPDATE
                    SET face_embedding_id = EXCLUDED.face_embedding_id,
                        bounding_box = EXCLUDED.bounding_box,
                        confidence = EXCLUDED.confidence
                    """,
                    (photo_id, emb_id, face["face_index"], json.dumps(face["bbox"]), face["confidence"]),
                )

            ai_status = "completed" if len(faces) > 0 else "no_faces"
            cur.execute(
                "UPDATE public.photos SET ai_status = %s, ai_faces_count = %s WHERE id = %s",
                (ai_status, len(faces), photo_id),
            )
            conn.commit()
            return len(faces)


def match_embedding_against_photos(
    query_embedding: List[float],
    threshold: float = 0.363,
    event_id: Optional[str] = None,
    limit: int = 200,
) -> List[Dict[str, Any]]:
    """Fast pgvector cosine similarity search against indexed event/group photos."""
    with get_connection() as conn:
        with conn.cursor() as cur:
            if event_id:
                cur.execute(
                    """
                    SELECT DISTINCT ON (p.id)
                      p.id AS photo_id,
                      p.event_id,
                      p.group_id,
                      p.album_id,
                      (1 - (fe.embedding <=> %s::vector))::float AS similarity
                    FROM public.face_embeddings fe
                    JOIN public.photos p ON p.id = fe.photo_id
                    WHERE fe.owner_type = 'photo_face'
                      AND p.status = 'active'
                      AND p.event_id = %s
                      AND (1 - (fe.embedding <=> %s::vector)) >= %s
                    ORDER BY p.id, similarity DESC
                    LIMIT %s
                    """,
                    (query_embedding, event_id, query_embedding, threshold, limit),
                )
            else:
                cur.execute(
                    """
                    SELECT DISTINCT ON (p.id)
                      p.id AS photo_id,
                      p.event_id,
                      p.group_id,
                      p.album_id,
                      (1 - (fe.embedding <=> %s::vector))::float AS similarity
                    FROM public.face_embeddings fe
                    JOIN public.photos p ON p.id = fe.photo_id
                    WHERE fe.owner_type = 'photo_face'
                      AND p.status = 'active'
                      AND (1 - (fe.embedding <=> %s::vector)) >= %s
                    ORDER BY p.id, similarity DESC
                    LIMIT %s
                    """,
                    (query_embedding, query_embedding, threshold, limit),
                )
            rows = cur.fetchall()
            results = [
                {
                    "photo_id": str(r[0]),
                    "event_id": str(r[1]) if r[1] else None,
                    "group_id": str(r[2]) if r[2] else None,
                    "album_id": str(r[3]) if r[3] else None,
                    "similarity": round(float(r[4]), 4),
                }
                for r in rows
            ]
            results.sort(key=lambda x: x["similarity"], reverse=True)
            return results


def match_photo_against_profiles(
    photo_id: str,
    faces: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """When a new photo is indexed, match its faces against opted-in user face_profiles."""
    matches: List[Dict[str, Any]] = []
    if not faces:
        return matches

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT event_id FROM public.photos WHERE id = %s", (photo_id,))
            photo_row = cur.fetchone()
            event_id = str(photo_row[0]) if photo_row and photo_row[0] else None

            for face in faces:
                cur.execute(
                    """
                    SELECT
                      fp.id AS face_profile_id,
                      fp.user_id,
                      fp.confidence_threshold,
                      (1 - (fe.embedding <=> %s::vector))::float AS similarity
                    FROM public.face_embeddings fe
                    JOIN public.face_profiles fp ON fp.id = fe.face_profile_id
                    WHERE fe.owner_type = 'face_profile'
                      AND fp.is_active = TRUE
                      AND fp.consent_granted = TRUE
                      AND (1 - (fe.embedding <=> %s::vector)) >= fp.confidence_threshold
                    """,
                    (face["embedding"], face["embedding"]),
                )
                for row in cur.fetchall():
                    fp_id, user_id, _thresh, sim = str(row[0]), str(row[1]), float(row[2]), float(row[3])
                    cur.execute(
                        """
                        INSERT INTO public.photo_matches (
                            photo_id, face_profile_id, user_id, event_id, similarity_score, status
                        ) VALUES (%s, %s, %s, %s, %s, 'matched')
                        ON CONFLICT (photo_id, face_profile_id) DO UPDATE
                        SET similarity_score = GREATEST(public.photo_matches.similarity_score, EXCLUDED.similarity_score)
                        """,
                        (photo_id, fp_id, user_id, event_id, round(sim, 4)),
                    )
                    matches.append(
                        {
                            "photo_id": photo_id,
                            "face_profile_id": fp_id,
                            "user_id": user_id,
                            "similarity": round(sim, 4),
                        }
                    )
            conn.commit()
    return matches
