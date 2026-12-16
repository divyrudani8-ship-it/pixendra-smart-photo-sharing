import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { getSignedReadUrl, putObject } from "@/lib/storage";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const bp = await dbQueryOne<{
    photographer_id: string;
    studio_slug: string;
    studio_name: string;
    tagline: string | null;
    logo_storage_key: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    website_url: string | null;
    instagram_handle: string | null;
    address: string | null;
    white_label_domain: string | null;
    mobile_app_config: Record<string, unknown>;
    portfolio_categories: string[];
    services: unknown[];
    branding_settings: Record<string, unknown>;
  }>(
    `SELECT bp.*, p.studio_slug
     FROM public.photographers p
     JOIN public.business_profiles bp ON bp.photographer_id = p.id
     WHERE p.user_id = $1`,
    [session.userId],
    { role: "service_role" }
  );

  if (!bp) {
    return NextResponse.json({ error: "Business profile not found" }, { status: 404 });
  }

  const watermarks = await dbQuery(
    `SELECT * FROM public.watermarks WHERE photographer_id = $1 ORDER BY created_at DESC`,
    [bp.photographer_id],
    { role: "service_role" }
  );

  const templates = await dbQuery(
    `SELECT * FROM public.gallery_templates WHERE is_system = TRUE OR photographer_id = $1 ORDER BY is_system DESC, created_at DESC`,
    [bp.photographer_id],
    { role: "service_role" }
  );

  return NextResponse.json({
    businessProfile: {
      ...bp,
      logoUrl: bp.logo_storage_key ? await getSignedReadUrl(bp.logo_storage_key) : null,
    },
    watermarks: watermarks.rows,
    templates: templates.rows,
  });
}

export async function PUT(req: NextRequest) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const photog = await dbQueryOne<{ id: string }>(
    `SELECT id FROM public.photographers WHERE user_id = $1`,
    [session.userId],
    { role: "service_role" }
  );
  if (!photog) return NextResponse.json({ error: "Photographer not found" }, { status: 404 });

  const body = (await req.json()) as {
    studioName?: string;
    tagline?: string;
    contactEmail?: string;
    contactPhone?: string;
    websiteUrl?: string;
    instagramHandle?: string;
    address?: string;
    whiteLabelDomain?: string;
    portfolioCategories?: string[];
    services?: unknown[];
    brandingSettings?: Record<string, unknown>;
    mobileAppConfig?: Record<string, unknown>;
    logoBase64?: string;
    newWatermarkText?: string;
  };

  let logoKey: string | undefined;
  if (body.logoBase64 && body.logoBase64.startsWith("data:image/")) {
    const b64 = body.logoBase64.split(",")[1];
    if (b64) {
      logoKey = `branding/${photog.id}/logo.png`;
      await putObject(logoKey, Buffer.from(b64, "base64"), "image/png");
    }
  }

  await dbQuery(
    `UPDATE public.business_profiles
     SET studio_name = COALESCE($2, studio_name),
         tagline = COALESCE($3, tagline),
         contact_email = COALESCE($4, contact_email),
         contact_phone = COALESCE($5, contact_phone),
         website_url = COALESCE($6, website_url),
         instagram_handle = COALESCE($7, instagram_handle),
         address = COALESCE($8, address),
         white_label_domain = COALESCE($9, white_label_domain),
         portfolio_categories = COALESCE($10, portfolio_categories),
         services = COALESCE($11::jsonb, services),
         branding_settings = COALESCE($12::jsonb, branding_settings),
         mobile_app_config = COALESCE($13::jsonb, mobile_app_config),
         logo_storage_key = COALESCE($14, logo_storage_key)
     WHERE photographer_id = $1`,
    [
      photog.id,
      body.studioName ?? null,
      body.tagline ?? null,
      body.contactEmail ?? null,
      body.contactPhone ?? null,
      body.websiteUrl ?? null,
      body.instagramHandle ?? null,
      body.address ?? null,
      body.whiteLabelDomain ?? null,
      body.portfolioCategories ?? null,
      body.services ? JSON.stringify(body.services) : null,
      body.brandingSettings ? JSON.stringify(body.brandingSettings) : null,
      body.mobileAppConfig ? JSON.stringify(body.mobileAppConfig) : null,
      logoKey ?? null,
    ],
    { role: "service_role" }
  );

  if (body.newWatermarkText?.trim()) {
    await dbQuery(
      `INSERT INTO public.watermarks (photographer_id, name, type, text_content, is_default)
       VALUES ($1, $2, 'text', $3, TRUE)`,
      [photog.id, `${body.newWatermarkText.trim()} Watermark`, body.newWatermarkText.trim()],
      { role: "service_role" }
    );
  }

  return NextResponse.json({ ok: true });
}
