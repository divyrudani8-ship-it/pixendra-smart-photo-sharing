"use client";

import React, { useEffect, useState } from "react";
import { Cloud, FolderUp, RefreshCw, Upload } from "lucide-react";
import { AppShell } from "@/components/AppShell";

export default function StudioUploadPage() {
  const [events, setEvents] = useState<Array<{ id: string; title: string }>>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [applyWatermark, setApplyWatermark] = useState(false);
  const [priceInr, setPriceInr] = useState("0");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<Array<{ id: string; filename: string; kind: string; duplicate?: boolean; thumbnailUrl?: string }>>([]);
  const [cloudProviders, setCloudProviders] = useState<Array<{ id: string; name: string; configured: boolean; requiredEnvVars: string[] }>>([]);
  const [cloudMsg, setCloudMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/events?scope=mine")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.events?.length) {
          setEvents(d.events);
          setSelectedEventId(d.events[0].id);
        }
      });

    fetch("/api/integrations/cloud-import")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.providers && setCloudProviders(d.providers));
  }, []);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length) {
      setFiles((prev) => [...prev, ...Array.from(e.dataTransfer.files)]);
    }
  };

  const handleUpload = async () => {
    if (!selectedEventId || files.length === 0) return;
    setUploading(true);
    setError(null);
    setProgress(15);

    try {
      const form = new FormData();
      form.append("eventId", selectedEventId);
      form.append("applyWatermark", String(applyWatermark));
      form.append("priceCents", String(Math.round(Number(priceInr || 0) * 100)));

      files.forEach((f) => {
        form.append("files", f);
        const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || "";
        form.append("folderPaths", rel);
      });

      setProgress(55);
      const res = await fetch("/api/photos/upload", { method: "POST", body: form });
      const data = await res.json();
      setProgress(100);

      if (!res.ok) {
        setError(data.error || "Upload failed");
        return;
      }
      setResults(data.items || []);
      setFiles([]);
    } catch {
      setError("Network error during upload. Click Upload again to retry.");
    } finally {
      setUploading(false);
    }
  };

  const retryAi = async (photoId: string) => {
    await fetch(`/api/photos/${photoId}/retry-ai`, { method: "POST" });
    setCloudMsg("AI face indexing re-queued for photo.");
  };

  const triggerCloudImport = async (providerId: string) => {
    setCloudMsg(null);
    const res = await fetch("/api/integrations/cloud-import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: providerId }),
    });
    const d = await res.json();
    setCloudMsg(d.error || "Cloud sync queued!");
  };

  return (
    <AppShell
      mode="photographer"
      title="Bulk Photo & Video Upload"
      subtitle="Drag-and-drop, multi-file, folder uploads with SHA-256 deduplication, thumbnails, and async AI face indexing."
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Target Event</label>
                <select
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>{ev.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Per-Photo Price (₹, 0 = Free)</label>
                <input
                  type="number"
                  min={0}
                  value={priceInr}
                  onChange={(e) => setPriceInr(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <label className="flex items-end gap-2 pb-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={applyWatermark}
                  onChange={(e) => setApplyWatermark(e.target.checked)}
                />
                Apply Studio Watermark
              </label>
            </div>

            {/* Drop Zone */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-10 text-center dark:border-zinc-700 dark:bg-zinc-800/40"
            >
              <Upload className="mb-3 h-8 w-8 text-blue-600" />
              <p className="text-sm font-semibold">Drag & drop photos or videos here</p>
              <p className="mt-1 text-xs text-slate-500">Originals preserved privately • Web previews + 480px thumbnails auto-generated</p>
              <div className="mt-4 flex flex-wrap justify-center gap-3">
                <label className="cursor-pointer rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-blue-600">
                  Select Files
                  <input
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={(e) => e.target.files && setFiles((p) => [...p, ...Array.from(e.target.files!)])}
                  />
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900">
                  <FolderUp className="h-3.5 w-3.5" /> Select Folder
                  <input
                    type="file"
                    webkitdirectory=""
                    multiple
                    className="hidden"
                    onChange={(e) => e.target.files && setFiles((p) => [...p, ...Array.from(e.target.files!)])}
                  />
                </label>
              </div>
            </div>

            {files.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">{files.length} file(s) queued</span>
                  <button onClick={() => setFiles([])} className="text-red-600 hover:underline">Clear Queue</button>
                </div>
                {uploading && (
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} />
                  </div>
                )}
                <button
                  onClick={handleUpload}
                  disabled={uploading}
                  className="w-full rounded-xl bg-blue-600 py-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {uploading ? "Uploading & Processing..." : `Start Upload (${files.length} files)`}
                </button>
              </div>
            )}

            {error && <div className="rounded-xl bg-red-50 p-3 text-xs text-red-700">{error}</div>}
          </div>

          {/* Cloud Storage Import Integrations */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Cloud className="h-4 w-4 text-blue-600" /> Cloud Folder Import
            </h2>
            <p className="text-xs text-slate-500">
              Connect external cloud drives when OAuth credentials are configured in <code>.env.local</code>.
            </p>
            {cloudMsg && <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">{cloudMsg}</div>}
            <div className="space-y-2.5 pt-1">
              {cloudProviders.map((cp) => (
                <div key={cp.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3 dark:border-zinc-800">
                  <div>
                    <p className="text-xs font-bold">{cp.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {cp.configured ? "Configured" : `Requires ${cp.requiredEnvVars.join(", ")}`}
                    </p>
                  </div>
                  <button
                    onClick={() => triggerCloudImport(cp.id)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-zinc-700"
                  >
                    Connect
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Upload Results */}
        {results.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="mb-3 text-base font-bold">Upload Results ({results.length})</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {results.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-zinc-800">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {r.thumbnailUrl && <img src={r.thumbnailUrl} alt={r.filename} className="h-10 w-10 rounded-lg object-cover" />}
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{r.filename}</p>
                      <p className="text-[11px] text-slate-500">
                        {r.duplicate ? "Duplicate skipped" : `${r.kind} • AI indexing queued`}
                      </p>
                    </div>
                  </div>
                  {!r.duplicate && r.kind === "photo" && (
                    <button onClick={() => retryAi(r.id)} title="Retry AI indexing" className="p-1.5 text-slate-500 hover:text-blue-600">
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
