import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { checkAiHealth } from "@/lib/ai/client";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const stats = await dbQueryOne(
    `SELECT
       (SELECT COUNT(*)::int FROM public.users WHERE status != 'deleted') AS total_users,
       (SELECT COUNT(*)::int FROM public.photographers) AS total_photographers,
       (SELECT COUNT(*)::int FROM public.events) AS total_events,
       (SELECT COUNT(*)::int FROM public.albums) AS total_albums,
       (SELECT COUNT(*)::int FROM public.photos WHERE status != 'deleted') AS total_photos,
       (SELECT COALESCE(SUM(size_bytes), 0)::text FROM public.photos WHERE status != 'deleted') AS total_storage_bytes,
       (SELECT COUNT(*)::int FROM public.subscriptions WHERE status = 'active') AS active_subscriptions,
       (SELECT COALESCE(SUM(amount_cents), 0)::int FROM public.payments WHERE status = 'captured') AS total_revenue_cents,
       (SELECT COUNT(*)::int FROM public.photo_matches WHERE status = 'reported_incorrect') AS reported_matches_count,
       (SELECT COUNT(*)::int FROM public.background_jobs WHERE status = 'failed') AS failed_jobs_count`,
    [],
    { role: "service_role" }
  );

  const recentAudit = await dbQuery(
    `SELECT al.*, u.email AS actor_email
     FROM public.audit_logs al
     LEFT JOIN public.users u ON u.id = al.actor_user_id
     ORDER BY al.created_at DESC
     LIMIT 15`,
    [],
    { role: "service_role" }
  );

  const aiHealth = await checkAiHealth();

  return NextResponse.json({
    stats: stats
      ? { ...stats, total_storage_bytes: Number(stats.total_storage_bytes) }
      : null,
    recentAudit: recentAudit.rows,
    aiHealth,
  });
}
