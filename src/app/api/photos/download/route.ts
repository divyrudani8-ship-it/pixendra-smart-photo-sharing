import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { getSignedReadUrl, readObjectBuffer } from "@/lib/storage";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      photoIds: string[];
      resolution?: "original" | "compressed";
    };
    const photoIds = (body.photoIds || []).slice(0, 100);
    const resolution = body.resolution === "compressed" ? "compressed" : "original";

    if (photoIds.length === 0) {
      return NextResponse.json({ error: "At least one photoId is required" }, { status: 400 });
    }

    const res = await dbQuery<{
      id: string;
      event_id: string | null;
      original_filename: string;
      original_storage_key: string;
      compressed_storage_key: string | null;
      price_cents: number;
      is_for_sale: boolean;
      photographer_id: string | null;
      photographer_user_id: string | null;
    }>(
      `SELECT p.id, p.event_id, p.original_filename, p.original_storage_key, p.compressed_storage_key,
              p.price_cents, p.is_for_sale, e.photographer_id, ph.user_id AS photographer_user_id
       FROM public.photos p
       LEFT JOIN public.events e ON e.id = p.event_id
       LEFT JOIN public.photographers ph ON ph.id = e.photographer_id
       WHERE p.id = ANY($1::uuid[]) AND p.status = 'active'`,
      [photoIds],
      { role: "service_role" }
    );

    if (res.rows.length === 0) {
      return NextResponse.json({ error: "No accessible photos found" }, { status: 404 });
    }

    // Enforce paid photo check for non-owners
    for (const p of res.rows) {
      if (p.is_for_sale && p.price_cents > 0 && p.photographer_user_id !== session.userId && session.role !== "admin") {
        const paid = await dbQueryOne(
          `SELECT 1 FROM public.orders o
           WHERE o.buyer_id = $1 AND o.status = 'paid'
             AND (o.items::text LIKE '%' || $2 || '%')`,
          [session.userId, p.id],
          { role: "service_role" }
        );
        if (!paid) {
          return NextResponse.json(
            { error: `Purchase required before downloading "${p.original_filename}"`, requiresPayment: true, photoId: p.id },
            { status: 402 }
          );
        }
      }
    }

    if (res.rows.length === 1) {
      const p = res.rows[0];
      const key = resolution === "compressed" && p.compressed_storage_key ? p.compressed_storage_key : p.original_storage_key;
      const downloadUrl = await getSignedReadUrl(key, p.original_filename);

      await dbQuery(`UPDATE public.photos SET download_count = download_count + 1 WHERE id = $1`, [p.id], {
        role: "service_role",
      });
      await dbQuery(
        `INSERT INTO public.downloads (user_id, photo_id, download_type, resolution, item_count)
         VALUES ($1, $2, 'single', $3, 1)`,
        [session.userId, p.id, resolution],
        { role: "service_role" }
      );
      if (p.photographer_id) {
        await dbQuery(
          `INSERT INTO public.analytics (photographer_id, event_id, photo_id, actor_user_id, metric_type)
           VALUES ($1, $2, $3, $4, 'photo_download')`,
          [p.photographer_id, p.event_id, p.id, session.userId],
          { role: "service_role" }
        );
      }
      if (p.photographer_user_id && p.photographer_user_id !== session.userId) {
        await createNotification({
          userId: p.photographer_user_id,
          type: "download",
          title: "Photo Downloaded",
          message: `${session.fullName} downloaded ${p.original_filename}.`,
          linkUrl: "/studio/analytics",
        });
      }

      return NextResponse.json({ mode: "single", downloadUrl, filename: p.original_filename });
    }

    // Bulk ZIP download
    const zip = new JSZip();
    for (const p of res.rows) {
      const key = resolution === "compressed" && p.compressed_storage_key ? p.compressed_storage_key : p.original_storage_key;
      const buf = await readObjectBuffer(key);
      zip.file(p.original_filename, buf);
      await dbQuery(`UPDATE public.photos SET download_count = download_count + 1 WHERE id = $1`, [p.id], {
        role: "service_role",
      });
    }

    await dbQuery(
      `INSERT INTO public.downloads (user_id, download_type, resolution, item_count)
       VALUES ($1, 'bulk', $2, $3)`,
      [session.userId, resolution, res.rows.length],
      { role: "service_role" }
    );

    const zipBuffer = await zip.generateAsync({ type: "nodebuffer" });
    return new NextResponse(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="pixsendra-photos-${Date.now()}.zip"`,
      },
    });
  } catch (err) {
    console.error("Download error:", err);
    return NextResponse.json({ error: "Download failed" }, { status: 500 });
  }
}
