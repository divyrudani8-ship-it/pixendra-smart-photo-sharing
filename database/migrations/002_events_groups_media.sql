-- 002_events_groups_media.sql
-- Watermarks, gallery templates, events, groups, albums, folders, photos, videos

-- 28. watermarks (created before events so events can reference default watermark)
CREATE TABLE IF NOT EXISTS public.watermarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  photographer_id UUID NOT NULL REFERENCES public.photographers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'text' CHECK (type IN ('text', 'image')),
  text_content TEXT,
  image_storage_key TEXT,
  opacity REAL NOT NULL DEFAULT 0.35 CHECK (opacity >= 0.05 AND opacity <= 1.0),
  position TEXT NOT NULL DEFAULT 'bottom_right' CHECK (position IN ('center', 'bottom_right', 'bottom_left', 'top_right', 'tiled')),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 29. gallery_templates
CREATE TABLE IF NOT EXISTS public.gallery_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  photographer_id UUID REFERENCES public.photographers(id) ON DELETE CASCADE, -- NULL = global platform theme
  name TEXT NOT NULL,
  theme_key TEXT NOT NULL,
  primary_color TEXT NOT NULL DEFAULT '#111827',
  background_color TEXT NOT NULL DEFAULT '#ffffff',
  accent_color TEXT NOT NULL DEFAULT '#2563eb',
  font_family TEXT NOT NULL DEFAULT 'Plus Jakarta Sans',
  layout_mode TEXT NOT NULL DEFAULT 'masonry' CHECK (layout_mode IN ('grid', 'masonry', 'editorial', 'flipbook')),
  cover_style TEXT NOT NULL DEFAULT 'split' CHECK (cover_style IN ('minimal', 'split', 'fullscreen', 'framed')),
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. events
CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  photographer_id UUID NOT NULL REFERENCES public.photographers(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  event_date DATE NOT NULL DEFAULT CURRENT_DATE,
  location TEXT,
  privacy TEXT NOT NULL DEFAULT 'invite_only' CHECK (privacy IN ('public', 'private', 'invite_only')),
  access_pin TEXT,
  qr_token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(12), 'hex'),
  cover_storage_key TEXT,
  watermark_id UUID REFERENCES public.watermarks(id) ON DELETE SET NULL,
  template_id UUID REFERENCES public.gallery_templates(id) ON DELETE SET NULL,
  sponsor_name TEXT,
  sponsor_logo_key TEXT,
  allow_selfie_search BOOLEAN NOT NULL DEFAULT TRUE,
  allow_downloads BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'archived', 'suspended')),
  view_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_photographer ON public.events (photographer_id, event_date DESC);
CREATE INDEX IF NOT EXISTS idx_events_privacy ON public.events (privacy, status);
CREATE TRIGGER trg_events_updated_at BEFORE UPDATE ON public.events
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. groups
CREATE TABLE IF NOT EXISTS public.groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  group_type TEXT NOT NULL DEFAULT 'private' CHECK (group_type IN ('personal', 'public', 'private')),
  invite_code TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(8), 'hex'),
  qr_token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(12), 'hex'),
  cover_storage_key TEXT,
  close_friends_only BOOLEAN NOT NULL DEFAULT FALSE,
  anonymous_viewing BOOLEAN NOT NULL DEFAULT FALSE,
  require_approval BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_groups_owner ON public.groups (owner_id);
CREATE INDEX IF NOT EXISTS idx_groups_type ON public.groups (group_type);
CREATE TRIGGER trg_groups_updated_at BEFORE UPDATE ON public.groups
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 10. group_members
CREATE TABLE IF NOT EXISTS public.group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'moderator', 'member')),
  access_level TEXT NOT NULL DEFAULT 'full' CHECK (access_level IN ('full', 'partial')),
  is_close_friend BOOLEAN NOT NULL DEFAULT FALSE,
  is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  anonymous_mode BOOLEAN NOT NULL DEFAULT FALSE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_group_members_user ON public.group_members (user_id, is_blocked);

-- 11. albums
CREATE TABLE IF NOT EXISTS public.albums (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES public.events(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE,
  photographer_id UUID REFERENCES public.photographers(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  cover_storage_key TEXT,
  is_flipbook BOOLEAN NOT NULL DEFAULT FALSE,
  is_for_sale BOOLEAN NOT NULL DEFAULT FALSE,
  package_price_cents INTEGER NOT NULL DEFAULT 0 CHECK (package_price_cents >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  privacy TEXT NOT NULL DEFAULT 'inherit' CHECK (privacy IN ('inherit', 'public', 'private', 'client_only')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT albums_parent_check CHECK (event_id IS NOT NULL OR group_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_albums_event ON public.albums (event_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_albums_group ON public.albums (group_id);
CREATE TRIGGER trg_albums_updated_at BEFORE UPDATE ON public.albums
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 14. folders
CREATE TABLE IF NOT EXISTS public.folders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES public.events(id) ON DELETE CASCADE,
  album_id UUID REFERENCES public.albums(id) ON DELETE CASCADE,
  parent_folder_id UUID REFERENCES public.folders(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  auto_detected BOOLEAN NOT NULL DEFAULT FALSE,
  folder_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_folders_event_album ON public.folders (event_id, album_id);

-- 12. photos
CREATE TABLE IF NOT EXISTS public.photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES public.events(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE,
  album_id UUID REFERENCES public.albums(id) ON DELETE SET NULL,
  folder_id UUID REFERENCES public.folders(id) ON DELETE SET NULL,
  uploaded_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  original_filename TEXT NOT NULL,
  original_storage_key TEXT NOT NULL,
  compressed_storage_key TEXT,
  thumbnail_storage_key TEXT,
  mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
  size_bytes BIGINT NOT NULL DEFAULT 0,
  width INTEGER,
  height INTEGER,
  sha256_hash TEXT NOT NULL,
  captured_at TIMESTAMPTZ,
  exif_metadata JSONB DEFAULT '{}'::jsonb,
  ai_status TEXT NOT NULL DEFAULT 'pending' CHECK (ai_status IN ('pending', 'processing', 'completed', 'failed', 'no_faces')),
  ai_faces_count INTEGER NOT NULL DEFAULT 0,
  price_cents INTEGER NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
  is_for_sale BOOLEAN NOT NULL DEFAULT FALSE,
  is_watermarked BOOLEAN NOT NULL DEFAULT FALSE,
  view_count INTEGER NOT NULL DEFAULT 0,
  download_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'reported', 'hidden', 'deleted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_photos_event_album ON public.photos (event_id, album_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_photos_group ON public.photos (group_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_photos_hash_event ON public.photos (sha256_hash, event_id);
CREATE INDEX IF NOT EXISTS idx_photos_ai_status ON public.photos (ai_status);

-- 13. videos
CREATE TABLE IF NOT EXISTS public.videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES public.events(id) ON DELETE CASCADE,
  album_id UUID REFERENCES public.albums(id) ON DELETE SET NULL,
  folder_id UUID REFERENCES public.folders(id) ON DELETE SET NULL,
  uploaded_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  thumbnail_storage_key TEXT,
  mime_type TEXT NOT NULL DEFAULT 'video/mp4',
  size_bytes BIGINT NOT NULL DEFAULT 0,
  duration_seconds INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_videos_event ON public.videos (event_id);
