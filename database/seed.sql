-- seed.sql
-- Development seed data for PIXSENDRA (subscription plans, gallery themes, platform settings, sample demo accounts)
-- Password for all seeded demo accounts: Pixsendra@2026 (scrypt hashed at runtime or pre-hashed below via pgcrypto/app seed script)

INSERT INTO public.subscription_plans (slug, name, description, price_monthly_cents, price_yearly_cents, currency, storage_limit_bytes, monthly_upload_limit, max_events, features, is_active)
VALUES
  ('free', 'Starter Free', 'Up to 10 GB storage, 1,500 monthly uploads, AI Selfie Search & QR sharing.', 0, 0, 'INR', 10737418240, 1500, 5, '{"watermark":true,"flipbook":false,"whiteLabel":false,"teamMembers":1,"photoSelling":false}'::jsonb, TRUE),
  ('studio-pro', 'Studio Pro', '100 GB storage, 25,000 monthly uploads, custom branding, flipbooks & client proofing.', 149900, 1499900, 'INR', 107374182400, 25000, 100, '{"watermark":true,"flipbook":true,"whiteLabel":false,"teamMembers":5,"photoSelling":true}'::jsonb, TRUE),
  ('enterprise-white-label', 'Enterprise White-Label', '1 TB storage, unlimited uploads, custom domain, sponsor banners & branded mobile app.', 499900, 4999900, 'INR', 1099511627776, 500000, 1000, '{"watermark":true,"flipbook":true,"whiteLabel":true,"teamMembers":25,"photoSelling":true}'::jsonb, TRUE)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.gallery_templates (id, photographer_id, name, theme_key, primary_color, background_color, accent_color, font_family, layout_mode, cover_style, is_system)
VALUES
  ('11111111-1111-1111-1111-111111111101', NULL, 'Editorial Ivory', 'editorial-ivory', '#111827', '#ffffff', '#2563eb', 'Plus Jakarta Sans', 'masonry', 'split', TRUE),
  ('11111111-1111-1111-1111-111111111102', NULL, 'Obsidian Cinema', 'obsidian-cinema', '#f8fafc', '#09090b', '#f59e0b', 'Inter', 'grid', 'fullscreen', TRUE),
  ('11111111-1111-1111-1111-111111111103', NULL, 'Royal Wedding Serif', 'royal-wedding', '#1e1b4b', '#fffbf7', '#be185d', 'Playfair Display', 'editorial', 'framed', TRUE),
  ('11111111-1111-1111-1111-111111111104', NULL, 'Flipbook Classic', 'flipbook-classic', '#0f172a', '#f8fafc', '#0284c7', 'Plus Jakarta Sans', 'flipbook', 'minimal', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.platform_settings (key, value)
VALUES
  ('ai_matching', '{"defaultThreshold":0.42,"maxFacesPerPhoto":30,"autoProcessOnUpload":true,"model":"sface_yunet_v1"}'::jsonb),
  ('storage_policy', '{"maxFileSizeMb":50,"allowedImageTypes":["image/jpeg","image/png","image/webp"],"allowedVideoTypes":["video/mp4","video/quicktime"],"preserveOriginals":true}'::jsonb),
  ('monetization', '{"platformFeePercent":5,"currency":"INR","razorpayEnabled":true}'::jsonb)
ON CONFLICT (key) DO NOTHING;
