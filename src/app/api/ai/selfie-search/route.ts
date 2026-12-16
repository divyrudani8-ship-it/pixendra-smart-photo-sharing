import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, requireAuth } from "@/lib/auth";
import { searchSelfieWithAi } from "@/lib/ai/client";
import { dbQuery } from "@/lib/db";
import { getSignedReadUrl } from "@/lib/storage";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  if (!checkRateLimit(`selfie-search:${session.userId}`, 20, 60_000)) {
    return NextResponse.json({ error: "Selfie search rate limit exceeded" }, { status: 429 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("selfie");
    const eventId = formData.get("eventId") ? String(formData.get("eventId")) : null;
    const threshold = formData.get("threshold") ? Number(formData.get("threshold")) : undefined;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Selfie file is required" }, { status: 400 });
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return NextResponse.json({ error: "Unsupported image format" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const searchRes = await searchSelfieWithAi({
      imageBuffer: buffer,
      filename: file.name,
      mimeType: file.type,
      eventId,
      threshold,
    });

    const photoIds = searchRes.matches.map((m) => m.photo_id);
    if (photoIds.length === 0) {
      return NextResponse.json({
        facesInSelfie: searchRes.faces_in_selfie,
        confidence: searchRes.confidence,
        matches: [],
      });
    }

    // Retrieve only photos the user is authorized to access (via public events, event membership, group membership, or photographer ownership)
    const rows = await dbQuery<{
      id: string;
      event_id: string | null;
      album_id: string | null;
      original_filename: string;
      compressed_storage_key: string | null;
      original_storage_key: string;
      thumbnail_storage_key: string | null;
      width: number | null;
      height: number | null;
      price_cents: number;
      is_for_sale: boolean;
      created_at: string;
      event_title: string | null;
    }>(
      `SELECT p.id, p.event_id, p.album_id, p.original_filename,
              p.compressed_storage_key, p.original_storage_key, p.thumbnail_storage_key,
              p.width, p.height, p.price_cents, p.is_for_sale, p.created_at,
              e.title AS event_title
       FROM public.photos p
       LEFT JOIN public.events e ON e.id = p.event_id
       WHERE p.id = ANY($1::uuid[])
         AND p.status = 'active'
         AND (
           $2 = 'admin'
           OR p.uploaded_by = $3
           OR e.privacy = 'public'
           OR EXISTS (SELECT 1 FROM public.groups g JOIN public.group_members gm ON gm.group_id = g.id WHERE (g.event_id = p.event_id OR g.id = p.group_id) AND gm.user_id = $3 AND gm.is_blocked = FALSE)
           OR EXISTS (SELECT 1 FROM public.photographers ph WHERE ph.id = e.photographer_id AND ph.user_id = $3)
         )`,
      [photoIds, session.role, session.userId],
      { role: "service_role" }
    );

    const simMap = new Map(searchRes.matches.map((m) => [m.photo_id, m.similarity]));

    const matches = await Promise.all(
      rows.rows.map(async (p) => ({
        id: p.id,
        eventId: p.event_id,
        eventTitle: p.event_title,
        albumId: p.album_id,
        originalFilename: p.original_filename,
        signedUrl: await getSignedReadUrl(p.compressed_storage_key || p.original_storage_key),
        thumbnailUrl: await getSignedReadUrl(p.thumbnail_storage_key || p.compressed_storage_key || p.original_storage_key),
        width: p.width,
        height: p.height,
        priceCents: p.price_cents,
        isForSale: p.is_for_sale,
        similarityScore: simMap.get(p.id) ?? 0,
        createdAt: p.created_at,
      }))
    );

    matches.sort((a, b) => b.similarityScore - a.similarityScore);

    await dbQuery(
      `INSERT INTO public.analytics (actor_user_id, event_id, metric_type, metadata)
       VALUES ($1, $2, 'selfie_search', $3::jsonb)`,
      [session.userId, eventId, JSON.stringify({ matchesCount: matches.length, ip: getClientIp(req) })],
      { role: "service_role" }
    );

    return NextResponse.json({
      facesInSelfie: searchRes.faces_in_selfie,
      confidence: searchRes.confidence,
      matches,
    });
  } catch (err) {
    console.error("Selfie search error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Selfie search failed" },
      { status: 422 }
    );
  }
}
