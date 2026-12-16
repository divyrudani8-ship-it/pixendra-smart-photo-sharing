"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";

export default function AdminStoragePage() {
  const [data, setData] = useState<{
    storageProvider: string;
    aiHealth: { online: boolean; model?: string };
    storageBreakdown: Array<{ id: string; studio_name: string | null; storage_used_bytes: number; storage_limit_bytes: number }>;
    jobs: Array<{ id: string; job_type: string; status: string; attempts: number; last_error: string | null; created_at: string }>;
  } | null>(null);

  useEffect(() => {
    fetch("/api/admin/platform")
      .then((r) => (r.ok ? r.json() : null))
      .then(setData);
  }, []);

  if (!data) {
    return (
      <AppShell mode="admin" title="Storage & AI Queue Monitoring">
        <p className="text-sm text-slate-500">Loading infrastructure metrics...</p>
      </AppShell>
    );
  }

  return (
    <AppShell
      mode="admin"
      title="Storage & AI Processing Monitor"
      subtitle={`Active Storage Provider: ${data.storageProvider.toUpperCase()} • AI Engine: ${data.aiHealth.online ? "Online" : "Offline"}`}
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-4 text-base font-bold">Studio Storage Consumption</h2>
          <div className="space-y-3">
            {data.storageBreakdown.map((s) => (
              <div key={s.id} className="rounded-xl border border-slate-100 p-3 text-xs dark:border-zinc-800">
                <div className="flex justify-between font-semibold">
                  <span>{s.studio_name || s.id}</span>
                  <span>
                    {(s.storage_used_bytes / (1024 * 1024)).toFixed(2)} MB /{" "}
                    {(s.storage_limit_bytes / (1024 * 1024 * 1024)).toFixed(0)} GB
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-4 text-base font-bold">Background AI Processing Jobs</h2>
          <div className="space-y-2">
            {data.jobs.map((j) => (
              <div key={j.id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-xs dark:bg-zinc-800/60">
                <div>
                  <span className="font-semibold">{j.job_type}</span>
                  {j.last_error && <p className="text-red-600">{j.last_error}</p>}
                </div>
                <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold capitalize dark:bg-zinc-900">
                  {j.status} ({j.attempts})
                </span>
              </div>
            ))}
            {data.jobs.length === 0 && <p className="text-xs text-slate-500">No background jobs logged yet.</p>}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
