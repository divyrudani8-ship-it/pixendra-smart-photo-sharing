import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQueryOne } from "@/lib/db";
import { createRazorpayOrder } from "@/lib/payments/razorpay";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      orderType: "single_photo" | "photo_package" | "album" | "subscription";
      targetId: string;
      billingCycle?: "monthly" | "yearly";
    };

    let amountCents = 0;
    let sellerPhotographerId: string | null = null;
    let items: Array<Record<string, unknown>> = [];

    if (body.orderType === "single_photo") {
      const photo = await dbQueryOne<{
        id: string;
        original_filename: string;
        price_cents: number;
        photographer_id: string | null;
      }>(
        `SELECT p.id, p.original_filename, p.price_cents, e.photographer_id
         FROM public.photos p LEFT JOIN public.events e ON e.id = p.event_id
         WHERE p.id = $1`,
        [body.targetId],
        { role: "service_role" }
      );
      if (!photo || photo.price_cents <= 0) {
        return NextResponse.json({ error: "Photo is not available for purchase" }, { status: 400 });
      }
      amountCents = photo.price_cents;
      sellerPhotographerId = photo.photographer_id;
      items = [{ type: "photo", id: photo.id, name: photo.original_filename, priceCents: photo.price_cents }];
    } else if (body.orderType === "album") {
      const album = await dbQueryOne<{
        id: string;
        title: string;
        package_price_cents: number;
        photographer_id: string | null;
      }>(
        `SELECT id, title, package_price_cents, photographer_id FROM public.albums WHERE id = $1`,
        [body.targetId],
        { role: "service_role" }
      );
      if (!album || album.package_price_cents <= 0) {
        return NextResponse.json({ error: "Album package is not available for purchase" }, { status: 400 });
      }
      amountCents = album.package_price_cents;
      sellerPhotographerId = album.photographer_id;
      items = [{ type: "album", id: album.id, name: album.title, priceCents: album.package_price_cents }];
    } else if (body.orderType === "subscription") {
      const plan = await dbQueryOne<{
        id: string;
        name: string;
        price_monthly_cents: number;
        price_yearly_cents: number;
      }>(`SELECT id, name, price_monthly_cents, price_yearly_cents FROM public.subscription_plans WHERE id = $1`, [body.targetId], {
        role: "service_role",
      });
      if (!plan) return NextResponse.json({ error: "Plan not found" }, { status: 404 });
      amountCents = body.billingCycle === "yearly" ? plan.price_yearly_cents : plan.price_monthly_cents;
      items = [{ type: "subscription", id: plan.id, name: plan.name, billingCycle: body.billingCycle || "monthly", priceCents: amountCents }];
    } else {
      return NextResponse.json({ error: "Unsupported order type" }, { status: 400 });
    }

    const order = await dbQueryOne<{ id: string }>(
      `INSERT INTO public.orders (buyer_id, seller_photographer_id, order_type, items, subtotal_cents, total_cents, currency, status)
       VALUES ($1, $2, $3, $4::jsonb, $5, $5, 'INR', 'created')
       RETURNING id`,
      [session.userId, sellerPhotographerId, body.orderType, JSON.stringify(items), amountCents],
      { role: "service_role" }
    );

    if (!order) return NextResponse.json({ error: "Order creation failed" }, { status: 500 });

    const rzp = await createRazorpayOrder({
      amountCents,
      currency: "INR",
      receipt: `pix_${order.id.slice(0, 12)}`,
      notes: { orderId: order.id, userId: session.userId },
    });

    await dbQueryOne(
      `INSERT INTO public.payments (order_id, user_id, provider, razorpay_order_id, amount_cents, currency, status)
       VALUES ($1, $2, 'razorpay', $3, $4, 'INR', 'pending')`,
      [order.id, session.userId, rzp.razorpayOrderId, amountCents],
      { role: "service_role" }
    );

    return NextResponse.json({
      orderId: order.id,
      amountCents,
      currency: "INR",
      razorpay: rzp,
    });
  } catch (err) {
    console.error("Create order error:", err);
    return NextResponse.json({ error: "Failed to create payment order" }, { status: 500 });
  }
}
