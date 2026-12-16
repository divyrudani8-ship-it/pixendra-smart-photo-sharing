-- 001_extensions_and_core.sql
-- Core extensions, identity, profiles, photographers, business profiles, and teams

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- Helper functions for Row Level Security (works on both local PostgreSQL and Supabase)
CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS UUID
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_uid TEXT;
BEGIN
  v_uid := NULLIF(current_setting('app.current_user_id', true), '');
  IF v_uid IS NOT NULL THEN
    RETURN v_uid::UUID;
  END IF;
  -- Fallback to Supabase JWT claim if running inside Supabase PostgREST
  v_uid := NULLIF(current_setting('request.jwt.claim.sub', true), '');
  IF v_uid IS NOT NULL THEN
    RETURN v_uid::UUID;
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.current_app_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('app.current_user_role', true), ''),
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    'anon'
  );
$$;

-- Updated-at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 1. users
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE,
  phone TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'photographer', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'deleted')),
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  reset_token_hash TEXT,
  reset_token_expires_at TIMESTAMPTZ,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_contact_check CHECK (email IS NOT NULL OR phone IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_users_role_status ON public.users (role, status);
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. user_profiles
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  username TEXT UNIQUE,
  avatar_storage_key TEXT,
  bio TEXT,
  city TEXT,
  biometric_consent BOOLEAN NOT NULL DEFAULT FALSE,
  biometric_consent_at TIMESTAMPTZ,
  push_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  push_subscription JSONB,
  preferences JSONB NOT NULL DEFAULT '{"theme":"light","emailNotifications":true,"matchAlerts":true}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_user_profiles_updated_at BEFORE UPDATE ON public.user_profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. face_profiles (multiple profiles per user: primary & secondary)
CREATE TABLE IF NOT EXISTS public.face_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  profile_name TEXT NOT NULL,
  relationship TEXT NOT NULL DEFAULT 'self' CHECK (relationship IN ('self', 'family', 'friend', 'secondary')),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  selfie_storage_key TEXT,
  consent_granted BOOLEAN NOT NULL DEFAULT FALSE,
  consent_granted_at TIMESTAMPTZ,
  confidence_threshold REAL NOT NULL DEFAULT 0.42 CHECK (confidence_threshold >= 0.1 AND confidence_threshold <= 0.99),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_face_profiles_user ON public.face_profiles (user_id, is_active);
CREATE UNIQUE INDEX IF NOT EXISTS idx_face_profiles_single_primary ON public.face_profiles (user_id) WHERE is_primary = TRUE AND is_active = TRUE;
CREATE TRIGGER trg_face_profiles_updated_at BEFORE UPDATE ON public.face_profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. photographers
CREATE TABLE IF NOT EXISTS public.photographers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  studio_slug TEXT NOT NULL UNIQUE,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected', 'suspended')),
  specialty TEXT NOT NULL DEFAULT 'Events & Weddings',
  years_experience INTEGER NOT NULL DEFAULT 1,
  storage_used_bytes BIGINT NOT NULL DEFAULT 0,
  storage_limit_bytes BIGINT NOT NULL DEFAULT 10737418240, -- 10 GB default free tier
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_photographers_status ON public.photographers (verification_status);
CREATE TRIGGER trg_photographers_updated_at BEFORE UPDATE ON public.photographers
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. business_profiles
CREATE TABLE IF NOT EXISTS public.business_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  photographer_id UUID NOT NULL UNIQUE REFERENCES public.photographers(id) ON DELETE CASCADE,
  studio_name TEXT NOT NULL,
  tagline TEXT,
  logo_storage_key TEXT,
  cover_storage_key TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  website_url TEXT,
  instagram_handle TEXT,
  address TEXT,
  white_label_domain TEXT,
  mobile_app_config JSONB NOT NULL DEFAULT '{"enabled":false,"appName":"Pixsendra Studio","primaryColor":"#0f172a"}'::jsonb,
  portfolio_categories TEXT[] NOT NULL DEFAULT ARRAY['Weddings','Corporate','Portraits','Concerts'],
  services JSONB NOT NULL DEFAULT '[]'::jsonb,
  branding_settings JSONB NOT NULL DEFAULT '{"primaryColor":"#111827","accentColor":"#2563eb","font":"Inter","sponsorBanner":null}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_business_profiles_updated_at BEFORE UPDATE ON public.business_profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. teams
CREATE TABLE IF NOT EXISTS public.teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  photographer_id UUID NOT NULL REFERENCES public.photographers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. team_members
CREATE TABLE IF NOT EXISTS public.team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('owner', 'manager', 'editor', 'uploader', 'viewer')),
  permissions JSONB NOT NULL DEFAULT '{"upload":true,"editEvents":true,"viewAnalytics":true,"manageClients":false}'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('invited', 'active', 'disabled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (team_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_team_members_user ON public.team_members (user_id);
