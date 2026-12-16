"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";

interface NotificationRow {
  id: string;
  type: string;
  title: string;
  message: string;
  link_url: string | null;
  is_read: boolean;
  created_at: string;
}

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationRow[]>([]);

  const load = useCallback(async () => {
    const res = await fetch("/api/notifications");
    if (res.ok) {
      const data = await res.json();
      setItems(data.notifications || []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markAllRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    await load();
  };

  return (
    <AppShell
      mode="customer"
      title="Notifications"
      subtitle="AI match alerts, event invitations, group approvals, and download updates."
      actions={
        <button
          onClick={markAllRead}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <CheckCheck className="h-4 w-4" /> Mark All Read
        </button>
      }
    >
      <div className="space-y-3">
        {items.map((n) => (
          <div
            key={n.id}
            className={`flex items-start justify-between gap-4 rounded-2xl border p-4 ${
              n.is_read
                ? "border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
                : "border-blue-200 bg-blue-50/60 dark:border-blue-900 dark:bg-blue-950/30"
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-xl bg-blue-100 p-2 text-blue-600 dark:bg-blue-950">
                <Bell className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-bold">{n.title}</p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-400">{n.message}</p>
                <p className="mt-1 text-[11px] text-slate-400">{new Date(n.created_at).toLocaleString()}</p>
              </div>
            </div>
            {n.link_url && (
              <Link
                href={n.link_url}
                className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-blue-600"
              >
                Open
              </Link>
            )}
          </div>
        ))}
        {items.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-zinc-800 dark:bg-zinc-900">
            You are all caught up!
          </div>
        )}
      </div>
    </AppShell>
  );
}
