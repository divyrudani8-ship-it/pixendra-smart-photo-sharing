"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";

interface EventRow {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  location: string | null;
  privacy: string;
  album_count: number;
  photo_count: number;
}

export default function StudioEventsPage() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [location, setLocation] = useState("");
  const [privacy, setPrivacy] = useState<"public" | "private" | "invite_only">("invite_only");
  const [accessPin, setAccessPin] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/events?scope=mine");
    if (res.ok) {
      const d = await res.json();
      setEvents(d.events || []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        description,
        eventDate: eventDate || undefined,
        location,
        privacy,
        accessPin: accessPin || null,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || "Failed to create event");
      return;
    }
    setTitle("");
    setDescription("");
    setLocation("");
    setAccessPin("");
    setMsg(`Event "${d.event.title}" created!`);
    await load();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this event and its albums?")) return;
    await fetch(`/api/events/${id}`, { method: "DELETE" });
    await load();
  };

  return (
    <AppShell
      mode="photographer"
      title="Event Management"
      subtitle="Create events, configure privacy or access PINs, generate QR links, and manage galleries."
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form onSubmit={handleCreate} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Plus className="h-4 w-4 text-blue-600" /> Create Event
          </h2>
          {msg && <p className="rounded-xl bg-emerald-50 p-2.5 text-xs font-medium text-emerald-700">{msg}</p>}
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Event Title"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
          />
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
            />
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="City / Venue"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
          <select
            value={privacy}
            onChange={(e) => setPrivacy(e.target.value as typeof privacy)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
          >
            <option value="public">Public Gallery</option>
            <option value="invite_only">Invite-Only (Link / QR)</option>
            <option value="private">Private (PIN / Group Restricted)</option>
          </select>
          {privacy === "private" && (
            <input
              type="text"
              value={accessPin}
              onChange={(e) => setAccessPin(e.target.value)}
              placeholder="Optional Access PIN (e.g. 4829)"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
          )}
          <button type="submit" className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white dark:bg-blue-600">
            Create Event & QR
          </button>
        </form>

        <div className="space-y-3 lg:col-span-2">
          {events.map((ev) => (
            <div key={ev.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Calendar className="h-3.5 w-3.5" /> {ev.event_date?.slice(0, 10)}
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase dark:bg-zinc-800">
                    {ev.privacy}
                  </span>
                </div>
                <h3 className="mt-1 text-base font-bold">{ev.title}</h3>
                <p className="text-xs text-slate-500">
                  {ev.location || "No venue"} • {ev.album_count} albums • {ev.photo_count} photos
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={`/studio/events/${ev.id}`}
                  className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white dark:bg-blue-600"
                >
                  Manage Event
                </Link>
                <Link
                  href={`/events/${ev.id}`}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold dark:border-zinc-700"
                >
                  Guest View
                </Link>
                <button
                  onClick={() => handleDelete(ev.id)}
                  className="rounded-xl p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
