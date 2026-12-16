import { NextRequest, NextResponse } from "next/server";
import { getClientIp, requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne, writeAuditLog } from "@/lib/db";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { id } = await context.params;

  const existing = await dbQueryOne<{ id: string; user_id: string }>(
    `SELECT id, user_id FROM public.face_profiles WHERE id = $1`,
    [id],
    { userId: session.userId, role: session.role }
  );

  if (!existing || (existing.user_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Face profile not found" }, { status: 404 });
  }

  await dbQuery(`DELETE FROM public.face_profiles WHERE id = $1`, [id], { role: "service_role" });

  await writeAuditLog({
    actorUserId: session.userId,
    action: "biometrics.face_profile_deleted",
    resourceType: "face_profile",
    resourceId: id,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ deleted: true });
}
