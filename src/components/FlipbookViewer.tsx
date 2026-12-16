"use client";

import React, { useState } from "react";
import { ChevronLeft, ChevronRight, BookOpen } from "lucide-react";
import type { GalleryPhotoItem } from "./PhotoGalleryGrid";

export function FlipbookViewer({
  title,
  photos,
}: {
  title: string;
  photos: GalleryPhotoItem[];
}) {
  const [spreadIndex, setSpreadIndex] = useState(0);
  const totalSpreads = Math.max(1, Math.ceil(photos.length / 2));
  const leftPhoto = photos[spreadIndex * 2];
  const rightPhoto = photos[spreadIndex * 2 + 1];

  if (photos.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-zinc-800 dark:bg-zinc-900">
        Add photos to this album to preview the interactive Digital Flipbook.
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-900 via-zinc-900 to-slate-950 p-6 text-white shadow-xl dark:border-zinc-800">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-amber-400" />
          <span className="font-serif text-lg font-semibold">{title} — Digital Flipbook</span>
        </div>
        <span className="text-xs text-zinc-400">
          Spread {spreadIndex + 1} of {totalSpreads}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl bg-zinc-950/70 p-4 shadow-inner md:grid-cols-2">
        <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-zinc-900">
          {leftPhoto ? (
            <img
              src={leftPhoto.signedUrl}
              alt={leftPhoto.originalFilename}
              className="h-full w-full object-cover transition-all duration-500"
            />
          ) : (
            <span className="text-xs text-zinc-500">Cover Page</span>
          )}
        </div>
        <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-zinc-900">
          {rightPhoto ? (
            <img
              src={rightPhoto.signedUrl}
              alt={rightPhoto.originalFilename}
              className="h-full w-full object-cover transition-all duration-500"
            />
          ) : (
            <span className="font-serif text-sm italic text-zinc-500">End of Album</span>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center justify-center gap-4">
        <button
          onClick={() => setSpreadIndex((p) => Math.max(0, p - 1))}
          disabled={spreadIndex === 0}
          className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/20 disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" /> Prev Spread
        </button>
        <button
          onClick={() => setSpreadIndex((p) => Math.min(totalSpreads - 1, p + 1))}
          disabled={spreadIndex >= totalSpreads - 1}
          className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/20 disabled:opacity-40"
        >
          Next Spread <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
