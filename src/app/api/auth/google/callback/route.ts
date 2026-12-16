import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getClientIp, hashPassword, setSessionCookie } from "@/lib/auth";
import {
  exchangeGoogleCode,
  fetchGoogleUserInfo,
  getGoogleRedirectUri,
  GOOGLE_STATE_COOKIE,
  isGoogleOAuthConfigured,
  parseOAuthStateRole,
} from "@/lib/auth/google";
import { dbQuery, dbQueryOne, withDbContext, writeAuditLog } from "@/lib/db";
import type { UserRole } from "@/types";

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

export async function GET(req: NextRequest) {
  const { searchParams, origin } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state") || "";
  const oauthError = searchParams.get("error");
  const cookieState = req.cookies.get(GOOGLE_STATE_COOKIE)?.value || "";

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(new URL("/login?google_error=not_configured", origin));
  }

  if (oauthError) {
    return NextResponse.redirect(new URL(`/login?google_error=${encodeURIComponent(oauthError)}`, origin));
  }

  // Verify CSRF state cookie
  const a = Buffer.from(state);
  const b = Buffer.from(cookieState);
  if (!code || !state || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.redirect(new URL("/login?google_error=invalid_state", origin));
  }

  try {
    const redirectUri = getGoogleRedirectUri(origin);
    const tokens = await exchangeGoogleCode({ code, redirectUri });
    const googleUser = await fetchGoogleUserInfo(tokens.access_token);

    if (!googleUser.email || !googleUser.email_verified) {
      return NextResponse.redirect(new URL("/login?google_error=unverified_email", origin));
    }

    const email = googleUser.email.trim().toLowerCase();
    const displayName = googleUser.name?.trim() || email.split("@")[0];
    const requestedRole = parseOAuthStateRole(state);

    const existing = await dbQueryOne<{
      id: string;
      email: string | null;
      phone: string | null;
      role: UserRole;
      status: string;
      full_name: string | null;
      photographer_id: string | null;
    }>(
      `SELECT u.id, u.email, u.phone, u.role, u.status, up.full_name, p.id AS photographer_id
       FROM public.users u
       LEFT JOIN public.user_profiles up ON up.user_id = u.id
       LEFT JOIN public.photographers p ON p.user_id = u.id
       WHERE LOWER(u.email) = $1
       LIMIT 1`,
      [email],
      { role: "service_role" }
    );

    if (existing?.role === "admin") {
      return NextResponse.redirect(new URL("/login?google_error=admin_restricted", origin));
    }

    if (existing && existing.status !== "active") {
      return NextResponse.redirect(new URL("/login?google_error=account_suspended", origin));
    }

    let userId: string;
    let finalRole: UserRole;
    let finalName: string;
    let photographerId: string | null = null;
    let phone: string | null = null;

    if (existing) {
      userId = existing.id;
      finalRole = existing.role;
      finalName = existing.full_name || displayName;
      photographerId = existing.photographer_id;
      phone = existing.phone;

      await dbQuery(
        `UPDATE public.users SET email_verified = TRUE, last_login_at = NOW() WHERE id = $1`,
        [userId],
        { role: "service_role" }
      );
    } else {
      const randomPasswordHash = hashPassword(crypto.randomBytes(32).toString("hex"));
      const created = await withDbContext({ role: "service_role" }, async (client) => {
        const uRes = await client.query<{ id: string }>(
          `INSERT INTO public.users (email, password_hash, role, status, email_verified, last_login_at)
           VALUES ($1, $2, $3, 'active', TRUE, NOW())
           RETURNING id`,
          [email, randomPasswordHash, requestedRole]
        );
        const uid = uRes.rows[0].id;
        await client.query(
          `INSERT INTO public.user_profiles (user_id, full_name, username)
           VALUES ($1, $2, $3)`,
          [uid, displayName, slugify(displayName)]
        );

        let pId: string | null = null;
        if (requestedRole === "photographer") {
          const studioName = `${displayName} Studio`;
          const pRes = await client.query<{ id: string }>(
            `INSERT INTO public.photographers (user_id, studio_slug, verification_status)
             VALUES ($1, $2, 'pending')
             RETURNING id`,
            [uid, slugify(studioName)]
          );
          pId = pRes.rows[0].id;
          await client.query(
            `INSERT INTO public.business_profiles (photographer_id, studio_name, contact_email)
             VALUES ($1, $2, $3)`,
            [pId, studioName, email]
          );
          const freePlan = await client.query<{ id: string }>(
            `SELECT id FROM public.subscription_plans WHERE slug = 'free' LIMIT 1`
          );
          if (freePlan.rows[0]) {
            await client.query(
              `INSERT INTO public.subscriptions (user_id, plan_id, status, billing_cycle)
               VALUES ($1, $2, 'active', 'monthly')`,
              [uid, freePlan.rows[0].id]
            );
          }
        }

        return { uid, pId };
      });

      userId = created.uid;
      finalRole = requestedRole;
      finalName = displayName;
      photographerId = created.pId;

      await writeAuditLog({
        actorUserId: userId,
        action: "user.google_oauth_registered",
        resourceType: "user",
        resourceId: userId,
        ipAddress: getClientIp(req),
        details: { role: finalRole, provider: "google" },
      });
    }

    let destination = "/home";
    if (finalRole === "photographer") {
      destination = "/studio/dashboard";
    } else {
      const fpCount = await dbQueryOne<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM public.face_profiles WHERE user_id = $1 AND is_active = TRUE`,
        [userId],
        { role: "service_role" }
      );
      destination = (fpCount?.cnt ?? 0) === 0 ? "/selfie-search?onboarding=1" : "/home";
    }

    const res = NextResponse.redirect(new URL(destination, origin));
    res.cookies.set(GOOGLE_STATE_COOKIE, "", { path: "/", maxAge: 0 });
    setSessionCookie(
      res,
      {
        userId,
        email,
        phone,
        role: finalRole,
        fullName: finalName,
        photographerId,
      },
      req
    );
    return res;
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return NextResponse.redirect(new URL("/login?google_error=oauth_failed", origin));
  }
}
