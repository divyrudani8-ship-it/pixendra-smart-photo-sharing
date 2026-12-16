"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { BookOpen, Calendar, MapPin, QrCode, ScanFace, Video } from "lucide-react";
import { PhotoGalleryGrid, type GalleryPhotoItem } from "@/components/PhotoGalleryGrid";
import { FlipbookViewer } from "@/components/FlipbookViewer";

export default function PublicEventGalleryPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<{
    event: {
      id: string;
      title: string;
      description: string | null;
      event_date: string;
      location: string | null;
      studio_name: string | null;
      studio_slug: string | null;
      sponsor_name: string | null;
      allow_selfie_search: boolean;
      primary_color: string | null;
      background_color: string | null;
      accent_color: string | null;
    };
    albums: Array<{ id: string; title: string; is_flipbook: boolean; photo_count: number; package_price_cents: number; is_for_sale: boolean }>;
    folders: Array<{ id: string; name: string; photo_count: number }>;
    photos: GalleryPhotoItem[];
    videos: Array<{ id: string; title: string; signedUrl: string }>;
    qrDataUrl: string;
  } | null>(null);
  const [pin, setPin] = useState("");
  const [requiresPin, setRequiresPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeAlbumId, setActiveAlbumId] = useState<string | null>(null);
  const [showFlipbook, setShowFlipbook] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const loadEvent = useCallback(async (pinValue?: string, albumId?: string | null) => {
    const qs = new URLSearchParams();
    if (pinValue) qs.set("pin", pinValue);
    if (albumId) qs.set("albumId", albumId);
    const res = await fetch(`/api/events/${params.id}?${qs.toString()}`);
    if (res.status === 403) {
      const err = await res.json();
      setRequiresPin(Boolean(err.requiresPin));
      setError(err.error);
      return;
    }
    if (!res.ok) {
      setError("Event not found");
      return;
    }
    setError(null);
    setRequiresPin(false);
    setData(await res.json());
  }, [params.id]);

  useEffect(() => {
    void loadEvent();
  }, [loadEvent]);

  const toggleFavorite = async (photoId: string) => {
    const res = await fetch(`/api/photos/${photoId}/favorite`, { method: "POST" });
    if (res.ok) {
      const { favorited } = await res.json();
      setData((prev) =>
        prev
          ? {
              ...prev,
              photos: prev.photos.map((p) => (p.id === photoId ? { ...p, isFavorite: favorited } : p)),
            }
          : prev
      );
    }
  };

  const toggleClientSelect = async (photoId: string, eventId: string) => {
    const res = await fetch("/api/photos/client-select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ photoId, eventId }),
    });
    if (res.ok) {
      const { selected } = await res.json();
      setData((prev) =>
        prev
          ? {
              ...prev,
              photos: prev.photos.map((p) => (p.id === photoId ? { ...p, isClientSelected: selected } : p)),
            }
          : prev
      );
    }
  };

  if (requiresPin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-zinc-950">
        <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
          <h1 className="text-xl font-bold">Private Event Gallery</h1>
          <p className="mt-1 text-xs text-slate-500">{error}</p>
          <input
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="Enter Event Access PIN"
            className="mt-4 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
          />
          <button
            onClick={() => loadEvent(pin)}
            className="mt-3 w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white dark:bg-blue-600"
          >
            Unlock Event
          </button>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center p-8 text-sm text-slate-500">
        {error || "Loading event gallery..."}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950">
      <div className="border-b border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-500 dark:text-zinc-400">
              {data.event.studio_name && (
                <Link href={`/portfolio/${data.event.studio_slug}`} className="font-semibold text-blue-600 hover:underline">
                  {data.event.studio_name}
                </Link>
              )}
              <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> {data.event.event_date?.slice(0, 10)}</span>
              {data.event.location && (
                <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {data.event.location}</span>
              )}
              {data.event.sponsor_name && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">Sponsored by {data.event.sponsor_name}</span>
              )}
            </div>
            <h1 className="mt-2 font-serif text-3xl font-bold tracking-tight">{data.event.title}</h1>
            {data.event.description && (
              <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-zinc-400">{data.event.description}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {data.event.allow_selfie_search && (
              <Link
                href={`/selfie-search?eventId=${data.event.id}`}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white dark:bg-blue-600"
              >
                <ScanFace className="h-4 w-4" /> Find My Photos
              </Link>
            )}
            <button
              onClick={() => setShowFlipbook(!showFlipbook)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-800"
            >
              <BookOpen className="h-4 w-4" /> {showFlipbook ? "Grid View" : "Flipbook Mode"}
            </button>
            <button
              onClick={() => setShowQr(!showQr)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-800"
            >
              <QrCode className="h-4 w-4" /> QR Share
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8">
        {showQr && (
          <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-zinc-800 dark:bg-zinc-900 sm:flex-row sm:text-left sm:gap-6">
            <img src={data.qrDataUrl} alt="Event QR Code" className="h-36 w-36 rounded-xl border p-1" />
            <div>
              <h3 className="text-base font-bold">Scan to Open Event Gallery</h3>
              <p className="mt-1 text-xs text-slate-500">
                Share this QR code with guests at the venue for instant selfie photo discovery.
              </p>
            </div>
          </div>
        )}

        {/* Album Pills */}
        {data.albums.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setActiveAlbumId(null);
                void loadEvent(pin || undefined, null);
              }}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
                activeAlbumId === null ? "bg-slate-900 text-white dark:bg-blue-600" : "bg-white border border-slate-200 dark:bg-zinc-900 dark:border-zinc-800"
              }`}
            >
              All Photos
            </button>
            {data.albums.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  setActiveAlbumId(a.id);
                  void loadEvent(pin || undefined, a.id);
                }}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
                  activeAlbumId === a.id ? "bg-slate-900 text-white dark:bg-blue-600" : "bg-white border border-slate-200 dark:bg-zinc-900 dark:border-zinc-800"
                }`}
              >
                {a.title} ({a.photo_count})
              </button>
            ))}
          </div>
        )}

        {showFlipbook ? (
          <FlipbookViewer title={data.event.title} photos={data.photos} />
        ) : (
          <PhotoGalleryGrid
            photos={data.photos}
            allowClientSelect
            onToggleFavorite={toggleFavorite}
            onToggleClientSelect={toggleClientSelect}
          />
        )}

        {data.videos.length > 0 && (
          <div className="space-y-3 pt-4">
            <h3 className="flex items-center gap-2 text-lg font-bold">
              <Video className="h-4 w-4 text-blue-600" /> Event Videos
            </h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {data.videos.map((v) => (
                <div key={v.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                  <video src={v.signedUrl} controls className="aspect-video w-full rounded-xl bg-black" />
                  <p className="mt-2 text-xs font-semibold">{v.title}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
