import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { getSessionFromRequest, requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne, withDbContext, writeAuditLog } from "@/lib/db";
import { adjustPhotographerStorage } from "@/lib/plans/quotas";
import { deleteObject, getSignedReadUrl } from "@/lib/storage";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const albumId = searchParams.get("albumId");
  const folderId = searchParams.get("folderId");
  const pin = searchParams.get("pin");

  const event = await dbQueryOne<{
    id: string;
    photographer_id: string;
    title: string;
    slug: string;
    description: string | null;
    event_date: string;
    location: string | null;
    privacy: string;
    access_pin: string | null;
    qr_token: string;
    sponsor_name: string | null;
    allow_selfie_search: boolean;
    allow_downloads: boolean;
    status: string;
    view_count: number;
    template_id: string | null;
    owner_user_id: string;
    studio_name: string | null;
    studio_slug: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    branding_settings: Record<string, unknown> | null;
    theme_name: string | null;
    primary_color: string | null;
    background_color: string | null;
    accent_color: string | null;
    font_family: string | null;
    layout_mode: string | null;
  }>(
    `SELECT e.*, ph.user_id AS owner_user_id, ph.studio_slug,
            bp.studio_name, bp.contact_email, bp.contact_phone, bp.branding_settings,
            gt.name AS theme_name, gt.primary_color, gt.background_color, gt.accent_color, gt.font_family, gt.layout_mode
     FROM public.events e
     JOIN public.photographers ph ON ph.id = e.photographer_id
     LEFT JOIN public.business_profiles bp ON bp.photographer_id = ph.id
     LEFT JOIN public.gallery_templates gt ON gt.id = e.template_id
     WHERE e.id::text = $1 OR e.slug = $1
     LIMIT 1`,
    [id],
    { role: "service_role" }
  );

  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const isOwnerOrAdmin =
    session?.role === "admin" || (session?.userId && session.userId === event.owner_user_id);

  if (event.privacy === "private" && !isOwnerOrAdmin) {
    const hasPin = event.access_pin && pin === event.access_pin;
    const hasMembership =
      session?.userId &&
      (await dbQueryOne(
        `SELECT 1 FROM public.groups g JOIN public.group_members gm ON gm.group_id = g.id
         WHERE g.event_id = $1 AND gm.user_id = $2 AND gm.is_blocked = FALSE`,
        [event.id, session.userId],
        { role: "service_role" }
      ));
    if (!hasPin && !hasMembership) {
      return NextResponse.json(
        { error: "This event is private. Access PIN or group invitation required.", requiresPin: Boolean(event.access_pin) },
        { status: 403 }
      );
    }
  }

  // Increment view count & record analytics
  await dbQuery(`UPDATE public.events SET view_count = view_count + 1 WHERE id = $1`, [event.id], {
    role: "service_role",
  });
  await dbQuery(
    `INSERT INTO public.analytics (photographer_id, event_id, actor_user_id, metric_type)
     VALUES ($1, $2, $3, 'event_visit')`,
    [event.photographer_id, event.id, session?.userId ?? null],
    { role: "service_role" }
  );

  const albums = await dbQuery(
    `SELECT a.*, (SELECT COUNT(*) FROM public.photos p WHERE p.album_id = a.id AND p.status = 'active')::int AS photo_count
     FROM public.albums a
     WHERE a.event_id = $1
     ORDER BY a.sort_order ASC, a.created_at DESC`,
    [event.id],
    { role: "service_role" }
  );

  const folders = await dbQuery(
    `SELECT f.*, (SELECT COUNT(*) FROM public.photos p WHERE p.folder_id = f.id AND p.status = 'active')::int AS photo_count
     FROM public.folders f
     WHERE f.event_id = $1
     ORDER BY f.folder_date DESC NULLS LAST, f.name ASC`,
    [event.id],
    { role: "service_role" }
  );

  const photosRes = await dbQuery<{
    id: string;
    album_id: string | null;
    folder_id: string | null;
    original_filename: string;
    compressed_storage_key: string | null;
    original_storage_key: string;
    thumbnail_storage_key: string | null;
    width: number | null;
    height: number | null;
    size_bytes: number;
    ai_status: string;
    ai_faces_count: number;
    price_cents: number;
    is_for_sale: boolean;
    is_watermarked: boolean;
    view_count: number;
    download_count: number;
    created_at: string;
    is_favorite: boolean;
    is_client_selected: boolean;
  }>(
    `SELECT p.*,
            ($2::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM public.favorites fav WHERE fav.photo_id = p.id AND fav.user_id = $2)) AS is_favorite,
            ($2::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM public.client_selections cs WHERE cs.photo_id = p.id AND cs.client_user_id = $2)) AS is_client_selected
     FROM public.photos p
     WHERE p.event_id = $1
       AND p.status = 'active'
       AND ($3::uuid IS NULL OR p.album_id = $3)
       AND ($4::uuid IS NULL OR p.folder_id = $4)
     ORDER BY p.created_at DESC
     LIMIT 300`,
    [event.id, session?.userId ?? null, albumId || null, folderId || null],
    { role: "service_role" }
  );

  const photos = await Promise.all(
    photosRes.rows.map(async (p) => ({
      id: p.id,
      eventId: event.id,
      albumId: p.album_id,
      folderId: p.folder_id,
      originalFilename: p.original_filename,
      signedUrl: await getSignedReadUrl(p.compressed_storage_key || p.original_storage_key),
      thumbnailUrl: await getSignedReadUrl(p.thumbnail_storage_key || p.compressed_storage_key || p.original_storage_key),
      width: p.width,
      height: p.height,
      sizeBytes: Number(p.size_bytes),
      aiStatus: p.ai_status,
      aiFacesCount: p.ai_faces_count,
      priceCents: p.price_cents,
      isForSale: p.is_for_sale,
      isWatermarked: p.is_watermarked,
      viewCount: p.view_count,
      downloadCount: p.download_count,
      isFavorite: p.is_favorite,
      isClientSelected: p.is_client_selected,
      createdAt: p.created_at,
    }))
  );

  const videosRes = await dbQuery<{
    id: string;
    title: string;
    storage_key: string;
    mime_type: string;
    size_bytes: number;
    created_at: string;
  }>(`SELECT * FROM public.videos WHERE event_id = $1 ORDER BY created_at DESC`, [event.id], {
    role: "service_role",
  });

  const videos = await Promise.all(
    videosRes.rows.map(async (v) => ({
      ...v,
      signedUrl: await getSignedReadUrl(v.storage_key),
    }))
  );

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const shareUrl = `${appUrl}/events/${event.id}`;
  const qrDataUrl = await QRCode.toDataURL(shareUrl, { width: 240, margin: 1 });

  return NextResponse.json({
    event,
    albums: albums.rows,
    folders: folders.rows,
    photos,
    videos,
    shareUrl,
    qrDataUrl,
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { id } = await context.params;

  const existing = await dbQueryOne<{ id: string; user_id: string }>(
    `SELECT e.id, p.user_id FROM public.events e JOIN public.photographers p ON p.id = e.photographer_id WHERE e.id = $1`,
    [id],
    { role: "service_role" }
  );
  if (!existing || (existing.user_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Event not found or unauthorized" }, { status: 404 });
  }

  const body = (await req.json()) as Record<string, unknown>;
  await dbQuery(
    `UPDATE public.events
     SET title = COALESCE($2, title),
         description = COALESCE($3, description),
         event_date = COALESCE($4::date, event_date),
         location = COALESCE($5, location),
         privacy = COALESCE($6, privacy),
         template_id = COALESCE($7::uuid, template_id),
         watermark_id = COALESCE($8::uuid, watermark_id),
         allow_selfie_search = COALESCE($9, allow_selfie_search),
         allow_downloads = COALESCE($10, allow_downloads),
         sponsor_name = COALESCE($11, sponsor_name)
     WHERE id = $1`,
    [
      id,
      body.title ?? null,
      body.description ?? null,
      body.eventDate ?? null,
      body.location ?? null,
      body.privacy ?? null,
      body.templateId ?? null,
      body.watermarkId ?? null,
      body.allowSelfieSearch ?? null,
      body.allowDownloads ?? null,
      body.sponsorName ?? null,
    ],
    { role: "service_role" }
  );

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { id } = await context.params;

  const outcome = await withDbContext({ role: "service_role" }, async (client) => {
    const existingRes = await client.query<{ id: string; photographer_id: string; user_id: string }>(
      `SELECT e.id, e.photographer_id, p.user_id
       FROM public.events e JOIN public.photographers p ON p.id = e.photographer_id
       WHERE e.id = $1`,
      [id]
    );
    const existing = existingRes.rows[0];
    if (!existing || (existing.user_id !== session.userId && session.role !== "admin")) {
      return null;
    }

    const mediaPhotos = await client.query<{
      size_bytes: string;
      status: string;
      original_storage_key: string;
      compressed_storage_key: string | null;
      thumbnail_storage_key: string | null;
    }>(
      `SELECT size_bytes::text, status, original_storage_key, compressed_storage_key, thumbnail_storage_key
       FROM public.photos WHERE event_id = $1`,
      [id]
    );

    const mediaVideos = await client.query<{ size_bytes: string; storage_key: string }>(
      `SELECT size_bytes::text, storage_key FROM public.videos WHERE event_id = $1`,
      [id]
    );

    let freedBytes = 0;
    const keysToDelete: Array<string | null | undefined> = [];
    for (const p of mediaPhotos.rows) {
      if (p.status !== "deleted") freedBytes += Number(p.size_bytes || 0);
      keysToDelete.push(p.original_storage_key, p.compressed_storage_key, p.thumbnail_storage_key);
    }
    for (const v of mediaVideos.rows) {
      freedBytes += Number(v.size_bytes || 0);
      keysToDelete.push(v.storage_key);
    }

    await client.query(`DELETE FROM public.events WHERE id = $1`, [id]);
    if (freedBytes > 0) {
      await adjustPhotographerStorage(client, existing.photographer_id, -freedBytes);
    }

    return { freedBytes, keysToDelete };
  });

  if (!outcome) {
    return NextResponse.json({ error: "Event not found or unauthorized" }, { status: 404 });
  }

  await Promise.all(outcome.keysToDelete.map((k) => deleteObject(k)));

  await writeAuditLog({
    actorUserId: session.userId,
    action: "event.deleted",
    resourceType: "event",
    resourceId: id,
    details: { freedBytes: outcome.freedBytes },
  });

  return NextResponse.json({ deleted: true, freedBytes: outcome.freedBytes });
}
