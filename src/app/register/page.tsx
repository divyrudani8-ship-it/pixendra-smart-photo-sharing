"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, UserPlus } from "lucide-react";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";

export default function RegisterPage() {
  const router = useRouter();
  const [role, setRole] = useState<"customer" | "photographer">("customer");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [studioName, setStudioName] = useState("");
  const [specialty, setSpecialty] = useState("Weddings & Events");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          fullName,
          email: email || undefined,
          phone: phone || undefined,
          password,
          studioName: role === "photographer" ? studioName || `${fullName} Studio` : undefined,
          specialty: role === "photographer" ? specialty : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed");
        return;
      }
      router.push(role === "photographer" ? "/studio/dashboard" : "/selfie-search?onboarding=1");
    } catch {
      setError("Network error during registration");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-zinc-950">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <Link href="/" className="mb-6 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-blue-600">
            <Camera className="h-4 w-4" />
          </span>
          <span className="text-lg font-extrabold tracking-tight">PIXSENDRA</span>
        </Link>

        <h1 className="text-2xl font-bold tracking-tight">Create your account</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
          Choose Customer / Guest to find your photos, or Photographer Studio to deliver events.
        </p>

        {/* Role Switcher */}
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5 dark:bg-zinc-800">
          <button
            type="button"
            onClick={() => setRole("customer")}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              role === "customer"
                ? "bg-white text-slate-900 shadow-sm dark:bg-zinc-900 dark:text-white"
                : "text-slate-600 dark:text-zinc-400"
            }`}
          >
            Customer / Guest
          </button>
          <button
            type="button"
            onClick={() => setRole("photographer")}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              role === "photographer"
                ? "bg-white text-slate-900 shadow-sm dark:bg-zinc-900 dark:text-white"
                : "text-slate-600 dark:text-zinc-400"
            }`}
          >
            Photographer / Studio
          </button>
        </div>

        <div className="mt-5">
          <GoogleSignInButton role={role} label={`Continue with Google as ${role === "photographer" ? "Photographer" : "Guest"}`} />
        </div>

        <div className="my-4 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <div className="h-px flex-1 bg-slate-200 dark:bg-zinc-800" />
          <span>or register with email / phone</span>
          <div className="h-px flex-1 bg-slate-200 dark:bg-zinc-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Riya Kapoor"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>
          </div>

          {role === "photographer" && (
            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-zinc-800/40 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Studio Name</label>
                <input
                  type="text"
                  required
                  value={studioName}
                  onChange={(e) => setStudioName(e.target.value)}
                  placeholder="Lumiere Films"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Specialty</label>
                <input
                  type="text"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold">Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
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
            <UserPlus className="h-4 w-4" />
            {loading ? "Creating account..." : `Create ${role === "photographer" ? "Studio" : "Guest"} Account`}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-500 dark:text-zinc-400">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-blue-600 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
