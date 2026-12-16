"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/AppShell";

export default function AdminPhotographersPage() {
  const [photographers, setPhotographers] = useState<Array<{
    id: string;
    studio_name: string | null;
    studio_slug: string;
    full_name: string | null;
    email: string | null;
    verification_status: string;
    event_count: number;
    storage_used_bytes: number;
    storage_limit_bytes: number;
  }>>([]);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/photographers");
    if (res.ok) {
      const d = await res.json();
      setPhotographers(d.photographers || []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setVerification = async (photographerId: string, verificationStatus: string) => {
    await fetch("/api/admin/photographers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ photographerId, verificationStatus }),
    });
    await load();
  };

  return (
    <AppShell
      mode="admin"
      title="Photographer & Studio Management"
      subtitle="Verify studios, inspect storage quotas, and suspend or approve photographer accounts."
    >
      <div className="space-y-3">
        {photographers.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold">{p.studio_name || p.studio_slug}</h3>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                    p.verification_status === "verified"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {p.verification_status === "verified" ? <CheckCircle2 className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
                  {p.verification_status}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Owner: {p.full_name} ({p.email}) • {p.event_count} events • Storage:{" "}
                {(p.storage_used_bytes / (1024 * 1024)).toFixed(2)} MB /{" "}
                {(p.storage_limit_bytes / (1024 * 1024 * 1024)).toFixed(0)} GB
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setVerification(p.id, "verified")}
                className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                Verify
              </button>
              <button
                onClick={() => setVerification(p.id, "suspended")}
                className="rounded-xl border border-red-200 px-3.5 py-1.5 text-xs font-semibold text-red-600"
              >
                Suspend
              </button>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
