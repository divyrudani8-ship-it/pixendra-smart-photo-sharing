import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { id } = await context.params;

  const group = await dbQueryOne<{ owner_id: string; name: string }>(
    `SELECT owner_id, name FROM public.groups WHERE id = $1`,
    [id],
    { role: "service_role" }
  );
  if (!group || (group.owner_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Only group owner can manage members" }, { status: 403 });
  }

  const body = (await req.json()) as {
    action: "update_member" | "approve_request" | "reject_request";
    memberUserId?: string;
    requestId?: string;
    accessLevel?: "full" | "partial";
    isCloseFriend?: boolean;
    isBlocked?: boolean;
  };

  if (body.action === "update_member" && body.memberUserId) {
    await dbQuery(
      `UPDATE public.group_members
       SET access_level = COALESCE($3, access_level),
           is_close_friend = COALESCE($4, is_close_friend),
           is_blocked = COALESCE($5, is_blocked)
       WHERE group_id = $1 AND user_id = $2`,
      [
        id,
        body.memberUserId,
        body.accessLevel ?? null,
        body.isCloseFriend ?? null,
        body.isBlocked ?? null,
      ],
      { role: "service_role" }
    );
    return NextResponse.json({ ok: true });
  }

  if (body.action === "approve_request" && body.requestId) {
    const reqRow = await dbQueryOne<{ requester_id: string; requested_access_level: string }>(
      `UPDATE public.access_requests
       SET status = 'approved', reviewed_by = $2, reviewed_at = NOW()
       WHERE id = $1 AND target_id = $3
       RETURNING requester_id, requested_access_level`,
      [body.requestId, session.userId, id],
      { role: "service_role" }
    );
    if (reqRow) {
      await dbQuery(
        `INSERT INTO public.group_members (group_id, user_id, role, access_level)
         VALUES ($1, $2, 'member', $3)
         ON CONFLICT (group_id, user_id) DO UPDATE SET is_blocked = FALSE, access_level = EXCLUDED.access_level`,
        [id, reqRow.requester_id, body.accessLevel || reqRow.requested_access_level || "full"],
        { role: "service_role" }
      );
      await createNotification({
        userId: reqRow.requester_id,
        type: "group_invite",
        title: "Group Access Approved",
        message: `Your request to join "${group.name}" has been approved!`,
        linkUrl: `/groups/${id}`,
      });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "reject_request" && body.requestId) {
    await dbQuery(
      `UPDATE public.access_requests SET status = 'rejected', reviewed_by = $2, reviewed_at = NOW() WHERE id = $1 AND target_id = $3`,
      [body.requestId, session.userId, id],
      { role: "service_role" }
    );
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Invalid member action" }, { status: 400 });
}
