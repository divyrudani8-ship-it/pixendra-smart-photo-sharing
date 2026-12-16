"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bell, Calendar, CheckCircle2, Images, QrCode, ScanFace, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import type { GalleryPhotoItem } from "@/components/PhotoGalleryGrid";

export default function CustomerHomePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<Array<{ id: string; name: string; group_type: string; member_count: number; photo_count: number }>>([]);
  const [events, setEvents] = useState<Array<{ id: string; title: string; event_date: string; location: string | null; photo_count: number; studio_name: string | null }>>([]);
  const [matches, setMatches] = useState<GalleryPhotoItem[]>([]);
  const [faceProfiles, setFaceProfiles] = useState<Array<{ id: string; profile_name: string; selfieUrl: string | null }>>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [joinCode, setJoinCode] = useState("");
  const [joinMsg, setJoinMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/ai/face-profiles").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/groups").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/events").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/photos?scope=matches&sort=newest").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/notifications").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([fp, gr, ev, ph, nf]) => {
        setFaceProfiles(fp?.profiles || []);
        setGroups((gr?.myGroups || []).slice(0, 4));
        setEvents((ev?.events || []).slice(0, 4));
        setMatches((ph?.photos || []).slice(0, 6));
        if (typeof nf?.unreadCount === "number") setUnreadCount(nf.unreadCount);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleQuickJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setJoinMsg(null);
    const res = await fetch("/api/groups/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: joinCode.trim() }),
    });
    const d = await res.json();
    if (!res.ok) {
      setJoinMsg(d.error || "Could not join with that code");
      return;
    }
    if (d.status === "joined" || d.status === "already_member") {
      router.push(`/groups/${d.groupId}`);
      return;
    }
    setJoinMsg(`Access request submitted for "${d.groupName}".`);
    setJoinCode("");
  };

  return (
    <AppShell
      mode="customer"
      title="Welcome to PIXSENDRA"
      subtitle="Your AI-matched event moments, private photo circles, and shared galleries."
      actions={
        <Link
          href="/selfie-search"
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
        >
          <ScanFace className="h-4 w-4" /> Face Scan &amp; Search
        </Link>
      }
    >
      <div className="space-y-8">
        {/* Step 1 Face Scan Card OR Active Profile Card */}
        {!loading && faceProfiles.length === 0 ? (
          <div className="flex flex-col justify-between gap-4 rounded-3xl border border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50 p-6 dark:border-blue-900 dark:from-blue-950/50 dark:to-indigo-950/40 sm:flex-row sm:items-center">
            <div>
              <span className="rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                STEP 1 • FACE SCAN REQUIRED
              </span>
              <h2 className="mt-2 text-lg font-bold">Scan &amp; Analyze Your Face First</h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">
                Complete a quick camera scan or selfie upload so our AI can detect your face and automatically
                collect every event photograph you appear in.
              </p>
            </div>
            <Link
              href="/selfie-search?onboarding=1"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
            >
              <ScanFace className="h-4 w-4" /> Start Face Scan Now
            </Link>
          </div>
        ) : !loading && faceProfiles.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-5 py-4 dark:border-emerald-900/50 dark:bg-emerald-950/25">
            <div className="flex items-center gap-3">
              {faceProfiles[0].selfieUrl ? (
                <img src={faceProfiles[0].selfieUrl} alt={faceProfiles[0].profile_name} className="h-11 w-11 rounded-xl object-cover border" />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
              )}
              <div>
                <p className="flex items-center gap-1.5 text-sm font-bold text-emerald-900 dark:text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Face Profile Active ({faceProfiles.length})
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                  Primary: {faceProfiles[0].profile_name} • Automatic AI photo alerts enabled
                </p>
              </div>
            </div>
            <Link
              href="/selfie-search"
              className="rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-zinc-900 dark:text-emerald-300"
            >
              Re-scan or Add Face
            </Link>
          </div>
        ) : null}

        {/* Quick Stats + Quick Join */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Link href="/my-photos" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400">
              <span className="text-xs font-medium">AI Photo Matches</span>
              <Images className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{loading ? "—" : matches.length}</p>
          </Link>
          <Link href="/groups" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400">
              <span className="text-xs font-medium">Joined Groups</span>
              <Users className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{loading ? "—" : groups.length}</p>
          </Link>
          <Link href="/my-photos" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400">
              <span className="text-xs font-medium">Accessible Events</span>
              <Calendar className="h-4 w-4 text-purple-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{loading ? "—" : events.length}</p>
          </Link>
          <Link href="/notifications" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400">
              <span className="text-xs font-medium">Unread Alerts</span>
              <Bell className="h-4 w-4 text-amber-500" />
            </div>
            <p className="mt-2 text-2xl font-bold">{loading ? "—" : unreadCount}</p>
          </Link>
        </div>

        {/* Quick Join by Invite Code */}
        <form onSubmit={handleQuickJoin} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-xs font-bold">
            <QrCode className="h-4 w-4 text-blue-600" /> Have an Invite Code?
          </div>
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            placeholder="Paste group or QR invite code..."
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
          />
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
          >
            Join Circle
          </button>
          {joinMsg && <span className="text-xs text-blue-600">{joinMsg}</span>}
        </form>

        {/* Recent AI Photo Matches */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Recent Photo Matches</h2>
            <Link href="/my-photos" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline">
              View Personal Gallery <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {loading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="aspect-square animate-pulse rounded-2xl bg-slate-100 dark:bg-zinc-900" />
              ))}
            </div>
          ) : matches.length > 0 ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {matches.map((m) => (
                <Link key={m.id} href="/my-photos" className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
                  <img src={m.thumbnailUrl} alt={m.originalFilename} className="aspect-square w-full object-cover transition group-hover:scale-105" />
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                Scan your face in <Link href="/selfie-search?onboarding=1" className="font-semibold text-blue-600 underline">Face Scan</Link> to automatically discover every event photo you appear in.
              </p>
            </div>
          )}
        </section>

        {/* Groups & Events */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold">Recently Joined Groups</h2>
              <Link href="/groups" className="text-xs font-semibold text-blue-600 hover:underline">Manage Groups</Link>
            </div>
            <div className="space-y-3">
              {groups.map((g) => (
                <Link
                  key={g.id}
                  href={`/groups/${g.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-100 p-3 hover:bg-slate-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
                >
                  <div>
                    <p className="text-sm font-semibold">{g.name}</p>
                    <p className="text-xs capitalize text-slate-500">{g.group_type} • {g.member_count} members</p>
                  </div>
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium dark:bg-zinc-800">
                    {g.photo_count} photos
                  </span>
                </Link>
              ))}
              {!loading && groups.length === 0 && <p className="text-xs text-slate-500">No groups joined yet.</p>}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold">Recent Events</h2>
            </div>
            <div className="space-y-3">
              {events.map((e) => (
                <Link
                  key={e.id}
                  href={`/events/${e.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-100 p-3 hover:bg-slate-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
                >
                  <div>
                    <p className="text-sm font-semibold">{e.title}</p>
                    <p className="text-xs text-slate-500">
                      {e.event_date?.slice(0, 10)} {e.studio_name ? `• ${e.studio_name}` : ""}
                    </p>
                  </div>
                  <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    {e.photo_count} photos
                  </span>
                </Link>
              ))}
              {!loading && events.length === 0 && <p className="text-xs text-slate-500">No recent events available.</p>}
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
