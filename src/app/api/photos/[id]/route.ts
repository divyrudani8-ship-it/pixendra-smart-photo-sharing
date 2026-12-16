import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { withDbContext, writeAuditLog } from "@/lib/db";
import { adjustPhotographerStorage } from "@/lib/plans/quotas";
import { deleteObject } from "@/lib/storage";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { id: photoId } = await context.params;
  const { searchParams } = new URL(req.url);
  const purge = searchParams.get("purge") === "true";

  const outcome = await withDbContext({ role: "service_role" }, async (client) => {
    const res = await client.query<{
      id: string;
      uploaded_by: string;
      size_bytes: string;
      status: string;
      original_storage_key: string;
      compressed_storage_key: string | null;
      thumbnail_storage_key: string | null;
      photographer_id: string | null;
      photographer_user_id: string | null;
    }>(
      `SELECT p.id, p.uploaded_by, p.size_bytes::text, p.status,
              p.original_storage_key, p.compressed_storage_key, p.thumbnail_storage_key,
              e.photographer_id, ph.user_id AS photographer_user_id
       FROM public.photos p
       LEFT JOIN public.events e ON e.id = p.event_id
       LEFT JOIN public.photographers ph ON ph.id = e.photographer_id
       WHERE p.id = $1
       FOR UPDATE OF p`,
      [photoId]
    );

    const photo = res.rows[0];
    if (!photo) {
      return { status: 404 as const, error: "Photo not found" };
    }

    const canDelete =
      session.role === "admin" ||
      photo.uploaded_by === session.userId ||
      photo.photographer_user_id === session.userId;

    if (!canDelete) {
      return { status: 403 as const, error: "Unauthorized to delete this photo" };
    }

    const freedBytes = photo.status !== "deleted" ? Number(photo.size_bytes || 0) : 0;

    if (purge) {
      await client.query(`DELETE FROM public.photos WHERE id = $1`, [photoId]);
    } else if (photo.status !== "deleted") {
      await client.query(`UPDATE public.photos SET status = 'deleted' WHERE id = $1`, [photoId]);
    }

    if (photo.photographer_id && freedBytes > 0) {
      await adjustPhotographerStorage(client, photo.photographer_id, -freedBytes);
    }

    return {
      status: 200 as const,
      freedBytes,
      keys: [photo.original_storage_key, photo.compressed_storage_key, photo.thumbnail_storage_key],
    };
  });

  if (outcome.status !== 200) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }

  // Remove private objects from storage
  await Promise.all(outcome.keys.map((k) => deleteObject(k)));

  await writeAuditLog({
    actorUserId: session.userId,
    action: purge ? "photo.purged" : "photo.deleted",
    resourceType: "photo",
    resourceId: photoId,
    details: { freedBytes: outcome.freedBytes },
  });

  return NextResponse.json({ deleted: true, purged: purge, freedBytes: outcome.freedBytes });
}
