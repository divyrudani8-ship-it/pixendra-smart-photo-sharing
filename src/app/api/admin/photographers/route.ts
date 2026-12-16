import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, writeAuditLog } from "@/lib/db";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const rows = await dbQuery(
    `SELECT p.id, p.user_id, p.studio_slug, p.verification_status, p.specialty,
            p.storage_used_bytes::text, p.storage_limit_bytes::text, p.created_at,
            bp.studio_name, bp.contact_email, bp.contact_phone,
            u.email, u.status AS user_status, up.full_name,
            (SELECT COUNT(*)::int FROM public.events e WHERE e.photographer_id = p.id) AS event_count
     FROM public.photographers p
     JOIN public.users u ON u.id = p.user_id
     LEFT JOIN public.user_profiles up ON up.user_id = u.id
     LEFT JOIN public.business_profiles bp ON bp.photographer_id = p.id
     ORDER BY p.created_at DESC`,
    [],
    { role: "service_role" }
  );

  return NextResponse.json({
    photographers: rows.rows.map((r) => ({
      ...r,
      storage_used_bytes: Number(r.storage_used_bytes),
      storage_limit_bytes: Number(r.storage_limit_bytes),
    })),
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const body = (await req.json()) as {
    photographerId: string;
    verificationStatus?: "pending" | "verified" | "rejected" | "suspended";
    storageLimitBytes?: number;
  };

  if (!body.photographerId) return NextResponse.json({ error: "photographerId required" }, { status: 400 });

  await dbQuery(
    `UPDATE public.photographers
     SET verification_status = COALESCE($2, verification_status),
         storage_limit_bytes = COALESCE($3, storage_limit_bytes)
     WHERE id = $1`,
    [body.photographerId, body.verificationStatus ?? null, body.storageLimitBytes ?? null],
    { role: "service_role" }
  );

  await writeAuditLog({
    actorUserId: session.userId,
    action: "admin.photographer_updated",
    resourceType: "photographer",
    resourceId: body.photographerId,
    details: { verificationStatus: body.verificationStatus },
  });

  return NextResponse.json({ ok: true });
}
