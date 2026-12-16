import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  try {
    const body = (await req.json()) as { inviteCode?: string; qrToken?: string; message?: string };
    const code = body.inviteCode?.trim();
    const qr = body.qrToken?.trim();

    if (!code && !qr) {
      return NextResponse.json({ error: "Invite code or QR token is required" }, { status: 400 });
    }

    const group = await dbQueryOne<{
      id: string;
      owner_id: string;
      name: string;
      group_type: string;
      require_approval: boolean;
    }>(
      `SELECT id, owner_id, name, group_type, require_approval
       FROM public.groups
       WHERE ($1::text IS NOT NULL AND invite_code = $1)
          OR ($2::text IS NOT NULL AND qr_token = $2)
       LIMIT 1`,
      [code || null, qr || null],
      { role: "service_role" }
    );

    if (!group) {
      return NextResponse.json({ error: "Group invitation not found" }, { status: 404 });
    }

    const existingMember = await dbQueryOne<{ id: string; is_blocked: boolean }>(
      `SELECT id, is_blocked FROM public.group_members WHERE group_id = $1 AND user_id = $2`,
      [group.id, session.userId],
      { role: "service_role" }
    );

    if (existingMember?.is_blocked) {
      return NextResponse.json({ error: "You have been blocked from this group" }, { status: 403 });
    }

    if (existingMember) {
      return NextResponse.json({ joined: true, status: "already_member", groupId: group.id, groupName: group.name });
    }

    if (group.group_type === "private" && group.require_approval) {
      await dbQuery(
        `INSERT INTO public.access_requests (requester_id, target_type, target_id, message, status)
         VALUES ($1, 'group', $2, $3, 'pending')
         ON CONFLICT (requester_id, target_type, target_id) DO UPDATE SET status = 'pending', message = EXCLUDED.message`,
        [session.userId, group.id, body.message || "Requesting access to group photos"],
        { role: "service_role" }
      );

      await createNotification({
        userId: group.owner_id,
        type: "access_request",
        title: "New Group Access Request",
        message: `${session.fullName} requested to join "${group.name}".`,
        linkUrl: `/groups/${group.id}`,
      });

      return NextResponse.json({
        joined: false,
        status: "pending_approval",
        groupId: group.id,
        groupName: group.name,
      });
    }

    await dbQuery(
      `INSERT INTO public.group_members (group_id, user_id, role, access_level)
       VALUES ($1, $2, 'member', 'full')`,
      [group.id, session.userId],
      { role: "service_role" }
    );

    return NextResponse.json({
      joined: true,
      status: "joined",
      groupId: group.id,
      groupName: group.name,
    });
  } catch (err) {
    console.error("Group join error:", err);
    return NextResponse.json({ error: "Failed to join group" }, { status: 500 });
  }
}
