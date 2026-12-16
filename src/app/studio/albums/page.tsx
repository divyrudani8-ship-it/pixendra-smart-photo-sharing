"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, ArrowRight } from "lucide-react";
import { AppShell } from "@/components/AppShell";

export default function StudioAlbumsPage() {
  const [events, setEvents] = useState<Array<{ id: string; title: string; event_date: string; album_count: number; photo_count: number }>>([]);

  useEffect(() => {
    fetch("/api/events?scope=mine")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.events && setEvents(d.events));
  }, []);

  return (
    <AppShell
      mode="photographer"
      title="Digital Albums & Flipbooks"
      subtitle="Manage albums inside your events, enable interactive Flipbook mode, and set package pricing."
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {events.map((ev) => (
          <div key={ev.id} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center gap-2 text-blue-600">
              <BookOpen className="h-4 w-4" />
              <span className="text-xs font-semibold">{ev.album_count} album(s)</span>
            </div>
            <h3 className="mt-2 text-base font-bold">{ev.title}</h3>
            <p className="mt-1 text-xs text-slate-500">
              {ev.event_date?.slice(0, 10)} • {ev.photo_count} total photos
            </p>
            <div className="mt-4 flex gap-2">
              <Link
                href={`/studio/events/${ev.id}`}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white dark:bg-blue-600"
              >
                Open Albums & Flipbook <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
