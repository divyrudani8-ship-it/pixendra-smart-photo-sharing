import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp, hashPassword } from "@/lib/auth";
import { dbQuery, dbQueryOne, writeAuditLog } from "@/lib/db";

const requestResetSchema = z.object({
  action: z.enum(["request", "confirm"]),
  identifier: z.string().optional(),
  token: z.string().optional(),
  newPassword: z.string().min(8).optional(),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (!checkRateLimit(`reset:${ip}`, 10, 60_000)) {
    return NextResponse.json({ error: "Too many reset requests" }, { status: 429 });
  }

  try {
    const body = await req.json();
    const parsed = requestResetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid password reset request" }, { status: 400 });
    }

    if (parsed.data.action === "request") {
      const id = parsed.data.identifier?.trim().toLowerCase();
      if (!id) return NextResponse.json({ error: "Email or phone is required" }, { status: 400 });

      const user = await dbQueryOne<{ id: string }>(
        `SELECT id FROM public.users WHERE LOWER(email) = $1 OR phone = $2`,
        [id, parsed.data.identifier?.trim()],
        { role: "service_role" }
      );

      if (!user) {
        return NextResponse.json({
          ok: true,
          message: "If an account exists, a password reset code has been generated.",
        });
      }

      const rawToken = crypto.randomBytes(16).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      await dbQuery(
        `UPDATE public.users SET reset_token_hash = $2, reset_token_expires_at = NOW() + INTERVAL '30 minutes' WHERE id = $1`,
        [user.id, tokenHash],
        { role: "service_role" }
      );

      await writeAuditLog({
        actorUserId: user.id,
        action: "auth.password_reset_requested",
        resourceType: "user",
        resourceId: user.id,
        ipAddress: ip,
      });

      return NextResponse.json({
        ok: true,
        message: "Password reset token generated (valid for 30 minutes).",
        ...(process.env.NODE_ENV !== "production" ? { devResetToken: rawToken } : {}),
      });
    }

    if (!parsed.data.token || !parsed.data.newPassword) {
      return NextResponse.json({ error: "Reset token and new password are required" }, { status: 400 });
    }

    const tokenHash = crypto.createHash("sha256").update(parsed.data.token.trim()).digest("hex");
    const user = await dbQueryOne<{ id: string }>(
      `SELECT id FROM public.users WHERE reset_token_hash = $1 AND reset_token_expires_at > NOW()`,
      [tokenHash],
      { role: "service_role" }
    );

    if (!user) {
      return NextResponse.json({ error: "Invalid or expired reset token" }, { status: 400 });
    }

    const newHash = hashPassword(parsed.data.newPassword);
    await dbQuery(
      `UPDATE public.users SET password_hash = $2, reset_token_hash = NULL, reset_token_expires_at = NULL WHERE id = $1`,
      [user.id, newHash],
      { role: "service_role" }
    );

    await writeAuditLog({
      actorUserId: user.id,
      action: "auth.password_reset_completed",
      resourceType: "user",
      resourceId: user.id,
      ipAddress: ip,
    });

    return NextResponse.json({ ok: true, message: "Password updated successfully" });
  } catch (err) {
    console.error("Reset password error:", err);
    return NextResponse.json({ error: "Password reset failed" }, { status: 500 });
  }
}
