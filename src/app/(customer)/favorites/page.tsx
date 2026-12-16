"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { PhotoGalleryGrid, type GalleryPhotoItem } from "@/components/PhotoGalleryGrid";

export default function FavoritesPage() {
  const [photos, setPhotos] = useState<GalleryPhotoItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadFavorites = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/photos?scope=favorites");
      if (res.ok) {
        const data = await res.json();
        setPhotos(data.photos || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFavorites();
  }, [loadFavorites]);

  const toggleFavorite = async (photoId: string) => {
    await fetch(`/api/photos/${photoId}/favorite`, { method: "POST" });
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
  };

  return (
    <AppShell
      mode="customer"
      title="Favorites"
      subtitle="Your curated collection of favorite event photographs."
    >
      <PhotoGalleryGrid
        photos={photos}
        loading={loading}
        emptyTitle="No favorite photos yet"
        emptyDescription="Tap the heart icon on any event or matched photograph to save it here for quick download."
        emptyAction={
          <Link
            href="/my-photos"
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white dark:bg-blue-600"
          >
            Browse My Photos
          </Link>
        }
        onToggleFavorite={toggleFavorite}
      />
    </AppShell>
  );
}
