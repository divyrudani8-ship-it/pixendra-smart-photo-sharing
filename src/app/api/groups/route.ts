import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQuery, withDbContext } from "@/lib/db";

const createGroupSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional(),
  groupType: z.enum(["personal", "public", "private"]).default("private"),
  closeFriendsOnly: z.boolean().default(false),
  anonymousViewing: z.boolean().default(false),
  requireApproval: z.boolean().default(true),
  eventId: z.string().uuid().optional().nullable(),
});

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const myGroups = await dbQuery(
    `SELECT g.*, gm.role AS member_role, gm.access_level, gm.is_close_friend, gm.anonymous_mode,
            (SELECT COUNT(*) FROM public.group_members m WHERE m.group_id = g.id AND m.is_blocked = FALSE)::int AS member_count,
            (SELECT COUNT(*) FROM public.photos p WHERE p.group_id = g.id AND p.status = 'active')::int AS photo_count
     FROM public.groups g
     JOIN public.group_members gm ON gm.group_id = g.id AND gm.user_id = $1
     WHERE gm.is_blocked = FALSE
     ORDER BY g.created_at DESC`,
    [session.userId],
    { role: "service_role" }
  );

  const publicGroups = await dbQuery(
    `SELECT g.*,
            (SELECT COUNT(*) FROM public.group_members m WHERE m.group_id = g.id AND m.is_blocked = FALSE)::int AS member_count,
            (SELECT COUNT(*) FROM public.photos p WHERE p.group_id = g.id AND p.status = 'active')::int AS photo_count
     FROM public.groups g
     WHERE g.group_type = 'public'
       AND NOT EXISTS (SELECT 1 FROM public.group_members gm WHERE gm.group_id = g.id AND gm.user_id = $1)
     ORDER BY g.created_at DESC
     LIMIT 20`,
    [session.userId],
    { role: "service_role" }
  );

  return NextResponse.json({
    myGroups: myGroups.rows,
    publicGroups: publicGroups.rows,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  try {
    const body = await req.json();
    const parsed = createGroupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid group input" }, { status: 400 });
    }

    const group = await withDbContext({ role: "service_role" }, async (client) => {
      const res = await client.query(
        `INSERT INTO public.groups (
           owner_id, event_id, name, description, group_type,
           close_friends_only, anonymous_viewing, require_approval
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          session.userId,
          parsed.data.eventId ?? null,
          parsed.data.name.trim(),
          parsed.data.description?.trim() ?? null,
          parsed.data.groupType,
          parsed.data.closeFriendsOnly,
          parsed.data.anonymousViewing,
          parsed.data.groupType === "public" ? false : parsed.data.requireApproval,
        ]
      );
      const created = res.rows[0];
      await client.query(
        `INSERT INTO public.group_members (group_id, user_id, role, access_level, is_close_friend)
         VALUES ($1, $2, 'owner', 'full', TRUE)`,
        [created.id, session.userId]
      );
      return created;
    });

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const joinUrl = `${appUrl}/join/${group.invite_code}`;
    const qrDataUrl = await QRCode.toDataURL(joinUrl, { width: 280, margin: 1 });

    return NextResponse.json({ group, joinUrl, qrDataUrl }, { status: 201 });
  } catch (err) {
    console.error("Create group error:", err);
    return NextResponse.json({ error: "Failed to create group" }, { status: 500 });
  }
}
