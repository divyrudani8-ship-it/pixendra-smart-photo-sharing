"use client";

import React, { useEffect, useState } from "react";
import { Palette } from "lucide-react";
import { AppShell } from "@/components/AppShell";

export default function StudioGalleriesPage() {
  const [templates, setTemplates] = useState<Array<{
    id: string;
    name: string;
    primary_color: string;
    background_color: string;
    accent_color: string;
    font_family: string;
    layout_mode: string;
    cover_style: string;
  }>>([]);
  const [events, setEvents] = useState<Array<{ id: string; title: string; template_id: string | null }>>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [sponsorName, setSponsorName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/photographer/branding")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.templates && setTemplates(d.templates));

    fetch("/api/events?scope=mine")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.events?.length) {
          setEvents(d.events);
          setSelectedEventId(d.events[0].id);
        }
      });
  }, []);

  const applyTemplate = async (templateId: string) => {
    if (!selectedEventId) return;
    const res = await fetch(`/api/events/${selectedEventId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId, sponsorName: sponsorName || undefined }),
    });
    if (res.ok) {
      setMsg("Gallery theme & sponsor branding updated for event!");
      setEvents((prev) => prev.map((e) => (e.id === selectedEventId ? { ...e, template_id: templateId } : e)));
    }
  };

  return (
    <AppShell
      mode="photographer"
      title="Gallery Themes & Customization"
      subtitle="Choose visual themes, fonts, layouts, cover styles, and sponsor branding for your event galleries."
    >
      <div className="space-y-6">
        {msg && <div className="rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-700">{msg}</div>}

        <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div>
            <label className="mb-1 block text-xs font-semibold">Select Event to Style</label>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>{ev.title}</option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label className="mb-1 block text-xs font-semibold">Sponsor Branding Label (Optional)</label>
            <input
              value={sponsorName}
              onChange={(e) => setSponsorName(e.target.value)}
              placeholder="e.g. Fujifilm India"
              className="w-full max-w-xs rounded-xl border border-slate-200 px-3.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {templates.map((t) => {
            const active = events.find((e) => e.id === selectedEventId)?.template_id === t.id;
            return (
              <div
                key={t.id}
                className={`rounded-2xl border p-5 transition ${
                  active ? "border-blue-600 ring-2 ring-blue-600/20" : "border-slate-200 dark:border-zinc-800"
                } bg-white dark:bg-zinc-900`}
              >
                <div
                  className="mb-4 flex h-24 items-end justify-between rounded-xl border p-3"
                  style={{ backgroundColor: t.background_color, color: t.primary_color }}
                >
                  <span className="text-xs font-bold" style={{ fontFamily: t.font_family }}>{t.name}</span>
                  <span className="h-4 w-4 rounded-full" style={{ backgroundColor: t.accent_color }} />
                </div>
                <p className="text-xs font-semibold flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-blue-600" /> {t.name}
                </p>
                <p className="mt-1 text-[11px] capitalize text-slate-500">
                  Layout: {t.layout_mode} • Cover: {t.cover_style} • {t.font_family}
                </p>
                <button
                  onClick={() => applyTemplate(t.id)}
                  className="mt-4 w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
                >
                  {active ? "Active Theme" : "Apply Theme"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
