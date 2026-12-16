"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Flag,
  Heart,
  Images,
  LayoutGrid,
  MessageSquare,
  ScanFace,
  Search,
  Share2,
  ShoppingBag,
  Sparkles,
  Square,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";

export interface GalleryPhotoItem {
  id: string;
  eventId?: string | null;
  albumId?: string | null;
  eventTitle?: string | null;
  originalFilename: string;
  signedUrl: string;
  thumbnailUrl: string;
  width?: number | null;
  height?: number | null;
  priceCents?: number;
  isForSale?: boolean;
  aiStatus?: string;
  aiFacesCount?: number;
  viewCount?: number;
  downloadCount?: number;
  similarityScore?: number | null;
  matchId?: string | null;
  isFavorite?: boolean;
  isClientSelected?: boolean;
  createdAt?: string;
}

export function PhotoGalleryGrid({
  photos,
  loading = false,
  allowClientSelect = false,
  allowReportMismatch = false,
  emptyTitle = "No photographs yet",
  emptyDescription = "Photos will appear here as soon as they are matched or shared with you.",
  emptyAction,
  onToggleFavorite,
  onToggleClientSelect,
  onReportMismatch,
  onPurchasePhoto,
  onDeletePhoto,
}: {
  photos: GalleryPhotoItem[];
  loading?: boolean;
  allowClientSelect?: boolean;
  allowReportMismatch?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  onToggleFavorite?: (photoId: string) => Promise<void> | void;
  onToggleClientSelect?: (photoId: string, eventId: string) => Promise<void> | void;
  onReportMismatch?: (matchOrPhotoId: string) => Promise<void> | void;
  onPurchasePhoto?: (photo: GalleryPhotoItem) => Promise<void> | void;
  onDeletePhoto?: (photoId: string) => Promise<void> | void;
}) {
  const [layout, setLayout] = useState<"masonry" | "grid">("masonry");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<
    "smart" | "newest" | "oldest" | "most_viewed" | "most_downloaded" | "faces" | "filename"
  >("smart");
  const [faceFilter, setFaceFilter] = useState<"all" | "with_faces" | "high_match">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activePhoto, setActivePhoto] = useState<GalleryPhotoItem | null>(null);
  const [comments, setComments] = useState<Array<{ id: string; body: string; full_name: string; created_at: string }>>([]);
  const [commentInput, setCommentInput] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const visiblePhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = photos.filter((p) => {
      if (faceFilter === "with_faces" && (p.aiFacesCount ?? 0) === 0) return false;
      if (faceFilter === "high_match" && (p.similarityScore ?? 0) < 0.5) return false;
      if (q) {
        const hay = `${p.originalFilename} ${p.eventTitle || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === "smart") {
        const simDiff = (b.similarityScore ?? 0) - (a.similarityScore ?? 0);
        if (Math.abs(simDiff) > 0.0001) return simDiff;
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      }
      if (sortBy === "newest") {
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      }
      if (sortBy === "oldest") {
        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      }
      if (sortBy === "most_viewed") {
        return (b.viewCount ?? 0) - (a.viewCount ?? 0);
      }
      if (sortBy === "most_downloaded") {
        return (b.downloadCount ?? 0) - (a.downloadCount ?? 0);
      }
      if (sortBy === "faces") {
        return (b.aiFacesCount ?? 0) - (a.aiFacesCount ?? 0);
      }
      return a.originalFilename.localeCompare(b.originalFilename);
    });
    return sorted;
  }, [photos, searchQuery, sortBy, faceFilter]);

  const activeIndex = useMemo(
    () => (activePhoto ? visiblePhotos.findIndex((p) => p.id === activePhoto.id) : -1),
    [activePhoto, visiblePhotos]
  );

  const openViewer = async (photo: GalleryPhotoItem) => {
    setActivePhoto(photo);
    try {
      const res = await fetch(`/api/photos/${photo.id}/comments`);
      if (res.ok) {
        const data = await res.json();
        setComments(data.comments || []);
      }
    } catch {
      setComments([]);
    }
  };

  useEffect(() => {
    if (!activePhoto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActivePhoto(null);
      } else if (e.key === "ArrowRight" && activeIndex >= 0 && activeIndex < visiblePhotos.length - 1) {
        void openViewer(visiblePhotos[activeIndex + 1]);
      } else if (e.key === "ArrowLeft" && activeIndex > 0) {
        void openViewer(visiblePhotos[activeIndex - 1]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activePhoto, activeIndex, visiblePhotos]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === visiblePhotos.length && visiblePhotos.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visiblePhotos.map((p) => p.id));
    }
  };

  const postComment = async () => {
    if (!activePhoto || !commentInput.trim()) return;
    const res = await fetch(`/api/photos/${activePhoto.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: commentInput.trim() }),
    });
    if (res.ok) {
      const data = await res.json();
      setComments((prev) => [...prev, data.comment]);
      setCommentInput("");
    }
  };

  const handleDownload = async (ids: string[], resolution: "original" | "compressed" = "original") => {
    if (ids.length === 0) return;
    setDownloading(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/photos/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoIds: ids, resolution }),
      });

      if (res.status === 402) {
        const err = await res.json();
        setStatusMessage(err.error || "Purchase required before downloading");
        return;
      }

      if (!res.ok) {
        setStatusMessage("Download failed");
        return;
      }

      const ct = res.headers.get("content-type") || "";
      if (ct.includes("application/zip")) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `pixsendra-photos-${Date.now()}.zip`;
        a.click();
        URL.revokeObjectURL(url);
        setStatusMessage(`Downloaded ${ids.length} photo(s) as ZIP.`);
      } else {
        const data = await res.json();
        if (data.downloadUrl) {
          const a = document.createElement("a");
          a.href = data.downloadUrl;
          a.download = data.filename || "photo.jpg";
          a.click();
          setStatusMessage("Download started.");
        }
      }
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async (photo: GalleryPhotoItem) => {
    const shareUrl = `${window.location.origin}${photo.signedUrl}`;
    if (navigator.share) {
      await navigator.share({ title: photo.originalFilename, url: shareUrl }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(shareUrl);
      setStatusMessage("Signed share link copied to clipboard");
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
          <div
            key={n}
            className="aspect-[4/5] animate-pulse rounded-2xl border border-slate-200 bg-slate-100 dark:border-zinc-800 dark:bg-zinc-900"
          />
        ))}
      </div>
    );
  }

  if (photos.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">
          <Images className="h-6 w-6" />
        </div>
        <h3 className="text-base font-bold">{emptyTitle}</h3>
        <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-zinc-400">{emptyDescription}</p>
        {emptyAction && <div className="mt-4">{emptyAction}</div>}
      </div>
    );
  }

  const currentViewerPhoto = activeIndex >= 0 ? visiblePhotos[activeIndex] : activePhoto;

  return (
    <div className="space-y-4">
      {/* Unified Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setLayout("masonry")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              layout === "masonry"
                ? "bg-slate-900 text-white dark:bg-blue-600"
                : "text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
          >
            <Columns3 className="h-3.5 w-3.5" /> Masonry
          </button>
          <button
            onClick={() => setLayout("grid")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              layout === "grid"
                ? "bg-slate-900 text-white dark:bg-blue-600"
                : "text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Grid
          </button>
          <button
            onClick={toggleSelectAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            {selectedIds.length === visiblePhotos.length && visiblePhotos.length > 0 ? "Deselect All" : "Select All"}
          </button>
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            {visiblePhotos.length} of {photos.length} photos
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search photos..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 sm:w-44"
            />
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-800">
            <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort photos"
              className="bg-transparent text-xs font-semibold focus:outline-none"
            >
              <option value="smart">Sort: Match % / Smart</option>
              <option value="newest">Sort: Newest First</option>
              <option value="oldest">Sort: Oldest First</option>
              <option value="faces">Sort: Most Faces</option>
              <option value="most_viewed">Sort: Most Viewed</option>
              <option value="most_downloaded">Sort: Most Downloaded</option>
              <option value="filename">Sort: Filename (A-Z)</option>
            </select>
          </div>

          <select
            value={faceFilter}
            onChange={(e) => setFaceFilter(e.target.value as typeof faceFilter)}
            aria-label="Filter photos by AI faces"
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
          >
            <option value="all">Filter: All Photos</option>
            <option value="with_faces">Filter: Faces Detected</option>
            <option value="high_match">Filter: High Match (50%+)</option>
          </select>

          {selectedIds.length > 0 && (
            <button
              onClick={() => handleDownload(selectedIds, "original")}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading ? "Zipping..." : `Download (${selectedIds.length})`}
            </button>
          )}
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-medium text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
          {statusMessage}
        </div>
      )}

      {visiblePhotos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-zinc-800 dark:bg-zinc-900">
          No photos match your current search or filter.{" "}
          <button
            onClick={() => {
              setSearchQuery("");
              setFaceFilter("all");
            }}
            className="font-semibold text-blue-600 underline"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div
          className={
            layout === "masonry"
              ? "masonry-grid"
              : "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
          }
        >
          {visiblePhotos.map((photo) => {
            const isSelected = selectedIds.includes(photo.id);
            return (
              <div
                key={photo.id}
                className={`group relative overflow-hidden rounded-2xl border bg-white shadow-sm transition-all hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 ${
                  layout === "masonry" ? "masonry-item" : "aspect-[4/5]"
                } ${isSelected ? "ring-2 ring-blue-600" : "border-slate-200"}`}
              >
                <img
                  src={photo.thumbnailUrl || photo.signedUrl}
                  alt={photo.originalFilename}
                  onClick={() => openViewer(photo)}
                  className={`w-full cursor-pointer object-cover transition-transform duration-300 group-hover:scale-[1.02] ${
                    layout === "grid" ? "h-full" : "h-auto"
                  }`}
                />

                {/* Top Badges */}
                <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSelect(photo.id)}
                    className="pointer-events-auto rounded-lg bg-black/50 p-1.5 text-white backdrop-blur-sm transition hover:bg-black/70"
                    title="Select for bulk download"
                  >
                    {isSelected ? <CheckSquare className="h-4 w-4 text-blue-400" /> : <Square className="h-4 w-4" />}
                  </button>

                  {typeof photo.similarityScore === "number" && photo.similarityScore > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                      <Sparkles className="h-3 w-3" /> {Math.round(photo.similarityScore * 100)}%
                    </span>
                  ) : (photo.aiFacesCount ?? 0) > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                      <ScanFace className="h-3 w-3 text-blue-300" /> {photo.aiFacesCount} face{photo.aiFacesCount === 1 ? "" : "s"}
                    </span>
                  ) : null}
                </div>

                {/* Bottom Overlay Actions (always reachable on touchscreens) */}
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 via-black/45 to-transparent p-3 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-white">{photo.originalFilename}</p>
                    {photo.eventTitle && (
                      <p className="truncate text-[10px] text-zinc-300">{photo.eventTitle}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {onToggleFavorite && (
                      <button
                        onClick={() => onToggleFavorite(photo.id)}
                        className={`rounded-lg p-1.5 backdrop-blur-sm ${
                          photo.isFavorite ? "bg-rose-600 text-white" : "bg-white/20 text-white hover:bg-white/30"
                        }`}
                        title="Favorite"
                      >
                        <Heart className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {allowClientSelect && onToggleClientSelect && photo.eventId && (
                      <button
                        onClick={() => onToggleClientSelect(photo.id, photo.eventId!)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                          photo.isClientSelected
                            ? "bg-blue-600 text-white"
                            : "bg-white/20 text-white hover:bg-white/30"
                        }`}
                      >
                        {photo.isClientSelected ? "Selected" : "Select"}
                      </button>
                    )}
                    <button
                      onClick={() => openViewer(photo)}
                      className="rounded-lg bg-white/20 p-1.5 text-white hover:bg-white/30"
                      title="Full screen"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full-Screen Lightbox Viewer with Prev/Next Navigation */}
      {currentViewerPhoto && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white lg:flex-row">
          <div className="relative flex flex-1 items-center justify-center p-4">
            <div className="absolute left-4 top-4 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-zinc-200">
              {activeIndex >= 0 ? `${activeIndex + 1} / ${visiblePhotos.length}` : ""}
            </div>
            <button
              onClick={() => setActivePhoto(null)}
              className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
              aria-label="Close viewer"
            >
              <X className="h-5 w-5" />
            </button>

            {activeIndex > 0 && (
              <button
                onClick={() => openViewer(visiblePhotos[activeIndex - 1])}
                aria-label="Previous photo"
                className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white backdrop-blur-sm hover:bg-white/25"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}

            <img
              src={currentViewerPhoto.signedUrl}
              alt={currentViewerPhoto.originalFilename}
              className="max-h-[82vh] max-w-full rounded-xl object-contain"
            />

            {activeIndex >= 0 && activeIndex < visiblePhotos.length - 1 && (
              <button
                onClick={() => openViewer(visiblePhotos[activeIndex + 1])}
                aria-label="Next photo"
                className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white backdrop-blur-sm hover:bg-white/25"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>

          <div className="flex w-full flex-col border-t border-white/10 bg-zinc-900 p-5 lg:w-96 lg:border-l lg:border-t-0">
            <h3 className="truncate text-base font-semibold">{currentViewerPhoto.originalFilename}</h3>
            {currentViewerPhoto.eventTitle && (
              <p className="mt-0.5 text-xs text-zinc-400">{currentViewerPhoto.eventTitle}</p>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={() => handleDownload([currentViewerPhoto.id], "original")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Download className="h-3.5 w-3.5" /> Download Original
              </button>
              <button
                onClick={() => handleShare(currentViewerPhoto)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold hover:bg-white/20"
              >
                <Share2 className="h-3.5 w-3.5" /> Share
              </button>
              {onToggleFavorite && (
                <button
                  onClick={() => onToggleFavorite(currentViewerPhoto.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold hover:bg-white/20"
                >
                  <Heart className={`h-3.5 w-3.5 ${currentViewerPhoto.isFavorite ? "fill-rose-500 text-rose-500" : ""}`} />
                  Favorite
                </button>
              )}
              {currentViewerPhoto.isForSale && (currentViewerPhoto.priceCents || 0) > 0 && onPurchasePhoto && (
                <button
                  onClick={() => onPurchasePhoto(currentViewerPhoto)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <ShoppingBag className="h-3.5 w-3.5" /> Buy ₹{((currentViewerPhoto.priceCents || 0) / 100).toFixed(0)}
                </button>
              )}
              {allowReportMismatch && onReportMismatch && (
                <button
                  onClick={() => onReportMismatch(currentViewerPhoto.matchId || currentViewerPhoto.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/30"
                >
                  <Flag className="h-3.5 w-3.5" /> Not Me
                </button>
              )}
              {onDeletePhoto && (
                <button
                  onClick={async () => {
                    await onDeletePhoto(currentViewerPhoto.id);
                    setActivePhoto(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-500/20 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/30"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              )}
            </div>

            {/* Comments */}
            <div className="mt-6 flex flex-1 flex-col overflow-hidden border-t border-white/10 pt-4">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
                <MessageSquare className="h-3.5 w-3.5" /> Comments ({comments.length})
              </div>
              <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
                {comments.map((c) => (
                  <div key={c.id} className="rounded-xl bg-white/5 p-2.5 text-xs">
                    <span className="font-semibold text-white">{c.full_name || "Guest"}</span>
                    <p className="mt-0.5 text-zinc-300">{c.body}</p>
                  </div>
                ))}
                {comments.length === 0 && (
                  <p className="text-xs text-zinc-500">No comments yet. Start the conversation.</p>
                )}
              </div>
              <div className="mt-3 flex gap-2">
                <input
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="Write a comment..."
                  className="flex-1 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <button
                  onClick={postComment}
                  className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Post
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
