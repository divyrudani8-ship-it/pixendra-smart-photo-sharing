import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  getClientIp,
  hashPassword,
  setSessionCookie,
} from "@/lib/auth";
import { dbQueryOne, withDbContext, writeAuditLog } from "@/lib/db";
import type { UserRole } from "@/types";

const registerSchema = z
  .object({
    email: z.string().email().optional().or(z.literal("")),
    phone: z.string().min(7).max(20).optional().or(z.literal("")),
    password: z.string().min(8, "Password must be at least 8 characters"),
    fullName: z.string().min(2).max(100),
    role: z.enum(["customer", "photographer"]).default("customer"),
    studioName: z.string().min(2).max(120).optional(),
    specialty: z.string().max(120).optional(),
  })
  .refine((d) => Boolean(d.email) || Boolean(d.phone), {
    message: "Either email or phone number is required",
  });

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) +
    "-" +
    Math.random().toString(36).slice(2, 6)
  );
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (!checkRateLimit(`register:${ip}`, 15, 60_000)) {
    return NextResponse.json({ error: "Too many registration attempts. Try again shortly." }, { status: 429 });
  }

  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration input" },
        { status: 400 }
      );
    }

    const email = parsed.data.email ? parsed.data.email.trim().toLowerCase() : null;
    const phone = parsed.data.phone ? parsed.data.phone.trim() : null;
    const passwordHash = hashPassword(parsed.data.password);
    const role: UserRole = parsed.data.role;

    const existing = await dbQueryOne<{ id: string }>(
      `SELECT id FROM public.users WHERE ($1::text IS NOT NULL AND email = $1) OR ($2::text IS NOT NULL AND phone = $2)`,
      [email, phone],
      { role: "service_role" }
    );
    if (existing) {
      return NextResponse.json({ error: "An account with this email or phone already exists" }, { status: 409 });
    }

    const created = await withDbContext({ role: "service_role" }, async (client) => {
      const userRes = await client.query<{ id: string }>(
        `INSERT INTO public.users (email, phone, password_hash, role, status)
         VALUES ($1, $2, $3, $4, 'active')
         RETURNING id`,
        [email, phone, passwordHash, role]
      );
      const userId = userRes.rows[0].id;

      await client.query(
        `INSERT INTO public.user_profiles (user_id, full_name, username)
         VALUES ($1, $2, $3)`,
        [userId, parsed.data.fullName.trim(), slugify(parsed.data.fullName)]
      );

      let photographerId: string | null = null;
      if (role === "photographer") {
        const studioName = parsed.data.studioName?.trim() || `${parsed.data.fullName.trim()} Studio`;
        const pRes = await client.query<{ id: string }>(
          `INSERT INTO public.photographers (user_id, studio_slug, verification_status, specialty)
           VALUES ($1, $2, 'pending', $3)
           RETURNING id`,
          [userId, slugify(studioName), parsed.data.specialty || "Events & Weddings"]
        );
        photographerId = pRes.rows[0].id;

        await client.query(
          `INSERT INTO public.business_profiles (photographer_id, studio_name, contact_email, contact_phone)
           VALUES ($1, $2, $3, $4)`,
          [photographerId, studioName, email, phone]
        );

        const freePlan = await client.query<{ id: string }>(
          `SELECT id FROM public.subscription_plans WHERE slug = 'free' LIMIT 1`
        );
        if (freePlan.rows[0]) {
          await client.query(
            `INSERT INTO public.subscriptions (user_id, plan_id, status, billing_cycle)
             VALUES ($1, $2, 'active', 'monthly')`,
            [userId, freePlan.rows[0].id]
          );
        }
      }

      return { userId, photographerId };
    });

    await writeAuditLog({
      actorUserId: created.userId,
      action: "user.registered",
      resourceType: "user",
      resourceId: created.userId,
      ipAddress: ip,
      details: { role },
    });

    const session = {
      userId: created.userId,
      email,
      phone,
      role,
      fullName: parsed.data.fullName.trim(),
      photographerId: created.photographerId,
    };

    const res = NextResponse.json({ user: session }, { status: 201 });
    setSessionCookie(res, session);
    return res;
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json({ error: "Registration failed" }, { status: 500 });
  }
}
