"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";

export default function AdminEventsPage() {
  const [events, setEvents] = useState<Array<{
    id: string;
    title: string;
    studio_name: string | null;
    privacy: string;
    status: string;
    photo_count: number;
    album_count: number;
  }>>([]);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/events");
    if (res.ok) {
      const d = await res.json();
      setEvents(d.events || []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const updateEvent = async (eventId: string, status: string) => {
    await fetch("/api/admin/events", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventId, status }),
    });
    await load();
  };

  return (
    <AppShell
      mode="admin"
      title="Platform Events & Galleries"
      subtitle="Moderate public and private event galleries across all studios."
    >
      <div className="space-y-3">
        {events.map((ev) => (
          <div key={ev.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div>
              <h3 className="text-base font-bold">{ev.title}</h3>
              <p className="text-xs text-slate-500">
                Studio: {ev.studio_name} • Privacy: {ev.privacy} • Status: {ev.status} • {ev.album_count} albums • {ev.photo_count} photos
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => updateEvent(ev.id, ev.status === "active" ? "suspended" : "active")}
                className="rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-semibold dark:border-zinc-700"
              >
                {ev.status === "active" ? "Suspend Event" : "Activate Event"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
