import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const photog = await dbQueryOne<{ id: string; storage_used_bytes: string; storage_limit_bytes: string }>(
    `SELECT id, storage_used_bytes::text, storage_limit_bytes::text FROM public.photographers WHERE user_id = $1`,
    [session.userId],
    { role: "service_role" }
  );
  if (!photog) return NextResponse.json({ error: "Photographer not found" }, { status: 404 });

  const byEvent = await dbQuery(
    `SELECT e.id, e.title, e.event_date, e.view_count,
            COUNT(DISTINCT p.id)::int AS photos_count,
            COALESCE(SUM(p.download_count), 0)::int AS downloads_count,
            COUNT(DISTINCT pm.user_id)::int AS matched_guests
     FROM public.events e
     LEFT JOIN public.photos p ON p.event_id = e.id AND p.status = 'active'
     LEFT JOIN public.photo_matches pm ON pm.event_id = e.id AND pm.status = 'matched'
     WHERE e.photographer_id = $1
     GROUP BY e.id
     ORDER BY e.event_date DESC`,
    [photog.id],
    { role: "service_role" }
  );

  const metricBreakdown = await dbQuery(
    `SELECT metric_type, COUNT(*)::int AS count
     FROM public.analytics
     WHERE photographer_id = $1
     GROUP BY metric_type`,
    [photog.id],
    { role: "service_role" }
  );

  const revenueRes = await dbQueryOne<{ total_cents: number; order_count: number }>(
    `SELECT COALESCE(SUM(total_cents), 0)::int AS total_cents, COUNT(*)::int AS order_count
     FROM public.orders
     WHERE seller_photographer_id = $1 AND status = 'paid'`,
    [photog.id],
    { role: "service_role" }
  );

  return NextResponse.json({
    storageUsedBytes: Number(photog.storage_used_bytes),
    storageLimitBytes: Number(photog.storage_limit_bytes),
    byEvent: byEvent.rows,
    metricBreakdown: metricBreakdown.rows,
    revenue: revenueRes,
  });
}
