import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne, writeAuditLog } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { isRazorpayConfigured, verifyRazorpaySignature } from "@/lib/payments/razorpay";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  if (!isRazorpayConfigured()) {
    return NextResponse.json(
      {
        verified: false,
        error: "Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.",
      },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      orderId: string;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    };

    const isValid = verifyRazorpaySignature({
      razorpayOrderId: body.razorpayOrderId,
      razorpayPaymentId: body.razorpayPaymentId,
      razorpaySignature: body.razorpaySignature,
    });

    if (!isValid) {
      await dbQuery(
        `UPDATE public.payments SET status = 'failed', verified = FALSE WHERE order_id = $1`,
        [body.orderId],
        { role: "service_role" }
      );
      await dbQuery(`UPDATE public.orders SET status = 'failed' WHERE id = $1`, [body.orderId], {
        role: "service_role",
      });
      return NextResponse.json({ verified: false, error: "Invalid Razorpay signature" }, { status: 400 });
    }

    const invoiceNumber = `INV-PIX-${Date.now().toString().slice(-8)}`;
    await dbQuery(
      `UPDATE public.payments
       SET razorpay_payment_id = $2,
           razorpay_signature = $3,
           verified = TRUE,
           status = 'captured',
           invoice_number = $4
       WHERE order_id = $1 AND user_id = $5`,
      [body.orderId, body.razorpayPaymentId, body.razorpaySignature, invoiceNumber, session.userId],
      { role: "service_role" }
    );

    const order = await dbQueryOne<{
      id: string;
      order_type: string;
      items: Array<{ id: string; billingCycle?: "monthly" | "yearly" }>;
    }>(
      `UPDATE public.orders SET status = 'paid' WHERE id = $1 AND buyer_id = $2 RETURNING id, order_type, items`,
      [body.orderId, session.userId],
      { role: "service_role" }
    );

    // If subscription order, activate plan & update storage limit
    if (order?.order_type === "subscription" && order.items[0]?.id) {
      const plan = await dbQueryOne<{ id: string; name: string; storage_limit_bytes: string }>(
        `SELECT id, name, storage_limit_bytes::text FROM public.subscription_plans WHERE id = $1`,
        [order.items[0].id],
        { role: "service_role" }
      );
      if (plan) {
        await dbQuery(`UPDATE public.subscriptions SET status = 'cancelled' WHERE user_id = $1 AND status = 'active'`, [
          session.userId,
        ]);
        await dbQuery(
          `INSERT INTO public.subscriptions (user_id, plan_id, status, billing_cycle)
           VALUES ($1, $2, 'active', $3)`,
          [session.userId, plan.id, order.items[0].billingCycle || "monthly"]
        );
        await dbQuery(`UPDATE public.photographers SET storage_limit_bytes = $2 WHERE user_id = $1`, [
          session.userId,
          plan.storage_limit_bytes,
        ]);
      }
    }

    await createNotification({
      userId: session.userId,
      type: "payment",
      title: "Payment Verified",
      message: `Payment confirmed (${invoiceNumber}). Your purchase is now unlocked.`,
      linkUrl: "/profile",
    });

    await writeAuditLog({
      actorUserId: session.userId,
      action: "payment.verified",
      resourceType: "order",
      resourceId: body.orderId,
      details: { invoiceNumber, razorpayPaymentId: body.razorpayPaymentId },
    });

    return NextResponse.json({ verified: true, invoiceNumber });
  } catch (err) {
    console.error("Verify payment error:", err);
    return NextResponse.json({ error: "Payment verification failed" }, { status: 500 });
  }
}
