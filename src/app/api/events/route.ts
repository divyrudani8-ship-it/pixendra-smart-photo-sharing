import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { z } from "zod";
import { getSessionFromRequest, requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne, withDbContext, writeAuditLog } from "@/lib/db";
import { getLockedPhotographerQuota, QuotaError } from "@/lib/plans/quotas";

const createEventSchema = z.object({
  title: z.string().min(2).max(140),
  description: z.string().max(1000).optional(),
  eventDate: z.string().optional(),
  location: z.string().max(140).optional(),
  privacy: z.enum(["public", "private", "invite_only"]).default("invite_only"),
  accessPin: z.string().max(20).optional().nullable(),
  templateId: z.string().uuid().optional().nullable(),
  watermarkId: z.string().uuid().optional().nullable(),
  sponsorName: z.string().max(120).optional().nullable(),
  allowSelfieSearch: z.boolean().default(true),
  allowDownloads: z.boolean().default(true),
});

function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) +
    "-" +
    Math.random().toString(36).slice(2, 6)
  );
}

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope") || "accessible";

  if (scope === "mine" && session?.photographerId) {
    const res = await dbQuery(
      `SELECT e.*,
              (SELECT COUNT(*) FROM public.albums a WHERE a.event_id = e.id)::int AS album_count,
              (SELECT COUNT(*) FROM public.photos p WHERE p.event_id = e.id AND p.status = 'active')::int AS photo_count,
              bp.studio_name, ph.studio_slug
       FROM public.events e
       JOIN public.photographers ph ON ph.id = e.photographer_id
       LEFT JOIN public.business_profiles bp ON bp.photographer_id = ph.id
       WHERE e.photographer_id = $1
       ORDER BY e.event_date DESC, e.created_at DESC`,
      [session.photographerId],
      { role: "service_role" }
    );
    return NextResponse.json({ events: res.rows });
  }

  const res = await dbQuery(
    `SELECT e.*,
            (SELECT COUNT(*) FROM public.albums a WHERE a.event_id = e.id)::int AS album_count,
            (SELECT COUNT(*) FROM public.photos p WHERE p.event_id = e.id AND p.status = 'active')::int AS photo_count,
            bp.studio_name, ph.studio_slug
     FROM public.events e
     JOIN public.photographers ph ON ph.id = e.photographer_id
     LEFT JOIN public.business_profiles bp ON bp.photographer_id = ph.id
     WHERE e.status = 'active'
       AND (
         e.privacy = 'public'
         OR ($1::uuid IS NOT NULL AND ph.user_id = $1)
         OR ($2 = 'admin')
         OR ($1::uuid IS NOT NULL AND EXISTS (
           SELECT 1 FROM public.groups g
           JOIN public.group_members gm ON gm.group_id = g.id
           WHERE g.event_id = e.id AND gm.user_id = $1 AND gm.is_blocked = FALSE
         ))
       )
     ORDER BY e.event_date DESC, e.created_at DESC
     LIMIT 40`,
    [session?.userId ?? null, session?.role ?? "anon"],
    { role: "service_role" }
  );

  return NextResponse.json({ events: res.rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  let photographerId = session.photographerId;
  if (!photographerId) {
    const p = await dbQueryOne<{ id: string }>(
      `SELECT id FROM public.photographers WHERE user_id = $1`,
      [session.userId],
      { role: "service_role" }
    );
    photographerId = p?.id ?? null;
  }
  if (!photographerId) {
    return NextResponse.json({ error: "Photographer profile required" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = createEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid event input" }, { status: 400 });
    }

    const ev = await withDbContext({ role: "service_role" }, async (client) => {
      const quota = await getLockedPhotographerQuota(client, photographerId);
      if (quota.eventsUsed >= quota.maxEvents) {
        throw new QuotaError(
          402,
          `Event limit (${quota.maxEvents} events) reached for your ${quota.planName} plan. Upgrade your subscription to create more events.`
        );
      }

      const res = await client.query<{ id: string; slug: string; qr_token: string }>(
        `INSERT INTO public.events (
           photographer_id, title, slug, description, event_date, location,
           privacy, access_pin, template_id, watermark_id, sponsor_name,
           allow_selfie_search, allow_downloads, status
         ) VALUES ($1, $2, $3, $4, COALESCE($5::date, CURRENT_DATE), $6, $7, $8, $9, $10, $11, $12, $13, 'active')
         RETURNING *`,
        [
          photographerId,
          parsed.data.title.trim(),
          slugify(parsed.data.title),
          parsed.data.description?.trim() ?? null,
          parsed.data.eventDate || null,
          parsed.data.location?.trim() ?? null,
          parsed.data.privacy,
          parsed.data.accessPin || null,
          parsed.data.templateId || "11111111-1111-1111-1111-111111111101",
          parsed.data.watermarkId || null,
          parsed.data.sponsorName || null,
          parsed.data.allowSelfieSearch,
          parsed.data.allowDownloads,
        ]
      );
      return res.rows[0] ?? null;
    });

    if (!ev) {
      return NextResponse.json({ error: "Failed to create event" }, { status: 500 });
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const eventUrl = `${appUrl}/events/${ev.id}`;
    const qrDataUrl = await QRCode.toDataURL(eventUrl, { width: 280, margin: 1 });

    await writeAuditLog({
      actorUserId: session.userId,
      action: "event.created",
      resourceType: "event",
      resourceId: ev.id,
      details: { title: parsed.data.title, privacy: parsed.data.privacy },
    });

    return NextResponse.json({ event: ev, eventUrl, qrDataUrl }, { status: 201 });
  } catch (err) {
    if (err instanceof QuotaError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Create event error:", err);
    return NextResponse.json({ error: "Failed to create event" }, { status: 500 });
  }
}
