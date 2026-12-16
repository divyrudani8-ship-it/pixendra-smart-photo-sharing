-- 005_rls_policies.sql
-- Row Level Security policies separating Customer, Photographer, and Admin data

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.face_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.face_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photo_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photographers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.albums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_selections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Users: users see self; admins see all
DROP POLICY IF EXISTS users_self_or_admin ON public.users;
CREATE POLICY users_self_or_admin ON public.users
  USING (id = public.current_app_user_id() OR public.current_app_user_role() = 'admin');

DROP POLICY IF EXISTS user_profiles_self_or_admin ON public.user_profiles;
CREATE POLICY user_profiles_self_or_admin ON public.user_profiles
  USING (user_id = public.current_app_user_id() OR public.current_app_user_role() = 'admin');

-- Biometric data: strictly owner or admin (face_embeddings NEVER publicly readable)
DROP POLICY IF EXISTS face_profiles_owner_only ON public.face_profiles;
CREATE POLICY face_profiles_owner_only ON public.face_profiles
  USING (user_id = public.current_app_user_id() OR public.current_app_user_role() = 'admin');

DROP POLICY IF EXISTS face_embeddings_restricted ON public.face_embeddings;
CREATE POLICY face_embeddings_restricted ON public.face_embeddings
  USING (
    public.current_app_user_role() IN ('admin', 'service_role')
    OR (
      owner_type = 'face_profile' AND EXISTS (
        SELECT 1 FROM public.face_profiles fp
        WHERE fp.id = face_embeddings.face_profile_id AND fp.user_id = public.current_app_user_id()
      )
    )
  );

DROP POLICY IF EXISTS photo_matches_owner_only ON public.photo_matches;
CREATE POLICY photo_matches_owner_only ON public.photo_matches
  USING (user_id = public.current_app_user_id() OR public.current_app_user_role() = 'admin');

-- Photographers & business profiles: public portfolio readable, writes restricted to owner/admin
DROP POLICY IF EXISTS photographers_read ON public.photographers;
CREATE POLICY photographers_read ON public.photographers FOR SELECT USING (true);
DROP POLICY IF EXISTS photographers_write ON public.photographers;
CREATE POLICY photographers_write ON public.photographers FOR ALL
  USING (user_id = public.current_app_user_id() OR public.current_app_user_role() = 'admin');

DROP POLICY IF EXISTS business_profiles_read ON public.business_profiles;
CREATE POLICY business_profiles_read ON public.business_profiles FOR SELECT USING (true);

-- Events & Albums
DROP POLICY IF EXISTS events_access ON public.events;
CREATE POLICY events_access ON public.events
  USING (
    privacy = 'public'
    OR public.current_app_user_role() = 'admin'
    OR EXISTS (SELECT 1 FROM public.photographers p WHERE p.id = events.photographer_id AND p.user_id = public.current_app_user_id())
    OR EXISTS (SELECT 1 FROM public.groups g JOIN public.group_members gm ON gm.group_id = g.id WHERE g.event_id = events.id AND gm.user_id = public.current_app_user_id() AND gm.is_blocked = FALSE)
  );

-- Groups & Members
DROP POLICY IF EXISTS groups_access ON public.groups;
CREATE POLICY groups_access ON public.groups
  USING (
    group_type = 'public'
    OR owner_id = public.current_app_user_id()
    OR public.current_app_user_role() = 'admin'
    OR EXISTS (SELECT 1 FROM public.group_members gm WHERE gm.group_id = groups.id AND gm.user_id = public.current_app_user_id() AND gm.is_blocked = FALSE)
  );

DROP POLICY IF EXISTS group_members_access ON public.group_members;
CREATE POLICY group_members_access ON public.group_members
  USING (
    user_id = public.current_app_user_id()
    OR public.current_app_user_role() = 'admin'
    OR EXISTS (SELECT 1 FROM public.groups g WHERE g.id = group_members.group_id AND g.owner_id = public.current_app_user_id())
  );

-- Photos: accessible if public event, group member, matched user, uploader/photographer, or admin
DROP POLICY IF EXISTS photos_access ON public.photos;
CREATE POLICY photos_access ON public.photos
  USING (
    uploaded_by = public.current_app_user_id()
    OR public.current_app_user_role() IN ('admin', 'service_role')
    OR EXISTS (SELECT 1 FROM public.events e WHERE e.id = photos.event_id AND e.privacy = 'public')
    OR EXISTS (SELECT 1 FROM public.events e JOIN public.photographers p ON p.id = e.photographer_id WHERE e.id = photos.event_id AND p.user_id = public.current_app_user_id())
    OR EXISTS (SELECT 1 FROM public.group_members gm WHERE gm.group_id = photos.group_id AND gm.user_id = public.current_app_user_id() AND gm.is_blocked = FALSE)
    OR EXISTS (SELECT 1 FROM public.photo_matches pm WHERE pm.photo_id = photos.id AND pm.user_id = public.current_app_user_id())
  );

-- User-owned tables
DROP POLICY IF EXISTS favorites_owner ON public.favorites;
CREATE POLICY favorites_owner ON public.favorites
  USING (user_id = public.current_app_user_id() OR public.current_app_user_role() = 'admin');

DROP POLICY IF EXISTS notifications_owner ON public.notifications;
CREATE POLICY notifications_owner ON public.notifications
  USING (user_id = public.current_app_user_id() OR public.current_app_user_role() = 'admin');

DROP POLICY IF EXISTS orders_owner ON public.orders;
CREATE POLICY orders_owner ON public.orders
  USING (buyer_id = public.current_app_user_id() OR public.current_app_user_role() = 'admin');

DROP POLICY IF EXISTS payments_owner ON public.payments;
CREATE POLICY payments_owner ON public.payments
  USING (user_id = public.current_app_user_id() OR public.current_app_user_role() = 'admin');

DROP POLICY IF EXISTS client_selections_access ON public.client_selections;
CREATE POLICY client_selections_access ON public.client_selections
  USING (
    client_user_id = public.current_app_user_id()
    OR public.current_app_user_role() = 'admin'
    OR EXISTS (SELECT 1 FROM public.events e JOIN public.photographers p ON p.id = e.photographer_id WHERE e.id = client_selections.event_id AND p.user_id = public.current_app_user_id())
  );

DROP POLICY IF EXISTS audit_logs_admin ON public.audit_logs;
CREATE POLICY audit_logs_admin ON public.audit_logs
  USING (public.current_app_user_role() = 'admin' OR actor_user_id = public.current_app_user_id());
