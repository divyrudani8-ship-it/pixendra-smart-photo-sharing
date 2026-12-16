import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: photoId } = await context.params;
  const res = await dbQuery(
    `SELECT c.id, c.body, c.created_at, up.full_name, u.role
     FROM public.comments c
     JOIN public.users u ON u.id = c.user_id
     LEFT JOIN public.user_profiles up ON up.user_id = u.id
     WHERE c.photo_id = $1 AND c.status = 'visible'
     ORDER BY c.created_at ASC`,
    [photoId],
    { role: "service_role" }
  );
  return NextResponse.json({ comments: res.rows });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { id: photoId } = await context.params;

  const body = (await req.json()) as { body?: string };
  if (!body.body?.trim()) {
    return NextResponse.json({ error: "Comment body is required" }, { status: 400 });
  }

  const comment = await dbQueryOne(
    `INSERT INTO public.comments (photo_id, user_id, body)
     VALUES ($1, $2, $3)
     RETURNING id, body, created_at`,
    [photoId, session.userId, body.body.trim().slice(0, 600)],
    { role: "service_role" }
  );

  return NextResponse.json({ comment: { ...comment, full_name: session.fullName } }, { status: 201 });
}
