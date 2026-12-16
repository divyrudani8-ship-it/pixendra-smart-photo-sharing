-- 006_face_scans.sql
-- Persists every customer face scan and AI quality/landmark analysis in PostgreSQL

CREATE TABLE IF NOT EXISTS public.face_scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  face_profile_id UUID REFERENCES public.face_profiles(id) ON DELETE SET NULL,
  scan_source TEXT NOT NULL DEFAULT 'upload' CHECK (scan_source IN ('camera', 'upload')),
  faces_detected INTEGER NOT NULL DEFAULT 0,
  confidence REAL NOT NULL DEFAULT 0.0,
  framing_quality TEXT NOT NULL DEFAULT 'no_face' CHECK (framing_quality IN ('excellent', 'good', 'too_small', 'multiple_faces', 'no_face')),
  ready_for_matching BOOLEAN NOT NULL DEFAULT FALSE,
  analysis_summary TEXT NOT NULL,
  bounding_box JSONB,
  image_dimensions JSONB DEFAULT '{}'::jsonb,
  scan_storage_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_face_scans_user ON public.face_scans (user_id, created_at DESC);

ALTER TABLE public.face_scans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS face_scans_owner_only ON public.face_scans;
CREATE POLICY face_scans_owner_only ON public.face_scans
  USING (user_id = public.current_app_user_id() OR public.current_app_user_role() = 'admin');
