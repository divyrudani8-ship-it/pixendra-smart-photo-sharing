import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { id: photoId } = await context.params;

  const existing = await dbQueryOne<{ id: string }>(
    `SELECT id FROM public.favorites WHERE user_id = $1 AND photo_id = $2`,
    [session.userId, photoId],
    { role: "service_role" }
  );

  if (existing) {
    await dbQuery(`DELETE FROM public.favorites WHERE id = $1`, [existing.id], { role: "service_role" });
    return NextResponse.json({ favorited: false });
  }

  await dbQuery(
    `INSERT INTO public.favorites (user_id, photo_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [session.userId, photoId],
    { role: "service_role" }
  );
  return NextResponse.json({ favorited: true });
}
