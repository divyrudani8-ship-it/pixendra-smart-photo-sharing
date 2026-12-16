import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const orders = await dbQuery(
    `SELECT o.*, p.razorpay_order_id, p.razorpay_payment_id, p.verified, p.status AS payment_status, p.invoice_number
     FROM public.orders o
     LEFT JOIN public.payments p ON p.order_id = o.id
     WHERE o.buyer_id = $1
     ORDER BY o.created_at DESC
     LIMIT 50`,
    [session.userId],
    { role: "service_role" }
  );

  return NextResponse.json({ orders: orders.rows });
}
