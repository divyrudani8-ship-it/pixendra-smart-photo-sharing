import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  getClientIp,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { dbQuery, dbQueryOne, writeAuditLog } from "@/lib/db";
import type { UserRole } from "@/types";

const loginSchema = z.object({
  identifier: z.string().min(3, "Email or phone is required"),
  password: z.string().min(1, "Password is required"),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (!checkRateLimit(`login:${ip}`, 25, 60_000)) {
    return NextResponse.json({ error: "Too many login attempts. Please wait a minute." }, { status: 429 });
  }

  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid credentials" }, { status: 400 });
    }

    const identifier = parsed.data.identifier.trim().toLowerCase();
    const user = await dbQueryOne<{
      id: string;
      email: string | null;
      phone: string | null;
      password_hash: string;
      role: UserRole;
      status: string;
      full_name: string | null;
      photographer_id: string | null;
    }>(
      `SELECT u.id, u.email, u.phone, u.password_hash, u.role, u.status,
              up.full_name, p.id AS photographer_id
       FROM public.users u
       LEFT JOIN public.user_profiles up ON up.user_id = u.id
       LEFT JOIN public.photographers p ON p.user_id = u.id
       WHERE LOWER(u.email) = $1 OR u.phone = $2
       LIMIT 1`,
      [identifier, parsed.data.identifier.trim()],
      { role: "service_role" }
    );

    if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
      return NextResponse.json({ error: "Invalid email/phone or password" }, { status: 401 });
    }

    if (user.status !== "active") {
      return NextResponse.json({ error: `Account is currently ${user.status}` }, { status: 403 });
    }

    await dbQuery(`UPDATE public.users SET last_login_at = NOW() WHERE id = $1`, [user.id], {
      role: "service_role",
    });

    await writeAuditLog({
      actorUserId: user.id,
      action: "user.login",
      resourceType: "user",
      resourceId: user.id,
      ipAddress: ip,
    });

    const session = {
      userId: user.id,
      email: user.email,
      phone: user.phone,
      role: user.role,
      fullName: user.full_name || "Pixsendra User",
      photographerId: user.photographer_id,
    };

    const res = NextResponse.json({ user: session });
    setSessionCookie(res, session);
    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
