import { NextRequest, NextResponse } from "next/server";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { getSignedReadUrl } from "@/lib/storage";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;

  const studio = await dbQueryOne<{
    id: string;
    studio_slug: string;
    verification_status: string;
    specialty: string;
    years_experience: number;
    studio_name: string;
    tagline: string | null;
    logo_storage_key: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    website_url: string | null;
    instagram_handle: string | null;
    address: string | null;
    white_label_domain: string | null;
    portfolio_categories: string[];
    services: unknown[];
    branding_settings: Record<string, unknown>;
  }>(
    `SELECT p.id, p.studio_slug, p.verification_status, p.specialty, p.years_experience,
            bp.studio_name, bp.tagline, bp.logo_storage_key, bp.contact_email, bp.contact_phone,
            bp.website_url, bp.instagram_handle, bp.address, bp.white_label_domain,
            bp.portfolio_categories, bp.services, bp.branding_settings
     FROM public.photographers p
     JOIN public.business_profiles bp ON bp.photographer_id = p.id
     WHERE p.studio_slug = $1
     LIMIT 1`,
    [slug],
    { role: "service_role" }
  );

  if (!studio) {
    return NextResponse.json({ error: "Studio portfolio not found" }, { status: 404 });
  }

  const publicEvents = await dbQuery(
    `SELECT id, title, slug, description, event_date, location
     FROM public.events
     WHERE photographer_id = $1 AND privacy = 'public' AND status = 'active'
     ORDER BY event_date DESC
     LIMIT 12`,
    [studio.id],
    { role: "service_role" }
  );

  const showcasePhotosRes = await dbQuery<{
    id: string;
    original_filename: string;
    compressed_storage_key: string | null;
    original_storage_key: string;
    thumbnail_storage_key: string | null;
    width: number | null;
    height: number | null;
  }>(
    `SELECT ph.id, ph.original_filename, ph.compressed_storage_key, ph.original_storage_key, ph.thumbnail_storage_key, ph.width, ph.height
     FROM public.photos ph
     JOIN public.events e ON e.id = ph.event_id
     WHERE e.photographer_id = $1 AND e.privacy = 'public' AND ph.status = 'active'
     ORDER BY ph.created_at DESC
     LIMIT 24`,
    [studio.id],
    { role: "service_role" }
  );

  const showcasePhotos = await Promise.all(
    showcasePhotosRes.rows.map(async (p) => ({
      id: p.id,
      originalFilename: p.original_filename,
      signedUrl: await getSignedReadUrl(p.compressed_storage_key || p.original_storage_key),
      thumbnailUrl: await getSignedReadUrl(p.thumbnail_storage_key || p.compressed_storage_key || p.original_storage_key),
      width: p.width,
      height: p.height,
    }))
  );

  return NextResponse.json({
    studio: {
      ...studio,
      logoUrl: studio.logo_storage_key ? await getSignedReadUrl(studio.logo_storage_key) : null,
    },
    publicEvents: publicEvents.rows,
    showcasePhotos,
  });
}
