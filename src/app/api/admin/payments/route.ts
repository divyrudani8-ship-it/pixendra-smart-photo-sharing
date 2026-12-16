import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, writeAuditLog } from "@/lib/db";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const payments = await dbQuery(
    `SELECT p.*, u.email AS buyer_email, up.full_name AS buyer_name, o.order_type
     FROM public.payments p
     JOIN public.users u ON u.id = p.user_id
     LEFT JOIN public.user_profiles up ON up.user_id = u.id
     JOIN public.orders o ON o.id = p.order_id
     ORDER BY p.created_at DESC
     LIMIT 100`,
    [],
    { role: "service_role" }
  );

  return NextResponse.json({ payments: payments.rows });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const body = (await req.json()) as { paymentId: string; action: "refund" };
  if (body.action === "refund" && body.paymentId) {
    await dbQuery(`UPDATE public.payments SET status = 'refunded' WHERE id = $1`, [body.paymentId], {
      role: "service_role",
    });
    await dbQuery(
      `UPDATE public.orders SET status = 'refunded' WHERE id = (SELECT order_id FROM public.payments WHERE id = $1)`,
      [body.paymentId],
      { role: "service_role" }
    );
    await writeAuditLog({
      actorUserId: session.userId,
      action: "admin.payment_refunded",
      resourceType: "payment",
      resourceId: body.paymentId,
    });
  }

  return NextResponse.json({ ok: true });
}
