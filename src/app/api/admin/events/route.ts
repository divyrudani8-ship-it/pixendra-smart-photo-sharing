import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, writeAuditLog } from "@/lib/db";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const events = await dbQuery(
    `SELECT e.*, bp.studio_name,
            (SELECT COUNT(*)::int FROM public.albums a WHERE a.event_id = e.id) AS album_count,
            (SELECT COUNT(*)::int FROM public.photos p WHERE p.event_id = e.id AND p.status = 'active') AS photo_count
     FROM public.events e
     JOIN public.photographers ph ON ph.id = e.photographer_id
     LEFT JOIN public.business_profiles bp ON bp.photographer_id = ph.id
     ORDER BY e.created_at DESC
     LIMIT 100`,
    [],
    { role: "service_role" }
  );

  const albums = await dbQuery(
    `SELECT a.*, e.title AS event_title,
            (SELECT COUNT(*)::int FROM public.photos p WHERE p.album_id = a.id) AS photo_count
     FROM public.albums a
     LEFT JOIN public.events e ON e.id = a.event_id
     ORDER BY a.created_at DESC
     LIMIT 100`,
    [],
    { role: "service_role" }
  );

  const reportedMatches = await dbQuery(
    `SELECT pm.*, p.original_filename, u.email AS reporter_email, e.title AS event_title
     FROM public.photo_matches pm
     JOIN public.photos p ON p.id = pm.photo_id
     JOIN public.users u ON u.id = pm.user_id
     LEFT JOIN public.events e ON e.id = pm.event_id
     WHERE pm.status = 'reported_incorrect'
     ORDER BY pm.matched_at DESC
     LIMIT 50`,
    [],
    { role: "service_role" }
  );

  return NextResponse.json({
    events: events.rows,
    albums: albums.rows,
    reportedMatches: reportedMatches.rows,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const body = (await req.json()) as {
    eventId?: string;
    status?: "active" | "draft" | "archived" | "suspended";
    privacy?: "public" | "private" | "invite_only";
    dismissMatchId?: string;
  };

  if (body.eventId) {
    await dbQuery(
      `UPDATE public.events SET status = COALESCE($2, status), privacy = COALESCE($3, privacy) WHERE id = $1`,
      [body.eventId, body.status ?? null, body.privacy ?? null],
      { role: "service_role" }
    );
    await writeAuditLog({
      actorUserId: session.userId,
      action: "admin.event_moderated",
      resourceType: "event",
      resourceId: body.eventId,
      details: { status: body.status, privacy: body.privacy },
    });
  }

  if (body.dismissMatchId) {
    await dbQuery(`UPDATE public.photo_matches SET status = 'dismissed' WHERE id = $1`, [body.dismissMatchId], {
      role: "service_role",
    });
  }

  return NextResponse.json({ ok: true });
}
