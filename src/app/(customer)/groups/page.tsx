"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, QrCode, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";

interface GroupItem {
  id: string;
  name: string;
  description: string | null;
  group_type: string;
  invite_code: string;
  member_count?: number;
  photo_count?: number;
}

export default function CustomerGroupsPage() {
  const [myGroups, setMyGroups] = useState<GroupItem[]>([]);
  const [publicGroups, setPublicGroups] = useState<GroupItem[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [groupType, setGroupType] = useState<"personal" | "public" | "private">("private");
  const [closeFriendsOnly, setCloseFriendsOnly] = useState(false);
  const [anonymousViewing, setAnonymousViewing] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadGroups = useCallback(async () => {
    const res = await fetch("/api/groups");
    if (res.ok) {
      const data = await res.json();
      setMyGroups(data.myGroups || []);
      setPublicGroups(data.publicGroups || []);
    }
  }, []);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const res = await fetch("/api/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description, groupType, closeFriendsOnly, anonymousViewing }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(data.error || "Failed to create group");
      return;
    }
    setName("");
    setDescription("");
    setStatusMsg(`Group "${data.group.name}" created! Invite code: ${data.group.invite_code}`);
    await loadGroups();
  };

  const handleJoinByCode = async (codeToJoin: string) => {
    setStatusMsg(null);
    const res = await fetch("/api/groups/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: codeToJoin }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(data.error || "Unable to join group");
      return;
    }
    setInviteCode("");
    setStatusMsg(
      data.status === "pending_approval"
        ? `Access request sent for "${data.groupName}".`
        : `Joined "${data.groupName}"!`
    );
    await loadGroups();
  };

  return (
    <AppShell
      mode="customer"
      title="Photo Groups & Circles"
      subtitle="Create personal, public, or private groups, manage access levels, and share via QR codes."
    >
      <div className="space-y-8">
        {statusMsg && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200">
            {statusMsg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Create Group */}
          <form onSubmit={handleCreate} className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Plus className="h-4 w-4 text-blue-600" /> Create a Group
            </h2>
            <div className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Group Name (e.g. Goa Reunion 2026)"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Description (optional)"
                rows={2}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
              <div className="grid grid-cols-3 gap-2">
                {(["personal", "private", "public"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setGroupType(t)}
                    className={`rounded-xl py-2 text-xs font-semibold capitalize ${
                      groupType === t
                        ? "bg-slate-900 text-white dark:bg-blue-600"
                        : "border border-slate-200 dark:border-zinc-700"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-4 pt-1 text-xs">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={closeFriendsOnly} onChange={(e) => setCloseFriendsOnly(e.target.checked)} />
                  Close Friends Mode
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={anonymousViewing} onChange={(e) => setAnonymousViewing(e.target.checked)} />
                  Allow Anonymous Viewing
                </label>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
              >
                Create Group & Generate QR
              </button>
            </div>
          </form>

          {/* Join via Invite Code / QR */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <QrCode className="h-4 w-4 text-emerald-600" /> Join via Invite Link or Code
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Paste a group invite code or QR token shared by an organizer or friend.
            </p>
            <div className="mt-4 flex gap-2">
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="Enter invite code..."
                className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
              <button
                onClick={() => handleJoinByCode(inviteCode)}
                className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Join Group
              </button>
            </div>

            {publicGroups.length > 0 && (
              <div className="mt-6">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Discover Public Groups
                </h3>
                <div className="space-y-2">
                  {publicGroups.map((pg) => (
                    <div key={pg.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3 dark:border-zinc-800">
                      <div>
                        <p className="text-sm font-semibold">{pg.name}</p>
                        <p className="text-xs text-slate-500">{pg.member_count || 0} members</p>
                      </div>
                      <button
                        onClick={() => handleJoinByCode(pg.invite_code)}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-blue-600"
                      >
                        Join
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* My Groups List */}
        <div>
          <h2 className="mb-3 text-lg font-bold">My Groups ({myGroups.length})</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {myGroups.map((g) => (
              <Link
                key={g.id}
                href={`/groups/${g.id}`}
                className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold capitalize dark:bg-zinc-800">
                    {g.group_type}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-slate-500">
                    <Users className="h-3.5 w-3.5" /> {g.member_count || 1}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-bold">{g.name}</h3>
                {g.description && <p className="mt-1 line-clamp-2 text-xs text-slate-500">{g.description}</p>}
                <p className="mt-3 text-xs font-semibold text-blue-600">{g.photo_count || 0} photos • Open Circle →</p>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
