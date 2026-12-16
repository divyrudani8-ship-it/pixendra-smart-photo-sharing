import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { clearSessionCookie, getClientIp, requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne, writeAuditLog } from "@/lib/db";
import { getSignedReadUrl, putObject } from "@/lib/storage";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const { session } = auth;
  const profile = await dbQueryOne(
    `SELECT u.id, u.email, u.phone, u.role, u.status, u.email_verified, u.phone_verified, u.created_at,
            up.full_name, up.username, up.avatar_storage_key, up.bio, up.city,
            up.biometric_consent, up.biometric_consent_at, up.push_enabled, up.preferences,
            p.id AS photographer_id, p.studio_slug, p.verification_status, p.storage_used_bytes, p.storage_limit_bytes,
            bp.studio_name
     FROM public.users u
     LEFT JOIN public.user_profiles up ON up.user_id = u.id
     LEFT JOIN public.photographers p ON p.user_id = u.id
     LEFT JOIN public.business_profiles bp ON bp.photographer_id = p.id
     WHERE u.id = $1`,
    [session.userId],
    { userId: session.userId, role: session.role }
  );

  if (!profile) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const avatarUrl = profile.avatar_storage_key
    ? await getSignedReadUrl(profile.avatar_storage_key as string)
    : null;

  return NextResponse.json({
    user: {
      ...profile,
      avatarUrl,
    },
  });
}

const patchProfileSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  bio: z.string().max(400).optional(),
  city: z.string().max(80).optional(),
  biometricConsent: z.boolean().optional(),
  pushEnabled: z.boolean().optional(),
  preferences: z.record(z.unknown()).optional(),
  avatarBase64: z.string().optional(),
});

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  try {
    const body = await req.json();
    const parsed = patchProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
    }

    let avatarKey: string | undefined;
    if (parsed.data.avatarBase64 && parsed.data.avatarBase64.startsWith("data:image/")) {
      const base64Data = parsed.data.avatarBase64.split(",")[1];
      if (base64Data) {
        avatarKey = `avatars/${session.userId}/avatar.jpg`;
        await putObject(avatarKey, Buffer.from(base64Data, "base64"), "image/jpeg");
      }
    }

    await dbQuery(
      `UPDATE public.user_profiles
       SET full_name = COALESCE($2, full_name),
           bio = COALESCE($3, bio),
           city = COALESCE($4, city),
           biometric_consent = COALESCE($5, biometric_consent),
           biometric_consent_at = CASE WHEN $5 = TRUE AND biometric_consent = FALSE THEN NOW() ELSE biometric_consent_at END,
           push_enabled = COALESCE($6, push_enabled),
           preferences = COALESCE($7::jsonb, preferences),
           avatar_storage_key = COALESCE($8, avatar_storage_key)
       WHERE user_id = $1`,
      [
        session.userId,
        parsed.data.fullName ?? null,
        parsed.data.bio ?? null,
        parsed.data.city ?? null,
        parsed.data.biometricConsent ?? null,
        parsed.data.pushEnabled ?? null,
        parsed.data.preferences ? JSON.stringify(parsed.data.preferences) : null,
        avatarKey ?? null,
      ],
      { userId: session.userId, role: session.role }
    );

    await writeAuditLog({
      actorUserId: session.userId,
      action: "profile.updated",
      resourceType: "user_profile",
      resourceId: session.userId,
      ipAddress: getClientIp(req),
      details: { biometricConsent: parsed.data.biometricConsent },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update profile error:", err);
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  await writeAuditLog({
    actorUserId: session.userId,
    action: "user.account_deleted",
    resourceType: "user",
    resourceId: session.userId,
    ipAddress: getClientIp(req),
  });

  // Cascade deletes face_profiles, face_embeddings, photo_matches, user_profiles, etc.
  await dbQuery(`DELETE FROM public.users WHERE id = $1`, [session.userId], { role: "service_role" });

  const res = NextResponse.json({ deleted: true });
  clearSessionCookie(res);
  return res;
}
