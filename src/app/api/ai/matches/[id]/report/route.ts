import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, writeAuditLog } from "@/lib/db";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { id } = await context.params;

  const body = (await req.json().catch(() => ({}))) as { reason?: string };

  await dbQuery(
    `UPDATE public.photo_matches
     SET status = 'reported_incorrect', report_reason = $3
     WHERE (id = $1 OR photo_id = $1) AND user_id = $2`,
    [id, session.userId, body.reason || "Not me in this photo"],
    { userId: session.userId, role: session.role }
  );

  await writeAuditLog({
    actorUserId: session.userId,
    action: "ai.incorrect_match_reported",
    resourceType: "photo_match",
    resourceId: id,
    details: { reason: body.reason || "Not me" },
  });

  return NextResponse.json({ ok: true });
}
