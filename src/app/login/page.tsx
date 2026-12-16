"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, ArrowRight, Lock } from "lucide-react";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const ge = sp.get("google_error");
    if (ge) {
      const messages: Record<string, string> = {
        not_configured: "Google OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured.",
        invalid_state: "Google sign-in session expired. Please try again.",
        unverified_email: "Your Google account email must be verified.",
        admin_restricted: "Administrator accounts cannot sign in on the public login page.",
        account_suspended: "This account is currently suspended.",
        oauth_failed: "Google sign-in failed. Please try again.",
      };
      setError(messages[ge] || `Google sign-in error: ${ge}`);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed");
        return;
      }
      const role = data.user?.role;
      if (role === "admin") {
        await fetch("/api/auth/logout", { method: "POST" });
        setError("Administrator accounts cannot sign in on the public guest/studio login page.");
        return;
      } else if (role === "photographer") router.push("/studio/dashboard");
      else {
        const fpRes = await fetch("/api/ai/face-profiles").catch(() => null);
        const fpData = fpRes && fpRes.ok ? await fpRes.json() : null;
        if (!fpData?.profiles || fpData.profiles.length === 0) {
          router.push("/selfie-search?onboarding=1");
        } else {
          router.push("/home");
        }
      }
    } catch {
      setError("Network error while signing in");
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (email: string) => {
    setIdentifier(email);
    setPassword("Pixsendra@2026");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-zinc-950">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <Link href="/" className="mb-6 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-blue-600">
            <Camera className="h-4 w-4" />
          </span>
          <span className="text-lg font-extrabold tracking-tight">PIXSENDRA</span>
        </Link>

        <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
          Sign in with Google, email address, or phone number.
        </p>

        <div className="mt-6">
          <GoogleSignInButton label="Sign in with Google" />
        </div>

        <div className="my-5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <div className="h-px flex-1 bg-slate-200 dark:bg-zinc-800" />
          <span>or</span>
          <div className="h-px flex-1 bg-slate-200 dark:bg-zinc-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-300">
              Email or Phone
            </label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@example.com or +91..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                Password
              </label>
              <Link href="/reset-password" className="text-xs font-semibold text-blue-600 hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            <Lock className="h-4 w-4" /> {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        {/* Seeded Dev Quick Fill */}
        <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-zinc-800/50">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Seeded Demo Accounts (Password: Pixsendra@2026)
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => fillDemo("guest@pixsendra.com")}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900"
            >
              Guest
            </button>
            <button
              type="button"
              onClick={() => fillDemo("studio@pixsendra.com")}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900"
            >
              Photographer
            </button>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-slate-500 dark:text-zinc-400">
          New to PIXSENDRA?{" "}
          <Link href="/register" className="inline-flex items-center gap-0.5 font-semibold text-blue-600 hover:underline">
            Create an account <ArrowRight className="h-3 w-3" />
          </Link>
        </p>
      </div>
    </div>
  );
}
