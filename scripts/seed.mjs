import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf8");
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const idx = trimmed.indexOf("=");
      if (idx > 0) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim();
        if (!process.env[key]) process.env[key] = val;
      }
    }
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

async function main() {
  loadEnv();
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();

  try {
    const seedSql = fs.readFileSync(path.resolve(process.cwd(), "database/seed.sql"), "utf8");
    await client.query(seedSql);

    const demoPasswordHash = hashPassword("Pixsendra@2026");

    // Seed Super Admin
    const adminRes = await client.query(
      `INSERT INTO public.users (email, phone, password_hash, role, status, email_verified, phone_verified)
       VALUES ('admin@pixsendra.com', '+919000000001', $1, 'admin', 'active', TRUE, TRUE)
       ON CONFLICT (email) DO UPDATE SET role = 'admin'
       RETURNING id`,
      [demoPasswordHash]
    );
    const adminId = adminRes.rows[0].id;
    await client.query(
      `INSERT INTO public.user_profiles (user_id, full_name, username, biometric_consent, biometric_consent_at)
       VALUES ($1, 'Pixsendra Super Admin', 'superadmin', FALSE, NULL)
       ON CONFLICT (user_id) DO NOTHING`,
      [adminId]
    );

    // Seed Photographer
    const photoUserRes = await client.query(
      `INSERT INTO public.users (email, phone, password_hash, role, status, email_verified, phone_verified)
       VALUES ('studio@pixsendra.com', '+919000000002', $1, 'photographer', 'active', TRUE, TRUE)
       ON CONFLICT (email) DO UPDATE SET role = 'photographer'
       RETURNING id`,
      [demoPasswordHash]
    );
    const photoUserId = photoUserRes.rows[0].id;
    await client.query(
      `INSERT INTO public.user_profiles (user_id, full_name, username, city, biometric_consent)
       VALUES ($1, 'Aarav Mehta', 'lumiere_studio', 'Mumbai', FALSE)
       ON CONFLICT (user_id) DO NOTHING`,
      [photoUserId]
    );

    const photogRes = await client.query(
      `INSERT INTO public.photographers (user_id, studio_slug, verification_status, specialty, years_experience, storage_limit_bytes)
       VALUES ($1, 'lumiere-films', 'verified', 'Luxury Weddings & Editorial Events', 8, 107374182400)
       ON CONFLICT (user_id) DO UPDATE SET verification_status = 'verified'
       RETURNING id`,
      [photoUserId]
    );
    const photographerId = photogRes.rows[0].id;

    await client.query(
      `INSERT INTO public.business_profiles (photographer_id, studio_name, tagline, contact_email, contact_phone, website_url, instagram_handle, address, services)
       VALUES (
         $1,
         'Lumiere Films & Stills',
         'Timeless AI-curated wedding & event storytelling',
         'hello@lumierefilms.in',
         '+91 98200 11223',
         'https://lumierefilms.in',
         '@lumierefilms.in',
         'Bandra West, Mumbai',
         '[{"title":"Candid Wedding Coverage","price":"INR 1,25,000","description":"2-day full candid + AI instant guest photo delivery"},{"title":"Corporate Summit & Gala","price":"INR 55,000","description":"Same-day QR selfie search for up to 1,500 attendees"}]'::jsonb
       )
       ON CONFLICT (photographer_id) DO NOTHING`,
      [photographerId]
    );

    // Assign Studio Pro plan to seeded photographer
    const planRes = await client.query(`SELECT id FROM public.subscription_plans WHERE slug = 'studio-pro' LIMIT 1`);
    if (planRes.rows[0]) {
      const existingSub = await client.query(`SELECT id FROM public.subscriptions WHERE user_id = $1 LIMIT 1`, [photoUserId]);
      if (!existingSub.rows[0]) {
        await client.query(
          `INSERT INTO public.subscriptions (user_id, plan_id, status, billing_cycle)
           VALUES ($1, $2, 'active', 'monthly')`,
          [photoUserId, planRes.rows[0].id]
        );
      }
    }

    // Seed Customer / Guest
    const custRes = await client.query(
      `INSERT INTO public.users (email, phone, password_hash, role, status, email_verified, phone_verified)
       VALUES ('guest@pixsendra.com', '+919000000003', $1, 'customer', 'active', TRUE, TRUE)
       ON CONFLICT (email) DO UPDATE SET role = 'customer'
       RETURNING id`,
      [demoPasswordHash]
    );
    const custId = custRes.rows[0].id;
    await client.query(
      `INSERT INTO public.user_profiles (user_id, full_name, username, city, biometric_consent, biometric_consent_at)
       VALUES ($1, 'Riya Kapoor', 'riyakapoor', 'Bengaluru', TRUE, NOW())
       ON CONFLICT (user_id) DO NOTHING`,
      [custId]
    );

    // Seed sample Event, Album, and Group
    const eventRes = await client.query(
      `INSERT INTO public.events (photographer_id, title, slug, description, event_date, location, privacy, template_id, status)
       VALUES (
         $1,
         'Meera & Rohan Royal Sangeet',
         'meera-rohan-sangeet-2026',
         'Evening celebration & live AI photo delivery at Taj Lands End.',
         CURRENT_DATE,
         'Mumbai, India',
         'public',
         '11111111-1111-1111-1111-111111111101',
         'active'
       )
       ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title
       RETURNING id`,
      [photographerId]
    );
    const eventId = eventRes.rows[0].id;

    const existingAlbum = await client.query(`SELECT id FROM public.albums WHERE event_id = $1 LIMIT 1`, [eventId]);
    if (!existingAlbum.rows[0]) {
      await client.query(
        `INSERT INTO public.albums (event_id, photographer_id, title, description, is_flipbook, is_for_sale, package_price_cents)
         VALUES ($1, $2, 'Sangeet Highlights', 'Curated dance floor & family portraits', TRUE, TRUE, 49900)`,
        [eventId, photographerId]
      );
    }

    const existingGroup = await client.query(`SELECT id FROM public.groups WHERE event_id = $1 LIMIT 1`, [eventId]);
    let groupId = existingGroup.rows[0]?.id;
    if (!groupId) {
      const grpRes = await client.query(
        `INSERT INTO public.groups (owner_id, event_id, name, description, group_type, require_approval)
         VALUES ($1, $2, 'Kapoor & Mehta Wedding Circle', 'Shared family & close friends photo group', 'public', FALSE)
         RETURNING id`,
        [custId, eventId]
      );
      groupId = grpRes.rows[0].id;
      await client.query(
        `INSERT INTO public.group_members (group_id, user_id, role, access_level, is_close_friend)
         VALUES ($1, $2, 'owner', 'full', TRUE)
         ON CONFLICT (group_id, user_id) DO NOTHING`,
        [groupId, custId]
      );
    }

    console.log("Seed completed successfully.");
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
