"use client";

import React, { useEffect, useState } from "react";
import { Bell, Save } from "lucide-react";
import { AppShell } from "@/components/AppShell";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<Array<{ key: string; value: Record<string, unknown> }>>([]);
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/platform")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.settings && setSettings(d.settings));
  }, []);

  const saveSetting = async (key: string, jsonText: string) => {
    try {
      const parsed = JSON.parse(jsonText);
      const res = await fetch("/api/admin/platform", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settingKey: key, settingValue: parsed }),
      });
      if (res.ok) setMsg(`Updated setting "${key}".`);
    } catch {
      setMsg("Invalid JSON format.");
    }
  };

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/platform", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ broadcastTitle, broadcastMessage }),
    });
    if (res.ok) {
      setBroadcastTitle("");
      setBroadcastMessage("");
      setMsg("Broadcast notification sent to all active users!");
    }
  };

  return (
    <AppShell
      mode="admin"
      title="Platform System Configuration"
      subtitle="Configure AI matching thresholds, storage policies, and broadcast platform announcements."
    >
      <div className="space-y-6">
        {msg && <div className="rounded-xl bg-blue-50 p-3 text-xs font-medium text-blue-800">{msg}</div>}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-bold">System Configuration</h2>
            {settings.map((s) => (
              <SettingEditor key={s.key} settingKey={s.key} initialValue={s.value} onSave={saveSetting} />
            ))}
          </div>

          <form onSubmit={sendBroadcast} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Bell className="h-4 w-4 text-blue-600" /> Broadcast Platform Notification
            </h2>
            <input
              required
              value={broadcastTitle}
              onChange={(e) => setBroadcastTitle(e.target.value)}
              placeholder="Announcement Title"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
            <textarea
              required
              rows={3}
              value={broadcastMessage}
              onChange={(e) => setBroadcastMessage(e.target.value)}
              placeholder="Message to all active users..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
            <button type="submit" className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white dark:bg-blue-600">
              Send Broadcast
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}

function SettingEditor({
  settingKey,
  initialValue,
  onSave,
}: {
  settingKey: string;
  initialValue: Record<string, unknown>;
  onSave: (key: string, jsonText: string) => void;
}) {
  const [text, setText] = useState(JSON.stringify(initialValue, null, 2));
  return (
    <div className="space-y-2 rounded-xl border border-slate-100 p-3 dark:border-zinc-800">
      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{settingKey}</p>
      <textarea
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-800"
      />
      <button
        onClick={() => onSave(settingKey, text)}
        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-blue-600"
      >
        <Save className="h-3 w-3" /> Save {settingKey}
      </button>
    </div>
  );
}
