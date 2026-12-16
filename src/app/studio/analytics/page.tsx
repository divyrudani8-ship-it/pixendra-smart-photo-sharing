"use client";

import React, { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import { AppShell } from "@/components/AppShell";

export default function StudioAnalyticsPage() {
  const [data, setData] = useState<{
    storageUsedBytes: number;
    storageLimitBytes: number;
    byEvent: Array<{
      id: string;
      title: string;
      event_date: string;
      view_count: number;
      photos_count: number;
      downloads_count: number;
      matched_guests: number;
    }>;
    metricBreakdown: Array<{ metric_type: string; count: number }>;
    revenue: { total_cents: number; order_count: number };
  } | null>(null);

  useEffect(() => {
    fetch("/api/photographer/analytics")
      .then((r) => (r.ok ? r.json() : null))
      .then(setData);
  }, []);

  if (!data) {
    return (
      <AppShell mode="photographer" title="Analytics & Reports">
        <p className="text-sm text-slate-500">Loading analytics...</p>
      </AppShell>
    );
  }

  return (
    <AppShell
      mode="photographer"
      title="Studio Analytics"
      subtitle="Event impressions, guest AI matching engagement, downloads, storage, and revenue."
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-xs text-slate-500">Paid Orders</p>
            <p className="mt-1 text-2xl font-bold">{data.revenue.order_count}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-xs text-slate-500">Total Revenue</p>
            <p className="mt-1 text-2xl font-bold">₹{(data.revenue.total_cents / 100).toFixed(2)}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-xs text-slate-500">Storage Utilized</p>
            <p className="mt-1 text-2xl font-bold">
              {(data.storageUsedBytes / (1024 * 1024)).toFixed(2)} MB
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold">
            <BarChart3 className="h-4 w-4 text-blue-600" /> Event Engagement Breakdown
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500 dark:border-zinc-800">
                  <th className="py-2.5">Event</th>
                  <th className="py-2.5">Date</th>
                  <th className="py-2.5">Photos</th>
                  <th className="py-2.5">Views</th>
                  <th className="py-2.5">Downloads</th>
                  <th className="py-2.5">AI Matched Guests</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {data.byEvent.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-3 font-semibold">{ev.title}</td>
                    <td className="py-3">{ev.event_date?.slice(0, 10)}</td>
                    <td className="py-3">{ev.photos_count}</td>
                    <td className="py-3">{ev.view_count}</td>
                    <td className="py-3">{ev.downloads_count}</td>
                    <td className="py-3">{ev.matched_guests}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
