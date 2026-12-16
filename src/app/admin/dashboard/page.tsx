"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  BookOpen,
  Calendar,
  Camera,
  HardDrive,
  Images,
  IndianRupee,
  Sparkles,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";

export default function AdminDashboardPage() {
  const [data, setData] = useState<{
    stats: {
      total_users: number;
      total_photographers: number;
      total_events: number;
      total_albums: number;
      total_photos: number;
      total_storage_bytes: number;
      active_subscriptions: number;
      total_revenue_cents: number;
      reported_matches_count: number;
      failed_jobs_count: number;
    } | null;
    recentAudit: Array<{ id: string; action: string; resource_type: string; actor_email: string | null; created_at: string }>;
    aiHealth: { online: boolean; model?: string; error?: string };
  } | null>(null);

  useEffect(() => {
    fetch("/api/admin/overview")
      .then((r) => (r.ok ? r.json() : null))
      .then(setData);
  }, []);

  if (!data?.stats) {
    return (
      <AppShell mode="admin" title="Super Admin Dashboard">
        <p className="text-sm text-slate-500">Loading platform telemetry (Admin role required)...</p>
      </AppShell>
    );
  }

  const s = data.stats;
  const cards = [
    { label: "Total Users", value: s.total_users, icon: Users },
    { label: "Photographers", value: s.total_photographers, icon: Camera },
    { label: "Total Events", value: s.total_events, icon: Calendar },
    { label: "Total Albums", value: s.total_albums, icon: BookOpen },
    { label: "Total Photos", value: s.total_photos, icon: Images },
    { label: "Total Storage", value: `${(s.total_storage_bytes / (1024 * 1024)).toFixed(2)} MB`, icon: HardDrive },
    { label: "Active Subscriptions", value: s.active_subscriptions, icon: Sparkles },
    { label: "Total Revenue", value: `₹${(s.total_revenue_cents / 100).toFixed(2)}`, icon: IndianRupee },
  ];

  return (
    <AppShell
      mode="admin"
      title="Platform Control Center"
      subtitle="Live database metrics, AI microservice health, and security audit trail."
    >
      <div className="space-y-6">
        <div
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-semibold ${
            data.aiHealth.online
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
        >
          <span>
            AI Facial Recognition Microservice: {data.aiHealth.online ? `Online (${data.aiHealth.model})` : `Offline (${data.aiHealth.error})`}
          </span>
          <span>Reported Matches: {s.reported_matches_count} • Failed AI Jobs: {s.failed_jobs_count}</span>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                  <span>{c.label}</span>
                  <Icon className="h-4 w-4 text-blue-600" />
                </div>
                <p className="mt-2 text-2xl font-bold">{c.value}</p>
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold">
            <Activity className="h-4 w-4 text-blue-600" /> Recent Platform Audit Logs
          </h2>
          <div className="space-y-2">
            {data.recentAudit.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5 text-xs dark:bg-zinc-800/60">
                <div>
                  <span className="font-bold">{a.action}</span>
                  <span className="ml-2 text-slate-500">({a.resource_type}) • {a.actor_email || "system"}</span>
                </div>
                <span className="text-slate-400">{new Date(a.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
