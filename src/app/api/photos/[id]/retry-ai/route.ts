import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQueryOne } from "@/lib/db";
import { enqueuePhotoAiJob } from "@/lib/jobs/worker";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { id: photoId } = await context.params;

  const photo = await dbQueryOne<{
    id: string;
    compressed_storage_key: string | null;
    original_storage_key: string;
    original_filename: string;
  }>(
    `SELECT id, compressed_storage_key, original_storage_key, original_filename FROM public.photos WHERE id = $1`,
    [photoId],
    { role: "service_role" }
  );

  if (!photo) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  const jobId = await enqueuePhotoAiJob(
    photo.id,
    photo.compressed_storage_key || photo.original_storage_key,
    photo.original_filename,
    "image/jpeg"
  );

  return NextResponse.json({ ok: true, jobId });
}
