import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { id: eventId } = await context.params;

  const event = await dbQueryOne<{ id: string; user_id: string }>(
    `SELECT e.id, p.user_id FROM public.events e JOIN public.photographers p ON p.id = e.photographer_id WHERE e.id = $1`,
    [eventId],
    { role: "service_role" }
  );
  if (!event || (event.user_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Event not found or unauthorized" }, { status: 404 });
  }

  const body = (await req.json()) as {
    mode?: "manual" | "auto_by_date";
    name?: string;
    albumId?: string | null;
    folderDate?: string | null;
  };

  if (body.mode === "auto_by_date") {
    // Automatically group unfoldered event photos into date-named folders
    const dates = await dbQuery<{ photo_date: string }>(
      `SELECT DISTINCT DATE(COALESCE(captured_at, created_at))::text AS photo_date
       FROM public.photos
       WHERE event_id = $1 AND folder_id IS NULL AND status = 'active'`,
      [eventId],
      { role: "service_role" }
    );

    let foldersCreated = 0;
    for (const d of dates.rows) {
      let folder = await dbQueryOne<{ id: string }>(
        `SELECT id FROM public.folders WHERE event_id = $1 AND folder_date = $2::date LIMIT 1`,
        [eventId, d.photo_date],
        { role: "service_role" }
      );
      if (!folder) {
        folder = await dbQueryOne<{ id: string }>(
          `INSERT INTO public.folders (event_id, album_id, name, auto_detected, folder_date)
           VALUES ($1, $2, $3, TRUE, $4::date)
           RETURNING id`,
          [eventId, body.albumId ?? null, `Day ${d.photo_date}`, d.photo_date],
          { role: "service_role" }
        );
        foldersCreated += 1;
      }
      if (folder) {
        await dbQuery(
          `UPDATE public.photos SET folder_id = $1
           WHERE event_id = $2 AND folder_id IS NULL AND DATE(COALESCE(captured_at, created_at)) = $3::date`,
          [folder.id, eventId, d.photo_date],
          { role: "service_role" }
        );
      }
    }
    return NextResponse.json({ ok: true, foldersCreated });
  }

  if (!body.name?.trim()) {
    return NextResponse.json({ error: "Folder name is required" }, { status: 400 });
  }

  const folder = await dbQueryOne(
    `INSERT INTO public.folders (event_id, album_id, name, auto_detected, folder_date)
     VALUES ($1, $2, $3, FALSE, $4::date)
     RETURNING *`,
    [eventId, body.albumId ?? null, body.name.trim(), body.folderDate ?? null],
    { role: "service_role" }
  );

  return NextResponse.json({ folder }, { status: 201 });
}
