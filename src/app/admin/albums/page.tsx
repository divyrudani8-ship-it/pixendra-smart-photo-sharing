"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";

export default function AdminAlbumsPage() {
  const [albums, setAlbums] = useState<Array<{
    id: string;
    title: string;
    event_title: string | null;
    is_flipbook: boolean;
    is_for_sale: boolean;
    package_price_cents: number;
    photo_count: number;
  }>>([]);

  useEffect(() => {
    fetch("/api/admin/events")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.albums && setAlbums(d.albums));
  }, []);

  return (
    <AppShell
      mode="admin"
      title="Platform Albums"
      subtitle="Inspect all digital albums, flipbooks, and commercial album packages."
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {albums.map((a) => (
          <div key={a.id} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="text-base font-bold">{a.title}</h3>
            <p className="mt-1 text-xs text-slate-500">Event: {a.event_title || "N/A"}</p>
            <p className="mt-2 text-xs font-medium">
              {a.photo_count} photos • {a.is_flipbook ? "Flipbook Enabled" : "Standard"} •{" "}
              {a.is_for_sale ? `₹${(a.package_price_cents / 100).toFixed(0)}` : "Free"}
            </p>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
