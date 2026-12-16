"use client";

import React, { useEffect, useState } from "react";
import { Download, UserCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";

export default function StudioClientsPage() {
  const [selections, setSelections] = useState<Array<{
    id: string;
    event_title: string;
    client_name: string | null;
    client_email: string | null;
    original_filename: string;
    thumbnailUrl: string;
    selection_status: string;
    created_at: string;
  }>>([]);
  const [invitations, setInvitations] = useState<Array<{
    id: string;
    invitee_email: string | null;
    invitee_phone: string | null;
    event_title: string | null;
    access_level: string;
    status: string;
  }>>([]);

  useEffect(() => {
    fetch("/api/photographer/clients")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setSelections(d.selections || []);
          setInvitations(d.invitations || []);
        }
      });
  }, []);

  return (
    <AppShell
      mode="photographer"
      title="Client Proofing & Invitations"
      subtitle="Review client photo selections, manage client gallery access, and export selected filenames."
      actions={
        <a
          href="/api/photographer/clients?format=txt"
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-blue-600"
        >
          <Download className="h-4 w-4" /> Export Selected Filenames (.txt)
        </a>
      }
    >
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold">
            <UserCheck className="h-4 w-4 text-blue-600" /> Client Photo Selections ({selections.length})
          </h2>
          {selections.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {selections.map((s) => (
                <div key={s.id} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3 dark:border-zinc-800">
                  <img src={s.thumbnailUrl} alt={s.original_filename} className="h-14 w-14 rounded-lg object-cover" />
                  <div className="min-w-0 text-xs">
                    <p className="truncate font-bold">{s.original_filename}</p>
                    <p className="truncate text-slate-500">{s.event_title}</p>
                    <p className="text-blue-600">{s.client_name || s.client_email}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">No client selections yet. Guests/clients can click &quot;Select&quot; on any photo in an event gallery.</p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-4 text-base font-bold">Sent Client & Guest Invitations ({invitations.length})</h2>
          <div className="space-y-2">
            {invitations.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-2.5 text-xs dark:border-zinc-800">
                <div>
                  <span className="font-semibold">{inv.invitee_email || inv.invitee_phone}</span>
                  <span className="ml-2 text-slate-500">• {inv.event_title || "Event"}</span>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold capitalize dark:bg-zinc-800">
                  {inv.access_level} ({inv.status})
                </span>
              </div>
            ))}
            {invitations.length === 0 && <p className="text-xs text-slate-500">No invitations sent yet.</p>}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
