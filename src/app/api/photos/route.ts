import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { getSignedReadUrl } from "@/lib/storage";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope") || "matches"; // matches | favorites | all_accessible
  const sort = searchParams.get("sort") || "newest"; // newest | oldest | most_viewed | most_downloaded | faces_count | filename | similarity

  const orderClause =
    sort === "oldest"
      ? "p.created_at ASC"
      : sort === "most_viewed"
        ? "p.view_count DESC, p.created_at DESC"
        : sort === "most_downloaded"
          ? "p.download_count DESC, p.created_at DESC"
          : sort === "faces_count"
            ? "p.ai_faces_count DESC, p.created_at DESC"
            : sort === "filename"
              ? "p.original_filename ASC"
              : sort === "similarity"
                ? "COALESCE(pm.similarity_score, 0) DESC, p.created_at DESC"
                : "p.created_at DESC";

  let sql: string;
  if (scope === "favorites") {
    sql = `
      SELECT p.*, e.title AS event_title, TRUE AS is_favorite,
             pm.id AS match_id, pm.similarity_score
      FROM public.favorites f
      JOIN public.photos p ON p.id = f.photo_id
      LEFT JOIN public.events e ON e.id = p.event_id
      LEFT JOIN public.photo_matches pm ON pm.photo_id = p.id AND pm.user_id = $1 AND pm.status = 'matched'
      WHERE f.user_id = $1 AND p.status = 'active'
      ORDER BY ${orderClause}
      LIMIT 200`;
  } else if (scope === "matches") {
    sql = `
      SELECT DISTINCT ON (p.id)
             p.*, e.title AS event_title,
             pm.id AS match_id, pm.similarity_score,
             EXISTS (SELECT 1 FROM public.favorites fav WHERE fav.photo_id = p.id AND fav.user_id = $1) AS is_favorite
      FROM public.photo_matches pm
      JOIN public.photos p ON p.id = pm.photo_id
      LEFT JOIN public.events e ON e.id = p.event_id
      WHERE pm.user_id = $1 AND pm.status = 'matched' AND p.status = 'active'
      ORDER BY p.id, pm.similarity_score DESC`;
  } else {
    sql = `
      SELECT p.*, e.title AS event_title,
             NULL::uuid AS match_id, NULL::real AS similarity_score,
             EXISTS (SELECT 1 FROM public.favorites fav WHERE fav.photo_id = p.id AND fav.user_id = $1) AS is_favorite
      FROM public.photos p
      LEFT JOIN public.events e ON e.id = p.event_id
      WHERE p.status = 'active'
        AND (
          p.uploaded_by = $1
          OR e.privacy = 'public'
          OR EXISTS (SELECT 1 FROM public.group_members gm WHERE gm.group_id = p.group_id AND gm.user_id = $1 AND gm.is_blocked = FALSE)
          OR EXISTS (SELECT 1 FROM public.photo_matches pm WHERE pm.photo_id = p.id AND pm.user_id = $1 AND pm.status = 'matched')
        )
      ORDER BY ${orderClause}
      LIMIT 200`;
  }

  const rows = await dbQuery<{
    id: string;
    event_id: string | null;
    group_id: string | null;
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
    event_title: string | null;
    match_id: string | null;
    similarity_score: number | null;
    is_favorite: boolean;
  }>(sql, [session.userId], { role: "service_role" });

  const photos = await Promise.all(
    rows.rows.map(async (p) => ({
      id: p.id,
      eventId: p.event_id,
      groupId: p.group_id,
      albumId: p.album_id,
      folderId: p.folder_id,
      eventTitle: p.event_title,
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
      matchId: p.match_id,
      similarityScore: p.similarity_score,
      isFavorite: p.is_favorite,
      createdAt: p.created_at,
    }))
  );

  if (scope === "matches") {
    if (sort === "similarity") {
      photos.sort((a, b) => (b.similarityScore ?? 0) - (a.similarityScore ?? 0));
    } else if (sort === "oldest") {
      photos.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    } else if (sort === "most_viewed") {
      photos.sort((a, b) => b.viewCount - a.viewCount);
    } else if (sort === "most_downloaded") {
      photos.sort((a, b) => b.downloadCount - a.downloadCount);
    } else if (sort === "faces_count") {
      photos.sort((a, b) => b.aiFacesCount - a.aiFacesCount);
    } else if (sort === "filename") {
      photos.sort((a, b) => a.originalFilename.localeCompare(b.originalFilename));
    } else {
      photos.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
  }

  return NextResponse.json({ photos });
}
