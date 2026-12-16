"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Ban, Check, EyeOff, Shield, Star, Upload, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PhotoGalleryGrid, type GalleryPhotoItem } from "@/components/PhotoGalleryGrid";

export default function GroupDetailPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<{
    group: {
      id: string;
      name: string;
      description: string | null;
      group_type: string;
      invite_code: string;
      close_friends_only: boolean;
      anonymous_viewing: boolean;
      require_approval: boolean;
    };
    membership: { role: string } | null;
    members: Array<{
      user_id: string;
      full_name: string | null;
      email: string | null;
      role: string;
      access_level: "full" | "partial";
      is_close_friend: boolean;
      is_blocked: boolean;
    }>;
    accessRequests: Array<{ id: string; full_name: string | null; email: string | null; message: string | null }>;
    photos: GalleryPhotoItem[];
    joinUrl: string;
    qrDataUrl: string;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadGroup = useCallback(async () => {
    const res = await fetch(`/api/groups/${params.id}`);
    if (res.ok) {
      setData(await res.json());
    }
  }, [params.id]);

  useEffect(() => {
    void loadGroup();
  }, [loadGroup]);

  const handleUploadToGroup = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("groupId", params.id);
      Array.from(files).forEach((f) => form.append("files", f));
      await fetch("/api/photos/upload", { method: "POST", body: form });
      await loadGroup();
    } finally {
      setUploading(false);
    }
  };

  const manageMember = async (payload: Record<string, unknown>) => {
    await fetch(`/api/groups/${params.id}/members`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    await loadGroup();
  };

  const updatePrivacy = async (patch: Record<string, unknown>) => {
    await fetch(`/api/groups/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    await loadGroup();
  };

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

  if (!data) {
    return (
      <AppShell mode="customer" title="Group Gallery">
        <p className="text-sm text-slate-500">Loading group...</p>
      </AppShell>
    );
  }

  const isOwner = data.membership?.role === "owner";

  return (
    <AppShell
      mode="customer"
      title={data.group.name}
      subtitle={data.group.description || `${data.group.group_type} group • Invite code: ${data.group.invite_code}`}
      actions={
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600">
          <Upload className="h-4 w-4" />
          {uploading ? "Uploading..." : "Upload Photos"}
          <input type="file" multiple accept="image/*" className="hidden" onChange={(e) => handleUploadToGroup(e.target.files)} />
        </label>
      }
    >
      <div className="space-y-8">
        {/* Invite QR + Privacy Controls */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <img src={data.qrDataUrl} alt="Group QR" className="h-24 w-24 rounded-xl border p-1" />
            <div className="min-w-0">
              <p className="text-xs font-bold">Invite via Link or QR</p>
              <p className="mt-1 truncate text-xs text-slate-500">{data.joinUrl}</p>
              <button
                onClick={async () => {
                  await navigator.clipboard.writeText(data.joinUrl);
                  setCopiedLink(true);
                  setTimeout(() => setCopiedLink(false), 2000);
                }}
                className="mt-2 rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold hover:bg-slate-200 dark:bg-zinc-800"
              >
                {copiedLink ? "Link Copied ✓" : "Copy Invite Link"}
              </button>
            </div>
          </div>

          {isOwner && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-2">
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <Shield className="h-4 w-4 text-blue-600" /> Group Privacy Settings
              </h3>
              <div className="mt-3 flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={data.group.close_friends_only}
                    onChange={(e) => updatePrivacy({ closeFriendsOnly: e.target.checked })}
                  />
                  Close Friends Only
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={data.group.anonymous_viewing}
                    onChange={(e) => updatePrivacy({ anonymousViewing: e.target.checked })}
                  />
                  <EyeOff className="h-3.5 w-3.5" /> Anonymous Viewing
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={data.group.require_approval}
                    onChange={(e) => updatePrivacy({ requireApproval: e.target.checked })}
                  />
                  Require Approval to Join
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Access Requests */}
        {isOwner && data.accessRequests.length > 0 && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 dark:border-amber-900/50 dark:bg-amber-950/20">
            <h3 className="text-sm font-bold">Pending Access Requests ({data.accessRequests.length})</h3>
            <div className="mt-3 space-y-2">
              {data.accessRequests.map((req) => (
                <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3 dark:bg-zinc-900">
                  <div>
                    <p className="text-sm font-semibold">{req.full_name || req.email}</p>
                    <p className="text-xs text-slate-500">{req.message}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => manageMember({ action: "approve_request", requestId: req.id, accessLevel: "full" })}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Check className="h-3.5 w-3.5" /> Full Access
                    </button>
                    <button
                      onClick={() => manageMember({ action: "approve_request", requestId: req.id, accessLevel: "partial" })}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Partial Access
                    </button>
                    <button
                      onClick={() => manageMember({ action: "reject_request", requestId: req.id })}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <X className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Group Photos */}
        <PhotoGalleryGrid photos={data.photos} onToggleFavorite={toggleFavorite} />

        {/* Members Management */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h3 className="mb-4 text-base font-bold">Group Members ({data.members.length})</h3>
          <div className="divide-y divide-slate-100 dark:divide-zinc-800">
            {data.members.map((m) => (
              <div key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold">
                    {m.full_name || m.email}{" "}
                    <span className="ml-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] uppercase dark:bg-zinc-800">
                      {m.role}
                    </span>
                    {m.is_blocked && (
                      <span className="ml-1 rounded-md bg-red-100 px-2 py-0.5 text-[10px] text-red-700">Blocked</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500">Access: {m.access_level} • {m.is_close_friend ? "Close Friend" : "Standard"}</p>
                </div>

                {isOwner && m.role !== "owner" && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() =>
                        manageMember({
                          action: "update_member",
                          memberUserId: m.user_id,
                          accessLevel: m.access_level === "full" ? "partial" : "full",
                        })
                      }
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium dark:border-zinc-700"
                    >
                      Switch to {m.access_level === "full" ? "Partial" : "Full"}
                    </button>
                    <button
                      onClick={() =>
                        manageMember({
                          action: "update_member",
                          memberUserId: m.user_id,
                          isCloseFriend: !m.is_close_friend,
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                        m.is_close_friend ? "bg-amber-100 text-amber-800" : "border border-slate-200 dark:border-zinc-700"
                      }`}
                    >
                      <Star className="h-3 w-3" /> Close Friend
                    </button>
                    <button
                      onClick={() =>
                        manageMember({
                          action: "update_member",
                          memberUserId: m.user_id,
                          isBlocked: !m.is_blocked,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600"
                    >
                      <Ban className="h-3 w-3" /> {m.is_blocked ? "Unblock" : "Block"}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
