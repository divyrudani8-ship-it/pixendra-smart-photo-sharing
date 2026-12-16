import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const res = await dbQuery(
    `SELECT id, type, title, message, link_url, metadata, is_read, created_at
     FROM public.notifications
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 60`,
    [session.userId],
    { userId: session.userId, role: session.role }
  );

  const unreadCount = res.rows.filter((r) => !r.is_read).length;
  return NextResponse.json({ notifications: res.rows, unreadCount });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const body = (await req.json().catch(() => ({}))) as { notificationId?: string; markAll?: boolean };
  if (body.markAll) {
    await dbQuery(
      `UPDATE public.notifications SET is_read = TRUE WHERE user_id = $1`,
      [session.userId],
      { userId: session.userId, role: session.role }
    );
  } else if (body.notificationId) {
    await dbQuery(
      `UPDATE public.notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2`,
      [body.notificationId, session.userId],
      { userId: session.userId, role: session.role }
    );
  }
  return NextResponse.json({ ok: true });
}
