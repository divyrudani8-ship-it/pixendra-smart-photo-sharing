import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne, withDbContext, writeAuditLog } from "@/lib/db";

const createUserSchema = z
  .object({
    fullName: z.string().min(2).max(100),
    email: z.string().email().optional().or(z.literal("")),
    phone: z.string().min(7).max(20).optional().or(z.literal("")),
    password: z.string().min(8, "Password must be at least 8 characters"),
    role: z.enum(["admin", "photographer", "customer"]).default("admin"),
  })
  .refine((d) => Boolean(d.email) || Boolean(d.phone), {
    message: "Email or phone is required",
  });

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";

  const users = await dbQuery(
    `SELECT u.id, u.email, u.phone, u.role, u.status, u.email_verified, u.last_login_at, u.created_at,
            up.full_name, up.city, up.biometric_consent
     FROM public.users u
     LEFT JOIN public.user_profiles up ON up.user_id = u.id
     WHERE ($1 = '' OR LOWER(COALESCE(u.email,'')) LIKE '%' || LOWER($1) || '%' OR LOWER(COALESCE(up.full_name,'')) LIKE '%' || LOWER($1) || '%')
     ORDER BY u.created_at DESC
     LIMIT 100`,
    [q],
    { role: "service_role" }
  );

  return NextResponse.json({ users: users.rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const body = await req.json();
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }

  const email = parsed.data.email ? parsed.data.email.trim().toLowerCase() : null;
  const phone = parsed.data.phone ? parsed.data.phone.trim() : null;
  const existing = await dbQueryOne<{ id: string }>(
    `SELECT id FROM public.users WHERE ($1::text IS NOT NULL AND email = $1) OR ($2::text IS NOT NULL AND phone = $2)`,
    [email, phone],
    { role: "service_role" }
  );
  if (existing) {
    return NextResponse.json({ error: "An account with this email or phone already exists" }, { status: 409 });
  }

  const passwordHash = hashPassword(parsed.data.password);
  const createdId = await withDbContext({ role: "service_role" }, async (client) => {
    const uRes = await client.query<{ id: string }>(
      `INSERT INTO public.users (email, phone, password_hash, role, status, email_verified, phone_verified)
       VALUES ($1, $2, $3, $4, 'active', TRUE, TRUE)
       RETURNING id`,
      [email, phone, passwordHash, parsed.data.role]
    );
    const uid = uRes.rows[0].id;
    await client.query(
      `INSERT INTO public.user_profiles (user_id, full_name) VALUES ($1, $2)`,
      [uid, parsed.data.fullName.trim()]
    );
    if (parsed.data.role === "photographer") {
      const slug = `studio-${uid.slice(0, 8)}`;
      const pRes = await client.query<{ id: string }>(
        `INSERT INTO public.photographers (user_id, studio_slug, verification_status) VALUES ($1, $2, 'verified') RETURNING id`,
        [uid, slug]
      );
      await client.query(
        `INSERT INTO public.business_profiles (photographer_id, studio_name, contact_email, contact_phone) VALUES ($1, $2, $3, $4)`,
        [pRes.rows[0].id, `${parsed.data.fullName.trim()} Studio`, email, phone]
      );
    }
    return uid;
  });

  await writeAuditLog({
    actorUserId: session.userId,
    action: "admin.user_created",
    resourceType: "user",
    resourceId: createdId,
    details: { role: parsed.data.role, email },
  });

  return NextResponse.json({ id: createdId, email, role: parsed.data.role }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const body = (await req.json()) as {
    userId: string;
    role?: "customer" | "photographer" | "admin";
    status?: "active" | "suspended" | "deleted";
    fullName?: string;
  };

  if (!body.userId) return NextResponse.json({ error: "userId required" }, { status: 400 });

  await dbQuery(
    `UPDATE public.users
     SET role = COALESCE($2, role),
         status = COALESCE($3, status)
     WHERE id = $1`,
    [body.userId, body.role ?? null, body.status ?? null],
    { role: "service_role" }
  );

  if (body.fullName) {
    await dbQuery(
      `UPDATE public.user_profiles SET full_name = $2 WHERE user_id = $1`,
      [body.userId, body.fullName.trim()],
      { role: "service_role" }
    );
  }

  await writeAuditLog({
    actorUserId: session.userId,
    action: "admin.user_updated",
    resourceType: "user",
    resourceId: body.userId,
    details: { role: body.role, status: body.status },
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId");
  if (!userId) return NextResponse.json({ error: "userId required" }, { status: 400 });
  if (userId === session.userId) {
    return NextResponse.json({ error: "Cannot delete your own active admin account" }, { status: 400 });
  }

  await dbQuery(`DELETE FROM public.users WHERE id = $1`, [userId], { role: "service_role" });
  await writeAuditLog({
    actorUserId: session.userId,
    action: "admin.user_deleted",
    resourceType: "user",
    resourceId: userId,
  });

  return NextResponse.json({ deleted: true });
}
