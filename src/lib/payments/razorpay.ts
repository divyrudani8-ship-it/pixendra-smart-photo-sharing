import crypto from "node:crypto";

export function isRazorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

export interface RazorpayOrderResult {
  configured: boolean;
  razorpayOrderId: string | null;
  amountCents: number;
  currency: string;
  keyId: string | null;
  message?: string;
}

export async function createRazorpayOrder(params: {
  amountCents: number;
  currency?: string;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResult> {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const currency = params.currency || "INR";

  if (!keyId || !keySecret) {
    return {
      configured: false,
      razorpayOrderId: null,
      amountCents: params.amountCents,
      currency,
      keyId: null,
      message:
        "Razorpay API keys (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured. Configure keys in .env.local to process live Razorpay checkouts.",
    };
  }

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: params.amountCents,
      currency,
      receipt: params.receipt,
      notes: params.notes || {},
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Razorpay order creation failed: ${errText}`);
  }

  const order = (await res.json()) as { id: string; amount: number; currency: string };
  return {
    configured: true,
    razorpayOrderId: order.id,
    amountCents: order.amount,
    currency: order.currency,
    keyId,
  };
}

/**
 * Server-side Razorpay payment signature verification using HMAC-SHA256.
 * Never trust client-side payment status without validating this cryptographic signature.
 */
export function verifyRazorpaySignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  secretOverride?: string;
}): boolean {
  const secret = params.secretOverride ?? process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return false;
  const payload = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  const a = Buffer.from(params.razorpaySignature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
