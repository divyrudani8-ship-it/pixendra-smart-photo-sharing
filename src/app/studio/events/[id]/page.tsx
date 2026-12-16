"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { BookOpen, FolderPlus, Mail, Plus, RefreshCw, ScanFace, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PhotoGalleryGrid, type GalleryPhotoItem } from "@/components/PhotoGalleryGrid";
import { FlipbookViewer } from "@/components/FlipbookViewer";

export default function StudioEventDetailPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<{
    event: { id: string; title: string; event_date: string; privacy: string; location: string | null };
    albums: Array<{ id: string; title: string; is_flipbook: boolean; photo_count: number; package_price_cents: number }>;
    folders: Array<{ id: string; name: string; auto_detected: boolean; photo_count: number }>;
    photos: GalleryPhotoItem[];
    shareUrl: string;
    qrDataUrl: string;
  } | null>(null);
  const [albumTitle, setAlbumTitle] = useState("");
  const [isFlipbook, setIsFlipbook] = useState(true);
  const [albumPrice, setAlbumPrice] = useState("0");
  const [folderName, setFolderName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [showFlipbook, setShowFlipbook] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/events/${params.id}`);
    if (res.ok) setData(await res.json());
  }, [params.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const createAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceCents = Math.round(Number(albumPrice || 0) * 100);
    const res = await fetch(`/api/events/${params.id}/albums`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: albumTitle,
        isFlipbook,
        isForSale: priceCents > 0,
        packagePriceCents: priceCents,
      }),
    });
    if (res.ok) {
      setAlbumTitle("");
      setMsg("Album created!");
      await load();
    }
  };

  const createFolder = async (mode: "manual" | "auto_by_date") => {
    const res = await fetch(`/api/events/${params.id}/folders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode, name: folderName }),
    });
    if (res.ok) {
      setFolderName("");
      setMsg(mode === "auto_by_date" ? "Photos automatically organized by date!" : "Folder created!");
      await load();
    }
  };

  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/events/${params.id}/invite`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteeEmail: inviteEmail, accessLevel: "client" }),
    });
    const d = await res.json();
    if (res.ok) {
      setInviteEmail("");
      setMsg(`Invitation created: ${d.inviteUrl}`);
    }
  };

  const scanAllFaces = async () => {
    setScanning(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/events/${params.id}/scan-faces`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rescanAll: true }),
      });
      const d = await res.json();
      if (res.ok) {
        setMsg(`AI face scan complete: ${d.scanned} photo(s) scanned, ${d.totalFaces} face(s) detected, ${d.totalMatches} match(es) found.`);
        await load();
      } else {
        setMsg(d.error || "Face scan failed");
      }
    } finally {
      setScanning(false);
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    const res = await fetch(`/api/photos/${photoId}`, { method: "DELETE" });
    if (res.ok) {
      setMsg("Photo deleted and studio storage quota reclaimed.");
      await load();
    }
  };

  if (!data) {
    return (
      <AppShell mode="photographer" title="Event Workspace">
        <p className="text-sm text-slate-500">Loading event...</p>
      </AppShell>
    );
  }

  return (
    <AppShell
      mode="photographer"
      title={data.event.title}
      subtitle={`${data.event.event_date?.slice(0, 10)} • ${data.event.privacy}`}
      actions={
        <>
          <button
            onClick={scanAllFaces}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <ScanFace className="h-4 w-4" /> {scanning ? "Scanning Faces..." : "Scan All Event Faces"}
          </button>
          <button
            onClick={() => setShowFlipbook(!showFlipbook)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900"
          >
            <BookOpen className="h-4 w-4" /> {showFlipbook ? "Gallery View" : "Preview Flipbook"}
          </button>
          <Link
            href={`/studio/upload?eventId=${data.event.id}`}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-blue-600"
          >
            Upload Photos to Event
          </Link>
        </>
      }
    >
      <div className="space-y-6">
        {msg && <div className="rounded-xl bg-blue-50 p-3 text-xs font-medium text-blue-800">{msg}</div>}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* QR Share */}
          <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <img src={data.qrDataUrl} alt="QR" className="h-24 w-24 rounded-xl border p-1" />
            <div className="min-w-0">
              <p className="text-xs font-bold">Unique Event Link & QR</p>
              <p className="mt-1 truncate text-xs text-slate-500">{data.shareUrl}</p>
              <button
                onClick={() => navigator.clipboard.writeText(data.shareUrl)}
                className="mt-2 rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold dark:bg-zinc-800"
              >
                Copy Guest Link
              </button>
            </div>
          </div>

          {/* Create Album */}
          <form onSubmit={createAlbum} className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="flex items-center gap-1.5 text-sm font-bold"><Plus className="h-4 w-4 text-blue-600" /> Add Album</h3>
            <input
              required
              value={albumTitle}
              onChange={(e) => setAlbumTitle(e.target.value)}
              placeholder="Album Title (e.g. Reception)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
            />
            <div className="flex items-center justify-between gap-2 text-xs">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={isFlipbook} onChange={(e) => setIsFlipbook(e.target.checked)} />
                Flipbook
              </label>
              <input
                type="number"
                min={0}
                value={albumPrice}
                onChange={(e) => setAlbumPrice(e.target.value)}
                placeholder="Price ₹"
                className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>
            <button type="submit" className="w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white dark:bg-blue-600">
              Create Album
            </button>
          </form>

          {/* Folders & Invitations */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex gap-2">
              <input
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                placeholder="New Folder Name"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
              <button onClick={() => createFolder("manual")} className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold dark:bg-zinc-800">
                <FolderPlus className="h-4 w-4" />
              </button>
              <button
                onClick={() => createFolder("auto_by_date")}
                title="Auto-organize unfoldered photos by date"
                className="inline-flex items-center gap-1 rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700"
              >
                <Sparkles className="h-3.5 w-3.5" /> Auto-Sort
              </button>
            </div>
            <form onSubmit={sendInvite} className="flex gap-2">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Invite Guest/Client Email"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
              <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white">
                <Mail className="h-3.5 w-3.5" /> Invite
              </button>
            </form>
          </div>
        </div>

        {/* Albums & Folders Summary */}
        <div className="flex flex-wrap gap-2">
          {data.albums.map((a) => (
            <span key={a.id} className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900">
              {a.title} ({a.photo_count}) {a.is_flipbook ? "• Flipbook" : ""}
            </span>
          ))}
          {data.folders.map((f) => (
            <span key={f.id} className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-medium dark:bg-zinc-800">
              📁 {f.name} ({f.photo_count})
            </span>
          ))}
          <button onClick={() => load()} className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium">
            <RefreshCw className="h-3 w-3" /> Refresh AI Status
          </button>
        </div>

        {showFlipbook ? (
          <FlipbookViewer title={data.event.title} photos={data.photos} />
        ) : (
          <PhotoGalleryGrid photos={data.photos} allowClientSelect onDeletePhoto={handleDeletePhoto} />
        )}
      </div>
    </AppShell>
  );
}
