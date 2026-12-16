import { NextRequest, NextResponse } from "next/server";
import { isHttpsRequest } from "@/lib/auth";
import {
  buildGoogleAuthUrl,
  createOAuthState,
  getGoogleRedirectUri,
  GOOGLE_STATE_COOKIE,
  isGoogleOAuthConfigured,
} from "@/lib/auth/google";

export async function GET(req: NextRequest) {
  const { searchParams, origin } = new URL(req.url);
  const mode = searchParams.get("mode");
  const redirectUri = getGoogleRedirectUri(origin);
  const configured = isGoogleOAuthConfigured();

  if (mode === "status") {
    return NextResponse.json({
      configured,
      redirectUri,
      requiredEnvVars: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    });
  }

  if (!configured) {
    const accept = req.headers.get("accept") || "";
    if (accept.includes("application/json")) {
      return NextResponse.json(
        {
          configured: false,
          error:
            "Google Sign-In is not configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local.",
          redirectUri,
        },
        { status: 501 }
      );
    }
    return NextResponse.redirect(new URL("/login?google_error=not_configured", req.url));
  }

  const roleParam = searchParams.get("role") === "photographer" ? "photographer" : "customer";
  const state = createOAuthState(roleParam);
  const authUrl = buildGoogleAuthUrl({ state, redirectUri });

  const res = NextResponse.redirect(authUrl);
  res.cookies.set(GOOGLE_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: 600,
  });
  return res;
}
