import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { processPhotoWithAi } from "@/lib/ai/client";
import { readObjectBuffer } from "@/lib/storage";
import { createNotification } from "@/lib/notifications";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { id: eventId } = await context.params;

  const event = await dbQueryOne<{ id: string; title: string; user_id: string }>(
    `SELECT e.id, e.title, p.user_id
     FROM public.events e
     JOIN public.photographers p ON p.id = e.photographer_id
     WHERE e.id = $1`,
    [eventId],
    { role: "service_role" }
  );

  if (!event || (event.user_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Event not found or unauthorized" }, { status: 404 });
  }

  const body = (await req.json().catch(() => ({}))) as { rescanAll?: boolean };
  const photosRes = await dbQuery<{
    id: string;
    original_filename: string;
    compressed_storage_key: string | null;
    original_storage_key: string;
  }>(
    body.rescanAll
      ? `SELECT id, original_filename, compressed_storage_key, original_storage_key FROM public.photos WHERE event_id = $1 AND status = 'active'`
      : `SELECT id, original_filename, compressed_storage_key, original_storage_key FROM public.photos WHERE event_id = $1 AND status = 'active' AND ai_status IN ('pending', 'failed')`,
    [eventId],
    { role: "service_role" }
  );

  let scanned = 0;
  let totalFaces = 0;
  let totalMatches = 0;
  const notifiedUsers = new Set<string>();

  for (const photo of photosRes.rows) {
    try {
      const buf = await readObjectBuffer(photo.compressed_storage_key || photo.original_storage_key);
      const ai = await processPhotoWithAi({
        photoId: photo.id,
        imageBuffer: buf,
        filename: photo.original_filename,
        mimeType: "image/jpeg",
      });
      scanned += 1;
      totalFaces += ai.faces_detected;
      totalMatches += ai.profile_matches_count;
      ai.matched_user_ids.forEach((uid) => notifiedUsers.add(uid));
    } catch (err) {
      console.error(`Scan failed for ${photo.id}:`, err);
    }
  }

  for (const uid of notifiedUsers) {
    await createNotification({
      userId: uid,
      type: "photo_match",
      title: `New Matches in ${event.title}`,
      message: `AI face scan finished for "${event.title}". Open My Photos to view your matched shots.`,
      linkUrl: "/my-photos",
    });
  }

  return NextResponse.json({
    scanned,
    totalFaces,
    totalMatches,
  });
}
