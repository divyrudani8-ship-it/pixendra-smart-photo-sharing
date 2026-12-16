"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ScanFace } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PhotoGalleryGrid, type GalleryPhotoItem } from "@/components/PhotoGalleryGrid";

export default function MyPhotosPage() {
  const [photos, setPhotos] = useState<GalleryPhotoItem[]>([]);
  const [scope, setScope] = useState<"matches" | "all_accessible">("matches");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const loadPhotos = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/photos?scope=${scope}`);
      if (res.ok) {
        const data = await res.json();
        setPhotos(data.photos || []);
      }
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  const handleToggleFavorite = async (photoId: string) => {
    const res = await fetch(`/api/photos/${photoId}/favorite`, { method: "POST" });
    if (res.ok) {
      const { favorited } = await res.json();
      setPhotos((prev) => prev.map((p) => (p.id === photoId ? { ...p, isFavorite: favorited } : p)));
    }
  };

  const handleReportMismatch = async (matchId: string) => {
    const res = await fetch(`/api/ai/matches/${matchId}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "User reported incorrect AI facial match" }),
    });
    if (res.ok) {
      setNotice("Match feedback recorded and photo removed from your personal matches.");
      await loadPhotos();
    }
  };

  const handlePurchasePhoto = async (photo: GalleryPhotoItem) => {
    setNotice(null);
    const res = await fetch("/api/payments/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderType: "single_photo", targetId: photo.id }),
    });
    const data = await res.json();
    if (!data.razorpay?.configured) {
      setNotice(
        `Order ${data.orderId} created for ₹${((photo.priceCents || 0) / 100).toFixed(0)}. ${data.razorpay?.message}`
      );
      return;
    }
    setNotice(`Razorpay order ${data.razorpay.razorpayOrderId} initialized.`);
  };

  return (
    <AppShell
      mode="customer"
      title="My Photo Gallery"
      subtitle="Browse your AI-matched event photographs or switch to all shared & public galleries."
      actions={
        <Link
          href="/selfie-search"
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
        >
          <ScanFace className="h-4 w-4" /> Face Scan
        </Link>
      }
    >
      <div className="space-y-4">
        <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <button
            onClick={() => setScope("matches")}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              scope === "matches"
                ? "bg-slate-900 text-white dark:bg-blue-600"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            AI Matched Photos
          </button>
          <button
            onClick={() => setScope("all_accessible")}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              scope === "all_accessible"
                ? "bg-slate-900 text-white dark:bg-blue-600"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            All Shared &amp; Public Photos
          </button>
        </div>

        {notice && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            {notice}
          </div>
        )}

        <PhotoGalleryGrid
          photos={photos}
          loading={loading}
          allowReportMismatch={scope === "matches"}
          emptyTitle={scope === "matches" ? "No AI face matches yet" : "No shared photos available yet"}
          emptyDescription={
            scope === "matches"
              ? "Scan your face once and our AI will automatically find every event photo you appear in."
              : "Join an event or photo group via invite code to browse shared albums here."
          }
          emptyAction={
            scope === "matches" ? (
              <Link
                href="/selfie-search?onboarding=1"
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white dark:bg-blue-600"
              >
                <ScanFace className="h-4 w-4" /> Scan Your Face
              </Link>
            ) : (
              <Link
                href="/groups"
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white dark:bg-blue-600"
              >
                Explore Groups
              </Link>
            )
          }
          onToggleFavorite={handleToggleFavorite}
          onReportMismatch={handleReportMismatch}
          onPurchasePhoto={handlePurchasePhoto}
        />
      </div>
    </AppShell>
  );
}
