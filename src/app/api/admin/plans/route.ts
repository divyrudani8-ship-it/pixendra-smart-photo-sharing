import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne, writeAuditLog } from "@/lib/db";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const plans = await dbQuery(
    `SELECT sp.*, sp.storage_limit_bytes::text,
            (SELECT COUNT(*)::int FROM public.subscriptions s WHERE s.plan_id = sp.id AND s.status = 'active') AS subscriber_count
     FROM public.subscription_plans sp
     ORDER BY sp.price_monthly_cents ASC`,
    [],
    { role: "service_role" }
  );

  return NextResponse.json({
    plans: plans.rows.map((p) => ({ ...p, storage_limit_bytes: Number(p.storage_limit_bytes) })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const body = (await req.json()) as {
    slug: string;
    name: string;
    description?: string;
    priceMonthlyCents: number;
    priceYearlyCents: number;
    storageLimitGb: number;
    monthlyUploadLimit: number;
    maxEvents: number;
    features?: Record<string, unknown>;
  };

  const storageBytes = Math.round((body.storageLimitGb || 10) * 1024 * 1024 * 1024);
  const plan = await dbQueryOne(
    `INSERT INTO public.subscription_plans (
       slug, name, description, price_monthly_cents, price_yearly_cents,
       storage_limit_bytes, monthly_upload_limit, max_events, features, is_active
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, TRUE)
     RETURNING *`,
    [
      body.slug.trim().toLowerCase(),
      body.name.trim(),
      body.description ?? "",
      body.priceMonthlyCents || 0,
      body.priceYearlyCents || 0,
      storageBytes,
      body.monthlyUploadLimit || 5000,
      body.maxEvents || 25,
      JSON.stringify(body.features || {}),
    ],
    { role: "service_role" }
  );

  await writeAuditLog({
    actorUserId: session.userId,
    action: "admin.plan_created",
    resourceType: "subscription_plan",
    resourceId: plan?.id as string,
  });

  return NextResponse.json({ plan }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const body = (await req.json()) as {
    planId: string;
    name?: string;
    priceMonthlyCents?: number;
    storageLimitGb?: number;
    monthlyUploadLimit?: number;
    isActive?: boolean;
  };

  const storageBytes = body.storageLimitGb ? Math.round(body.storageLimitGb * 1024 * 1024 * 1024) : null;

  await dbQuery(
    `UPDATE public.subscription_plans
     SET name = COALESCE($2, name),
         price_monthly_cents = COALESCE($3, price_monthly_cents),
         storage_limit_bytes = COALESCE($4, storage_limit_bytes),
         monthly_upload_limit = COALESCE($5, monthly_upload_limit),
         is_active = COALESCE($6, is_active)
     WHERE id = $1`,
    [
      body.planId,
      body.name ?? null,
      body.priceMonthlyCents ?? null,
      storageBytes,
      body.monthlyUploadLimit ?? null,
      body.isActive ?? null,
    ],
    { role: "service_role" }
  );

  return NextResponse.json({ ok: true });
}
