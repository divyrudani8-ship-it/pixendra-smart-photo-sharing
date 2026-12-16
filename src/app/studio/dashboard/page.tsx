"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  Download,
  Eye,
  HardDrive,
  Images,
  IndianRupee,
  Plus,
  Upload,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";

export default function StudioDashboardPage() {
  const [data, setData] = useState<{
    photographer: {
      studio_name: string | null;
      studio_slug: string;
      verification_status: string;
      storageUsedBytes: number;
      storageLimitBytes: number;
    };
    usage: {
      planName: string;
      planSlug: string;
      storageUsedBytes: number;
      storageLimitBytes: number;
      monthlyUploadsUsed: number;
      monthlyUploadLimit: number;
      eventsUsed: number;
      maxEvents: number;
    };
    stats: {
      total_events: number;
      total_albums: number;
      total_photos: number;
      total_views: number;
      total_downloads: number;
      total_guests: number;
      total_revenue_cents: number;
    };
    recentEvents: Array<{
      id: string;
      title: string;
      event_date: string;
      privacy: string;
      view_count: number;
      photo_count: number;
    }>;
    recentActivities: Array<{ metric_type: string; recorded_at: string }>;
  } | null>(null);

  useEffect(() => {
    fetch("/api/photographer/dashboard")
      .then((r) => (r.ok ? r.json() : null))
      .then(setData);
  }, []);

  if (!data) {
    return (
      <AppShell mode="photographer" title="Studio Dashboard">
        <p className="text-sm text-slate-500">Loading studio metrics...</p>
      </AppShell>
    );
  }

  const usedMb = (data.photographer.storageUsedBytes / (1024 * 1024)).toFixed(2);
  const limitGb = (data.photographer.storageLimitBytes / (1024 * 1024 * 1024)).toFixed(1);
  const pct = Math.min(100, (data.photographer.storageUsedBytes / Math.max(1, data.photographer.storageLimitBytes)) * 100);
  const monthlyPct = Math.min(
    100,
    ((data.usage?.monthlyUploadsUsed ?? 0) / Math.max(1, data.usage?.monthlyUploadLimit ?? 1500)) * 100
  );
  const eventsPct = Math.min(
    100,
    ((data.usage?.eventsUsed ?? 0) / Math.max(1, data.usage?.maxEvents ?? 5)) * 100
  );

  const cards = [
    { label: "Total Events", value: data.stats.total_events, icon: Calendar },
    { label: "Total Albums", value: data.stats.total_albums, icon: BookOpen },
    { label: "Total Photographs", value: data.stats.total_photos, icon: Images },
    { label: "Total Guests", value: data.stats.total_guests, icon: Users },
    { label: "Photo & Event Views", value: data.stats.total_views, icon: Eye },
    { label: "Total Downloads", value: data.stats.total_downloads, icon: Download },
    { label: "Revenue", value: `₹${(data.stats.total_revenue_cents / 100).toFixed(0)}`, icon: IndianRupee },
  ];

  return (
    <AppShell
      mode="photographer"
      title={data.photographer.studio_name || "Photographer Studio"}
      subtitle={`Verification: ${data.photographer.verification_status} • Slug: /portfolio/${data.photographer.studio_slug}`}
      actions={
        <>
          <Link
            href="/studio/events"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900"
          >
            <Plus className="h-4 w-4" /> New Event
          </Link>
          <Link
            href="/studio/upload"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
          >
            <Upload className="h-4 w-4" /> Bulk Upload
          </Link>
        </>
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-zinc-400">
                  <span>{c.label}</span>
                  <Icon className="h-4 w-4 text-blue-600" />
                </div>
                <p className="mt-2 text-2xl font-bold">{c.value}</p>
              </div>
            );
          })}

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-zinc-400">
              <span>Storage Used</span>
              <HardDrive className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-lg font-bold">
              {usedMb} MB <span className="text-xs font-normal text-slate-500">/ {limitGb} GB</span>
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
              <div className="h-full rounded-full bg-emerald-600" style={{ width: `${Math.max(2, pct)}%` }} />
            </div>
          </div>
        </div>

        {/* Plan Usage Meters */}
        {data.usage && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">Plan Usage Meters ({data.usage.planName})</h2>
                <p className="text-xs text-slate-500">Real-time storage, monthly photo upload quota, and event capacity.</p>
              </div>
              <Link href="/studio/settings" className="text-xs font-semibold text-blue-600 hover:underline">
                Manage / Upgrade Plan →
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <div>
                <div className="flex justify-between text-xs font-semibold">
                  <span>Storage Used</span>
                  <span>{usedMb} MB / {limitGb} GB ({pct.toFixed(1)}%)</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                  <div
                    className={`h-full rounded-full ${pct >= 90 ? "bg-red-600" : "bg-emerald-600"}`}
                    style={{ width: `${Math.max(2, pct)}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs font-semibold">
                  <span>Photos Uploaded This Month</span>
                  <span>{data.usage.monthlyUploadsUsed} / {data.usage.monthlyUploadLimit.toLocaleString()}</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                  <div
                    className={`h-full rounded-full ${monthlyPct >= 90 ? "bg-red-600" : "bg-blue-600"}`}
                    style={{ width: `${Math.max(2, monthlyPct)}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs font-semibold">
                  <span>Events Created</span>
                  <span>{data.usage.eventsUsed} / {data.usage.maxEvents}</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                  <div
                    className={`h-full rounded-full ${eventsPct >= 90 ? "bg-amber-600" : "bg-indigo-600"}`}
                    style={{ width: `${Math.max(2, eventsPct)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold">Recent Events</h2>
              <Link href="/studio/events" className="text-xs font-semibold text-blue-600 hover:underline">
                Manage All
              </Link>
            </div>
            <div className="space-y-3">
              {data.recentEvents.map((ev) => (
                <Link
                  key={ev.id}
                  href={`/studio/events/${ev.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-100 p-3 hover:bg-slate-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
                >
                  <div>
                    <p className="text-sm font-semibold">{ev.title}</p>
                    <p className="text-xs capitalize text-slate-500">
                      {ev.event_date?.slice(0, 10)} • {ev.privacy}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="font-semibold">{ev.photo_count} photos</p>
                    <p className="text-slate-500">{ev.view_count} views</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="mb-4 text-base font-bold">Recent Activity Stream</h2>
            <div className="space-y-2.5">
              {data.recentActivities.map((act, idx) => (
                <div key={idx} className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-zinc-800/60">
                  <span className="font-semibold capitalize">{act.metric_type.replace("_", " ")}</span>
                  <span className="text-slate-500">{new Date(act.recorded_at).toLocaleString()}</span>
                </div>
              ))}
              {data.recentActivities.length === 0 && (
                <p className="text-xs text-slate-500">Activity will appear as guests view and download photos.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
