import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQueryOne, withDbContext } from "@/lib/db";
import { enqueuePhotoAiJob } from "@/lib/jobs/worker";
import { createNotification } from "@/lib/notifications";
import {
  adjustPhotographerStorage,
  getLockedPhotographerQuota,
  getPlatformMaxFileSizeBytes,
  QuotaError,
} from "@/lib/plans/quotas";
import { getSignedReadUrl, processUploadedImage, putObject } from "@/lib/storage";

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/quicktime", "video/webm"]);
const MAX_FILES_PER_REQUEST = 50;

interface PreparedMediaItem {
  kind: "photo" | "video";
  filename: string;
  mimeType: string;
  relPath: string;
  sha256: string;
  sizeBytes: number;
  originalBuffer: Buffer;
  compressedBuffer?: Buffer;
  thumbnailBuffer?: Buffer;
  width?: number;
  height?: number;
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  try {
    const formData = await req.formData();
    const files = formData.getAll("files").filter((f): f is File => f instanceof File);
    const eventId = formData.get("eventId") ? String(formData.get("eventId")) : null;
    const groupId = formData.get("groupId") ? String(formData.get("groupId")) : null;
    const albumId = formData.get("albumId") ? String(formData.get("albumId")) : null;
    const folderIdParam = formData.get("folderId") ? String(formData.get("folderId")) : null;
    const folderPathsRaw = formData.getAll("folderPaths").map(String);
    const applyWatermark = String(formData.get("applyWatermark") || "false") === "true";
    const priceCents = Math.max(0, Number(formData.get("priceCents") || 0));

    if (files.length === 0) {
      return NextResponse.json({ error: "At least one file is required" }, { status: 400 });
    }
    if (files.length > MAX_FILES_PER_REQUEST) {
      return NextResponse.json(
        { error: `Maximum ${MAX_FILES_PER_REQUEST} files allowed per upload request (received ${files.length}).` },
        { status: 400 }
      );
    }
    if (!eventId && !groupId) {
      return NextResponse.json({ error: "Target eventId or groupId is required" }, { status: 400 });
    }

    // Rule 1: Check platform maxFileSizeMb BEFORE reading/saving any file
    const policy = await withDbContext({ role: "service_role" }, (c) => getPlatformMaxFileSizeBytes(c));
    for (const file of files) {
      if (file.size > policy.maxFileSizeBytes) {
        return NextResponse.json(
          {
            error: `File "${file.name}" (${(file.size / (1024 * 1024)).toFixed(
              1
            )} MB) exceeds the maximum allowed size of ${policy.maxFileSizeMb} MB.`,
          },
          { status: 413 }
        );
      }
    }

    // Resolve event ownership & watermark settings
    let watermarkText: string | null = null;
    let photographerId: string | null = session.photographerId ?? null;
    if (eventId) {
      const ev = await dbQueryOne<{
        photographer_id: string;
        user_id: string;
        studio_name: string | null;
        wm_text: string | null;
      }>(
        `SELECT e.photographer_id, ph.user_id, bp.studio_name, w.text_content AS wm_text
         FROM public.events e
         JOIN public.photographers ph ON ph.id = e.photographer_id
         LEFT JOIN public.business_profiles bp ON bp.photographer_id = ph.id
         LEFT JOIN public.watermarks w ON w.id = e.watermark_id
         WHERE e.id = $1`,
        [eventId],
        { role: "service_role" }
      );
      if (!ev) {
        return NextResponse.json({ error: "Event not found" }, { status: 404 });
      }
      if (ev.user_id !== session.userId && session.role !== "admin") {
        return NextResponse.json({ error: "Only the event photographer can upload to this event" }, { status: 403 });
      }
      photographerId = ev.photographer_id;
      if (applyWatermark) {
        watermarkText = ev.wm_text || ev.studio_name || "PIXSENDRA";
      }
    } else if (!photographerId && session.role === "photographer") {
      const ph = await dbQueryOne<{ id: string }>(
        `SELECT id FROM public.photographers WHERE user_id = $1`,
        [session.userId],
        { role: "service_role" }
      );
      photographerId = ph?.id ?? null;
    }

    // Prepare buffers and sharp variants in memory before locking DB row
    const preparedItems: PreparedMediaItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const relPath = folderPathsRaw[i] || "";
      const buffer = Buffer.from(await file.arrayBuffer());

      // Also verify decoded byte length against maxFileSizeBytes
      if (buffer.length > policy.maxFileSizeBytes) {
        return NextResponse.json(
          { error: `File "${file.name}" exceeds the ${policy.maxFileSizeMb} MB limit.` },
          { status: 413 }
        );
      }

      if (ALLOWED_VIDEO_TYPES.has(file.type)) {
        const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
        preparedItems.push({
          kind: "video",
          filename: file.name,
          mimeType: file.type,
          relPath,
          sha256,
          sizeBytes: buffer.length,
          originalBuffer: buffer,
        });
      } else if (ALLOWED_IMAGE_TYPES.has(file.type)) {
        const variants = await processUploadedImage(buffer, watermarkText);
        preparedItems.push({
          kind: "photo",
          filename: file.name,
          mimeType: file.type,
          relPath,
          sha256: variants.sha256,
          sizeBytes: variants.originalBuffer.length,
          originalBuffer: variants.originalBuffer,
          compressedBuffer: variants.compressedBuffer,
          thumbnailBuffer: variants.thumbnailBuffer,
          width: variants.width,
          height: variants.height,
        });
      }
    }

    const aiJobsToQueue: Array<{ photoId: string; compKey: string; filename: string }> = [];

    // Single atomic DB transaction: lock photographer row, enforce storage & monthly limits, write files & DB rows
    const txResult = await withDbContext({ role: "service_role" }, async (client) => {
      const quota = photographerId ? await getLockedPhotographerQuota(client, photographerId) : null;

      // Determine which items are non-duplicates inside this transaction
      const itemsToStore: Array<PreparedMediaItem & { duplicateId?: string }> = [];
      let newBytesToAdd = 0;
      let newPhotosCount = 0;

      for (const item of preparedItems) {
        if (item.kind === "photo") {
          const dupRes = await client.query<{ id: string }>(
            `SELECT id FROM public.photos
             WHERE sha256_hash = $1 AND ($2::uuid IS NULL OR event_id = $2) AND ($3::uuid IS NULL OR group_id = $3) AND status = 'active'
             LIMIT 1`,
            [item.sha256, eventId, groupId]
          );
          if (dupRes.rows[0]) {
            itemsToStore.push({ ...item, duplicateId: dupRes.rows[0].id });
            continue;
          }
          newPhotosCount += 1;
        }
        newBytesToAdd += item.sizeBytes;
        itemsToStore.push(item);
      }

      // Rule 2 & Rule 3: Enforce storage limit and monthly upload limit BEFORE saving any file
      if (quota) {
        if (quota.storageUsedBytes + newBytesToAdd > quota.storageLimitBytes) {
          const remainingMb = Math.max(0, (quota.storageLimitBytes - quota.storageUsedBytes) / (1024 * 1024)).toFixed(2);
          throw new QuotaError(
            402,
            `Storage quota exceeded for your ${quota.planName} plan. Only ${remainingMb} MB remaining; upgrade your plan or delete unused photos.`
          );
        }

        if (quota.monthlyUploadsUsed + newPhotosCount > quota.monthlyUploadLimit) {
          throw new QuotaError(
            402,
            `Monthly upload limit (${quota.monthlyUploadLimit} photos) reached for your ${quota.planName} plan (${quota.monthlyUploadsUsed} uploaded this month). Upgrade your plan to upload more.`
          );
        }
      }

      const uploadedResults: Array<{
        id: string;
        filename: string;
        kind: "photo" | "video";
        duplicate?: boolean;
        thumbnailUrl?: string;
        aiJobId?: string | null;
      }> = [];

      for (const item of itemsToStore) {
        if (item.duplicateId) {
          uploadedResults.push({
            id: item.duplicateId,
            filename: item.filename,
            kind: "photo",
            duplicate: true,
          });
          continue;
        }

        // Auto-detect folder from webkitRelativePath if provided
        let targetFolderId = folderIdParam;
        if (!targetFolderId && item.relPath && item.relPath.includes("/") && eventId) {
          const folderName = item.relPath.split("/")[0]?.trim();
          if (folderName) {
            const folderLookup = await client.query<{ id: string }>(
              `SELECT id FROM public.folders WHERE event_id = $1 AND name = $2 LIMIT 1`,
              [eventId, folderName]
            );
            let folderRow = folderLookup.rows[0];
            if (!folderRow) {
              const createdFolder = await client.query<{ id: string }>(
                `INSERT INTO public.folders (event_id, album_id, name, auto_detected)
                 VALUES ($1, $2, $3, TRUE) RETURNING id`,
                [eventId, albumId, folderName]
              );
              folderRow = createdFolder.rows[0];
            }
            targetFolderId = folderRow?.id ?? null;
          }
        }

        if (item.kind === "video") {
          const vidKey = `videos/${eventId || groupId}/${Date.now()}-${item.filename.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
          await putObject(vidKey, item.originalBuffer, item.mimeType);
          const videoRes = await client.query<{ id: string }>(
            `INSERT INTO public.videos (event_id, album_id, folder_id, uploaded_by, title, storage_key, mime_type, size_bytes)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING id`,
            [eventId, albumId, targetFolderId, session.userId, item.filename, vidKey, item.mimeType, item.sizeBytes]
          );
          if (videoRes.rows[0]) {
            uploadedResults.push({ id: videoRes.rows[0].id, filename: item.filename, kind: "video" });
          }
          continue;
        }

        const basePrefix = `photos/${eventId || groupId}/${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
        const ext = item.mimeType === "image/png" ? "png" : item.mimeType === "image/webp" ? "webp" : "jpg";
        const origKey = `${basePrefix}/original.${ext}`;
        const compKey = `${basePrefix}/compressed.jpg`;
        const thumbKey = `${basePrefix}/thumb.jpg`;

        await Promise.all([
          putObject(origKey, item.originalBuffer, item.mimeType),
          putObject(compKey, item.compressedBuffer!, "image/jpeg"),
          putObject(thumbKey, item.thumbnailBuffer!, "image/jpeg"),
        ]);

        const photoRes = await client.query<{ id: string }>(
          `INSERT INTO public.photos (
             event_id, group_id, album_id, folder_id, uploaded_by,
             original_filename, original_storage_key, compressed_storage_key, thumbnail_storage_key,
             mime_type, size_bytes, width, height, sha256_hash, price_cents, is_for_sale, is_watermarked, ai_status
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'pending')
           RETURNING id`,
          [
            eventId,
            groupId,
            albumId,
            targetFolderId,
            session.userId,
            item.filename,
            origKey,
            compKey,
            thumbKey,
            item.mimeType,
            item.sizeBytes,
            item.width ?? null,
            item.height ?? null,
            item.sha256,
            priceCents,
            priceCents > 0,
            Boolean(watermarkText),
          ]
        );

        const photoId = photoRes.rows[0]?.id;
        if (photoId) {
          aiJobsToQueue.push({ photoId, compKey, filename: item.filename });
          uploadedResults.push({
            id: photoId,
            filename: item.filename,
            kind: "photo",
            thumbnailUrl: await getSignedReadUrl(thumbKey),
          });
        }
      }

      if (photographerId && newBytesToAdd > 0) {
        await adjustPhotographerStorage(client, photographerId, newBytesToAdd);
      }

      return uploadedResults;
    });

    // Enqueue async AI jobs after transaction commits so worker reads committed DB rows
    for (const j of aiJobsToQueue) {
      const jobId = await enqueuePhotoAiJob(j.photoId, j.compKey, j.filename, "image/jpeg");
      const target = txResult.find((r) => r.id === j.photoId);
      if (target) target.aiJobId = jobId;
    }

    if (txResult.length > 0) {
      await createNotification({
        userId: session.userId,
        type: "upload_complete",
        title: "Upload Complete",
        message: `Processed ${txResult.length} file(s). AI face indexing is running in the background.`,
        linkUrl: eventId ? `/studio/events/${eventId}` : `/groups/${groupId}`,
      });
    }

    return NextResponse.json({
      uploadedCount: txResult.filter((r) => !r.duplicate).length,
      duplicateCount: txResult.filter((r) => r.duplicate).length,
      items: txResult,
    });
  } catch (err) {
    if (err instanceof QuotaError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Upload error:", err);
    return NextResponse.json({ error: "Photo upload failed" }, { status: 500 });
  }
}
