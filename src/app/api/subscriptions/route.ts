import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest, requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  const plans = await dbQuery(
    `SELECT * FROM public.subscription_plans WHERE is_active = TRUE ORDER BY price_monthly_cents ASC`,
    [],
    { role: "service_role" }
  );

  let currentSubscription = null;
  if (session) {
    currentSubscription = await dbQueryOne(
      `SELECT s.*, sp.slug AS plan_slug, sp.name AS plan_name, sp.storage_limit_bytes, sp.monthly_upload_limit, sp.features
       FROM public.subscriptions s
       JOIN public.subscription_plans sp ON sp.id = s.plan_id
       WHERE s.user_id = $1 AND s.status = 'active'
       ORDER BY s.created_at DESC
       LIMIT 1`,
      [session.userId],
      { role: "service_role" }
    );
  }

  return NextResponse.json({ plans: plans.rows, currentSubscription });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const body = (await req.json()) as { planId: string; billingCycle?: "monthly" | "yearly" };
  const plan = await dbQueryOne<{
    id: string;
    slug: string;
    name: string;
    price_monthly_cents: number;
    price_yearly_cents: number;
    storage_limit_bytes: string;
  }>(
    `SELECT id, slug, name, price_monthly_cents, price_yearly_cents, storage_limit_bytes::text
     FROM public.subscription_plans WHERE id = $1 AND is_active = TRUE`,
    [body.planId],
    { role: "service_role" }
  );

  if (!plan) {
    return NextResponse.json({ error: "Subscription plan not found" }, { status: 404 });
  }

  const price = body.billingCycle === "yearly" ? plan.price_yearly_cents : plan.price_monthly_cents;
  if (price > 0) {
    return NextResponse.json({
      requiresPayment: true,
      planId: plan.id,
      amountCents: price,
      message: "Paid plans must be activated through Razorpay checkout verification (/api/payments/create-order).",
    });
  }

  await dbQuery(
    `UPDATE public.subscriptions SET status = 'cancelled' WHERE user_id = $1 AND status = 'active'`,
    [session.userId],
    { role: "service_role" }
  );

  const sub = await dbQueryOne(
    `INSERT INTO public.subscriptions (user_id, plan_id, status, billing_cycle)
     VALUES ($1, $2, 'active', $3)
     RETURNING *`,
    [session.userId, plan.id, body.billingCycle || "monthly"],
    { role: "service_role" }
  );

  await dbQuery(
    `UPDATE public.photographers SET storage_limit_bytes = $2 WHERE user_id = $1`,
    [session.userId, plan.storage_limit_bytes],
    { role: "service_role" }
  );

  await createNotification({
    userId: session.userId,
    type: "subscription",
    title: `Subscribed to ${plan.name}`,
    message: `Your account is now on the ${plan.name} plan.`,
    linkUrl: "/studio/settings",
  });

  return NextResponse.json({ subscription: sub });
}
