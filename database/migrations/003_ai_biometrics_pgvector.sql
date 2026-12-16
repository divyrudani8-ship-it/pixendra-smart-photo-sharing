-- 003_ai_biometrics_pgvector.sql
-- Private biometric embeddings, photo face mappings, photo matches, and background jobs

-- 15. face_embeddings (NEVER exposed in public APIs)
CREATE TABLE IF NOT EXISTS public.face_embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_type TEXT NOT NULL CHECK (owner_type IN ('face_profile', 'photo_face')),
  face_profile_id UUID REFERENCES public.face_profiles(id) ON DELETE CASCADE,
  photo_id UUID REFERENCES public.photos(id) ON DELETE CASCADE,
  embedding vector(128) NOT NULL,
  model_name TEXT NOT NULL DEFAULT 'sface_yunet_v1',
  detection_confidence REAL NOT NULL DEFAULT 0.0,
  bounding_box JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT face_embeddings_owner_check CHECK (
    (owner_type = 'face_profile' AND face_profile_id IS NOT NULL) OR
    (owner_type = 'photo_face' AND photo_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_face_embeddings_profile ON public.face_embeddings (face_profile_id) WHERE face_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_face_embeddings_photo ON public.face_embeddings (photo_id) WHERE photo_id IS NOT NULL;
-- HNSW cosine distance index for fast pgvector similarity search
CREATE INDEX IF NOT EXISTS idx_face_embeddings_hnsw ON public.face_embeddings USING hnsw (embedding vector_cosine_ops);

-- 16. photo_face_mappings
CREATE TABLE IF NOT EXISTS public.photo_face_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  photo_id UUID NOT NULL REFERENCES public.photos(id) ON DELETE CASCADE,
  face_embedding_id UUID NOT NULL REFERENCES public.face_embeddings(id) ON DELETE CASCADE,
  face_index INTEGER NOT NULL DEFAULT 0,
  bounding_box JSONB NOT NULL,
  confidence REAL NOT NULL DEFAULT 0.0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (photo_id, face_index)
);

CREATE INDEX IF NOT EXISTS idx_photo_face_mappings_photo ON public.photo_face_mappings (photo_id);

-- 17. photo_matches
CREATE TABLE IF NOT EXISTS public.photo_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  photo_id UUID NOT NULL REFERENCES public.photos(id) ON DELETE CASCADE,
  face_profile_id UUID NOT NULL REFERENCES public.face_profiles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_id UUID REFERENCES public.events(id) ON DELETE CASCADE,
  similarity_score REAL NOT NULL CHECK (similarity_score >= 0 AND similarity_score <= 1),
  status TEXT NOT NULL DEFAULT 'matched' CHECK (status IN ('matched', 'reported_incorrect', 'dismissed')),
  report_reason TEXT,
  matched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (photo_id, face_profile_id)
);

CREATE INDEX IF NOT EXISTS idx_photo_matches_user ON public.photo_matches (user_id, status, similarity_score DESC);
CREATE INDEX IF NOT EXISTS idx_photo_matches_event ON public.photo_matches (event_id, user_id);

-- Async background processing jobs for AI face detection, thumbnails, and matching
CREATE TABLE IF NOT EXISTS public.background_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type TEXT NOT NULL CHECK (job_type IN ('process_photo_ai', 'match_face_profile', 'generate_thumbnail', 'bulk_export')),
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_background_jobs_status ON public.background_jobs (status, created_at);
CREATE TRIGGER trg_background_jobs_updated_at BEFORE UPDATE ON public.background_jobs
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
