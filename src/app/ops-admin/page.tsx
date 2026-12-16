"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Shield } from "lucide-react";

export default function PrivateAdminPortalLoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
        setError(data.error || "Authentication failed");
        return;
      }
      if (data.user?.role !== "admin") {
        await fetch("/api/auth/logout", { method: "POST" });
        setError("Access denied: Super Administrator privileges are required.");
        return;
      }
      router.push("/admin/dashboard");
    } catch {
      setError("Network error during authentication");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 py-12 text-zinc-100">
      <div className="w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Shield className="h-5 w-5" />
          </span>
          <div>
            <div className="text-sm font-bold tracking-tight">PIXSENDRA OPS</div>
            <div className="text-xs text-zinc-400">Private Super Admin Portal</div>
          </div>
        </div>

        <h1 className="text-xl font-bold tracking-tight">Administrator Sign In</h1>
        <p className="mt-1 text-xs text-zinc-400">
          Restricted platform control plane. Unauthorized access is logged.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Admin Email
            </label>
            <input
              type="email"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="divy@pixsendra.com"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter administrator password"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-900/60 bg-red-950/50 px-3.5 py-2.5 text-xs font-medium text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Lock className="h-4 w-4" /> {loading ? "Verifying..." : "Enter Control Center"}
          </button>
        </form>
      </div>
    </div>
  );
}
