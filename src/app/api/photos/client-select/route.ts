import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const body = (await req.json()) as {
    eventId: string;
    albumId?: string | null;
    photoId: string;
    notes?: string;
  };

  if (!body.eventId || !body.photoId) {
    return NextResponse.json({ error: "eventId and photoId are required" }, { status: 400 });
  }

  const existing = await dbQueryOne<{ id: string }>(
    `SELECT id FROM public.client_selections WHERE event_id = $1 AND client_user_id = $2 AND photo_id = $3`,
    [body.eventId, session.userId, body.photoId],
    { role: "service_role" }
  );

  if (existing) {
    await dbQuery(`DELETE FROM public.client_selections WHERE id = $1`, [existing.id], { role: "service_role" });
    return NextResponse.json({ selected: false });
  }

  await dbQuery(
    `INSERT INTO public.client_selections (event_id, album_id, client_user_id, photo_id, notes)
     VALUES ($1, $2, $3, $4, $5)`,
    [body.eventId, body.albumId ?? null, session.userId, body.photoId, body.notes ?? null],
    { role: "service_role" }
  );

  return NextResponse.json({ selected: true });
}
