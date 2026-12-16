import { dbQuery, dbQueryOne } from "@/lib/db";
import { processPhotoWithAi } from "@/lib/ai/client";
import { readObjectBuffer } from "@/lib/storage";
import { createNotification } from "@/lib/notifications";

export async function enqueuePhotoAiJob(photoId: string, storageKey: string, filename: string, mimeType: string) {
  const job = await dbQueryOne<{ id: string }>(
    `INSERT INTO public.background_jobs (job_type, payload, status)
     VALUES ('process_photo_ai', $1::jsonb, 'queued')
     RETURNING id`,
    [JSON.stringify({ photoId, storageKey, filename, mimeType })],
    { role: "service_role" }
  );

  // Trigger async background execution without blocking the HTTP response
  if (job?.id) {
    void runPhotoAiJob(job.id, photoId, storageKey, filename, mimeType);
  }
  return job?.id ?? null;
}

export async function runPhotoAiJob(
  jobId: string,
  photoId: string,
  storageKey: string,
  filename: string,
  mimeType: string
): Promise<{ ok: boolean; facesDetected: number; error?: string }> {
  await dbQuery(
    `UPDATE public.background_jobs SET status = 'running', attempts = attempts + 1 WHERE id = $1`,
    [jobId],
    { role: "service_role" }
  );
  await dbQuery(
    `UPDATE public.photos SET ai_status = 'processing' WHERE id = $1`,
    [photoId],
    { role: "service_role" }
  );

  try {
    const buffer = await readObjectBuffer(storageKey);
    const aiResult = await processPhotoWithAi({
      photoId,
      imageBuffer: buffer,
      filename,
      mimeType,
    });

    await dbQuery(
      `UPDATE public.background_jobs SET status = 'completed' WHERE id = $1`,
      [jobId],
      { role: "service_role" }
    );

    // Notify matched guests
    for (const userId of aiResult.matched_user_ids) {
      await createNotification({
        userId,
        type: "photo_match",
        title: "New AI Photo Match Found!",
        message: `You were recognized in a newly uploaded event photograph (${filename}).`,
        linkUrl: "/my-photos",
        metadata: { photoId },
      });
    }

    return { ok: true, facesDetected: aiResult.faces_detected };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown AI processing error";
    await dbQuery(
      `UPDATE public.background_jobs SET status = 'failed', last_error = $2 WHERE id = $1`,
      [jobId, msg],
      { role: "service_role" }
    );
    await dbQuery(
      `UPDATE public.photos SET ai_status = 'failed' WHERE id = $1`,
      [photoId],
      { role: "service_role" }
    );
    return { ok: false, facesDetected: 0, error: msg };
  }
}
