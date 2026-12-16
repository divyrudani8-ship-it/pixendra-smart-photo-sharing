"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";

export default function AdminReportsPage() {
  const [reportedMatches, setReportedMatches] = useState<Array<{
    id: string;
    original_filename: string;
    reporter_email: string;
    event_title: string | null;
    report_reason: string | null;
    similarity_score: number;
  }>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{ id: string; action: string; resource_type: string; actor_email: string | null; created_at: string }>>([]);

  const load = useCallback(async () => {
    const [evRes, platRes] = await Promise.all([fetch("/api/admin/events"), fetch("/api/admin/platform")]);
    if (evRes.ok) {
      const ed = await evRes.json();
      setReportedMatches(ed.reportedMatches || []);
    }
    if (platRes.ok) {
      const pd = await platRes.json();
      setAuditLogs(pd.auditLogs || []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dismissMatch = async (dismissMatchId: string) => {
    await fetch("/api/admin/events", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dismissMatchId }),
    });
    await load();
  };

  return (
    <AppShell
      mode="admin"
      title="Reported Content & Audit Logs"
      subtitle="Handle incorrect AI match reports and review platform-wide security logs."
    >
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-4 text-base font-bold">Incorrect AI Match Reports ({reportedMatches.length})</h2>
          <div className="space-y-2.5">
            {reportedMatches.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-xs dark:border-zinc-800">
                <div>
                  <p className="font-bold">{m.original_filename} ({Math.round(m.similarity_score * 100)}%)</p>
                  <p className="text-slate-500">Reported by {m.reporter_email} • Reason: {m.report_reason}</p>
                </div>
                <button
                  onClick={() => dismissMatch(m.id)}
                  className="rounded-xl bg-slate-900 px-3 py-1.5 font-semibold text-white dark:bg-blue-600"
                >
                  Dismiss Match
                </button>
              </div>
            ))}
            {reportedMatches.length === 0 && <p className="text-xs text-slate-500">No pending match reports.</p>}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-4 text-base font-bold">Security Audit Logs</h2>
          <div className="space-y-2">
            {auditLogs.map((l) => (
              <div key={l.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2 text-xs dark:bg-zinc-800/60">
                <span><strong>{l.action}</strong> ({l.resource_type}) — {l.actor_email || "system"}</span>
                <span className="text-slate-400">{new Date(l.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
