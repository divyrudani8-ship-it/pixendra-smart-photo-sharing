import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { getSignedReadUrl } from "@/lib/storage";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { id } = await context.params;

  const group = await dbQueryOne(
    `SELECT * FROM public.groups WHERE id = $1`,
    [id],
    { role: "service_role" }
  );
  if (!group) {
    return NextResponse.json({ error: "Group not found" }, { status: 404 });
  }

  const membership = await dbQueryOne<{ role: string; access_level: string; is_blocked: boolean; is_close_friend: boolean }>(
    `SELECT role, access_level, is_blocked, is_close_friend FROM public.group_members WHERE group_id = $1 AND user_id = $2`,
    [id, session.userId],
    { role: "service_role" }
  );

  if (membership?.is_blocked) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }

  if (group.group_type !== "public" && !membership && session.role !== "admin") {
    return NextResponse.json({ error: "Membership required to view this group" }, { status: 403 });
  }

  const members = await dbQuery(
    `SELECT gm.id, gm.user_id, gm.role, gm.access_level, gm.is_close_friend, gm.is_blocked, gm.anonymous_mode, gm.joined_at,
            up.full_name, u.email
     FROM public.group_members gm
     JOIN public.users u ON u.id = gm.user_id
     LEFT JOIN public.user_profiles up ON up.user_id = u.id
     WHERE gm.group_id = $1
     ORDER BY gm.joined_at ASC`,
    [id],
    { role: "service_role" }
  );

  const accessRequests =
    group.owner_id === session.userId || membership?.role === "owner" || session.role === "admin"
      ? (
          await dbQuery(
            `SELECT ar.*, up.full_name, u.email
             FROM public.access_requests ar
             JOIN public.users u ON u.id = ar.requester_id
             LEFT JOIN public.user_profiles up ON up.user_id = u.id
             WHERE ar.target_type = 'group' AND ar.target_id = $1 AND ar.status = 'pending'`,
            [id],
            { role: "service_role" }
          )
        ).rows
      : [];

  // If member has partial access, show only photos matched to them or uploaded by them
  const isPartial = membership?.access_level === "partial" && group.owner_id !== session.userId;
  const photosRes = await dbQuery<{
    id: string;
    original_filename: string;
    compressed_storage_key: string | null;
    original_storage_key: string;
    thumbnail_storage_key: string | null;
    width: number | null;
    height: number | null;
    created_at: string;
  }>(
    isPartial
      ? `SELECT p.* FROM public.photos p
         WHERE p.group_id = $1 AND p.status = 'active'
           AND (p.uploaded_by = $2 OR EXISTS (SELECT 1 FROM public.photo_matches pm WHERE pm.photo_id = p.id AND pm.user_id = $2))
         ORDER BY p.created_at DESC`
      : `SELECT p.* FROM public.photos p WHERE p.group_id = $1 AND p.status = 'active' ORDER BY p.created_at DESC`,
    isPartial ? [id, session.userId] : [id],
    { role: "service_role" }
  );

  const photos = await Promise.all(
    photosRes.rows.map(async (p) => ({
      id: p.id,
      originalFilename: p.original_filename,
      signedUrl: await getSignedReadUrl(p.compressed_storage_key || p.original_storage_key),
      thumbnailUrl: await getSignedReadUrl(p.thumbnail_storage_key || p.compressed_storage_key || p.original_storage_key),
      width: p.width,
      height: p.height,
      createdAt: p.created_at,
    }))
  );

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const joinUrl = `${appUrl}/join/${group.invite_code}`;
  const qrDataUrl = await QRCode.toDataURL(joinUrl, { width: 240, margin: 1 });

  return NextResponse.json({
    group,
    membership,
    members: members.rows,
    accessRequests,
    photos,
    joinUrl,
    qrDataUrl,
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { id } = await context.params;

  const group = await dbQueryOne<{ owner_id: string }>(
    `SELECT owner_id FROM public.groups WHERE id = $1`,
    [id],
    { role: "service_role" }
  );
  if (!group || (group.owner_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Only the group owner can update settings" }, { status: 403 });
  }

  const body = (await req.json()) as {
    groupType?: string;
    closeFriendsOnly?: boolean;
    anonymousViewing?: boolean;
    requireApproval?: boolean;
    name?: string;
    description?: string;
  };

  await dbQuery(
    `UPDATE public.groups
     SET name = COALESCE($2, name),
         description = COALESCE($3, description),
         group_type = COALESCE($4, group_type),
         close_friends_only = COALESCE($5, close_friends_only),
         anonymous_viewing = COALESCE($6, anonymous_viewing),
         require_approval = COALESCE($7, require_approval)
     WHERE id = $1`,
    [
      id,
      body.name ?? null,
      body.description ?? null,
      body.groupType ?? null,
      body.closeFriendsOnly ?? null,
      body.anonymousViewing ?? null,
      body.requireApproval ?? null,
    ],
    { role: "service_role" }
  );

  return NextResponse.json({ ok: true });
}
