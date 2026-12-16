"use client";

import React, { useState } from "react";
import Link from "next/link";
import { KeyRound } from "lucide-react";

export default function ResetPasswordPage() {
  const [step, setStep] = useState<"request" | "confirm">("request");
  const [identifier, setIdentifier] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "request", identifier }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to generate reset token");
      return;
    }
    setMessage(
      data.devResetToken
        ? `${data.message} Dev Token: ${data.devResetToken}`
        : data.message
    );
    if (data.devResetToken) setToken(data.devResetToken);
    setStep("confirm");
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "confirm", token, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to reset password");
      return;
    }
    setMessage("Password reset complete! You can now sign in.");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-zinc-950">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950">
          <KeyRound className="h-5 w-5" />
        </div>
        <h1 className="text-xl font-bold">Reset Password</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
          Enter your registered email or phone to receive a secure reset token.
        </p>

        {message && (
          <div className="mt-4 break-all rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
            {message}
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}

        {step === "request" ? (
          <form onSubmit={handleRequest} className="mt-5 space-y-4">
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Email or Phone"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white dark:bg-blue-600"
            >
              Send Reset Token
            </button>
          </form>
        ) : (
          <form onSubmit={handleConfirm} className="mt-5 space-y-4">
            <input
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Reset Token"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New Password (min 8 chars)"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white dark:bg-blue-600"
            >
              Update Password
            </button>
          </form>
        )}

        <div className="mt-5 text-center text-xs">
          <Link href="/login" className="font-semibold text-blue-600 hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
