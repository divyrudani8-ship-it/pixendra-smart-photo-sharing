import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne, withDbContext } from "@/lib/db";
import { getLockedPhotographerQuota } from "@/lib/plans/quotas";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const photog = await dbQueryOne<{
    id: string;
    studio_slug: string;
    verification_status: string;
    storage_used_bytes: string;
    storage_limit_bytes: string;
    studio_name: string | null;
  }>(
    `SELECT p.id, p.studio_slug, p.verification_status, p.storage_used_bytes::text, p.storage_limit_bytes::text,
            bp.studio_name
     FROM public.photographers p
     LEFT JOIN public.business_profiles bp ON bp.photographer_id = p.id
     WHERE p.user_id = $1`,
    [session.userId],
    { role: "service_role" }
  );

  if (!photog) {
    return NextResponse.json({ error: "Photographer profile not found" }, { status: 404 });
  }

  const stats = await dbQueryOne<{
    total_events: number;
    total_albums: number;
    total_photos: number;
    total_views: number;
    total_downloads: number;
    total_guests: number;
    total_revenue_cents: number;
  }>(
    `SELECT
       (SELECT COUNT(*)::int FROM public.events WHERE photographer_id = $1) AS total_events,
       (SELECT COUNT(*)::int FROM public.albums WHERE photographer_id = $1) AS total_albums,
       (SELECT COUNT(*)::int FROM public.photos ph JOIN public.events e ON e.id = ph.event_id WHERE e.photographer_id = $1 AND ph.status = 'active') AS total_photos,
       (SELECT COALESCE(SUM(e.view_count), 0)::int FROM public.events e WHERE e.photographer_id = $1) AS total_views,
       (SELECT COALESCE(SUM(ph.download_count), 0)::int FROM public.photos ph JOIN public.events e ON e.id = ph.event_id WHERE e.photographer_id = $1) AS total_downloads,
       (SELECT COUNT(DISTINCT gm.user_id)::int FROM public.group_members gm JOIN public.groups g ON g.id = gm.group_id JOIN public.events e ON e.id = g.event_id WHERE e.photographer_id = $1) AS total_guests,
       (SELECT COALESCE(SUM(o.total_cents), 0)::int FROM public.orders o WHERE o.seller_photographer_id = $1 AND o.status = 'paid') AS total_revenue_cents`,
    [photog.id],
    { role: "service_role" }
  );

  const recentEvents = await dbQuery(
    `SELECT id, title, slug, event_date, privacy, view_count, created_at,
            (SELECT COUNT(*)::int FROM public.photos p WHERE p.event_id = events.id AND p.status = 'active') AS photo_count
     FROM public.events
     WHERE photographer_id = $1
     ORDER BY created_at DESC
     LIMIT 6`,
    [photog.id],
    { role: "service_role" }
  );

  const recentActivities = await dbQuery(
    `SELECT metric_type, recorded_at, metadata
     FROM public.analytics
     WHERE photographer_id = $1
     ORDER BY recorded_at DESC
     LIMIT 12`,
    [photog.id],
    { role: "service_role" }
  );

  const usage = await withDbContext({ role: "service_role" }, (c) =>
    getLockedPhotographerQuota(c, photog.id)
  );

  return NextResponse.json({
    photographer: {
      ...photog,
      storageUsedBytes: Number(photog.storage_used_bytes),
      storageLimitBytes: Number(photog.storage_limit_bytes),
    },
    usage,
    stats,
    recentEvents: recentEvents.rows,
    recentActivities: recentActivities.rows,
  });
}
