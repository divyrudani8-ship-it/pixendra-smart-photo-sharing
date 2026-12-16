"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";

export default function AdminSubscriptionsPage() {
  const [plans, setPlans] = useState<Array<{
    id: string;
    slug: string;
    name: string;
    price_monthly_cents: number;
    storage_limit_bytes: number;
    monthly_upload_limit: number;
    subscriber_count: number;
    is_active: boolean;
  }>>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [priceInr, setPriceInr] = useState("999");
  const [storageGb, setStorageGb] = useState("50");
  const [uploadLimit, setUploadLimit] = useState("10000");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/plans");
    if (res.ok) {
      const d = await res.json();
      setPlans(d.plans || []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const createPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug,
        name,
        priceMonthlyCents: Math.round(Number(priceInr) * 100),
        priceYearlyCents: Math.round(Number(priceInr) * 1000),
        storageLimitGb: Number(storageGb),
        monthlyUploadLimit: Number(uploadLimit),
        maxEvents: 50,
      }),
    });
    if (res.ok) {
      setName("");
      setSlug("");
      await load();
    }
  };

  const toggleActive = async (planId: string, current: boolean) => {
    await fetch("/api/admin/plans", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planId, isActive: !current }),
    });
    await load();
  };

  return (
    <AppShell
      mode="admin"
      title="Subscription Plans Management"
      subtitle="Create and configure free and premium plans, storage quotas, and upload limits."
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form onSubmit={createPlan} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="flex items-center gap-2 text-base font-bold"><Plus className="h-4 w-4 text-blue-600" /> Create Plan</h2>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Plan Name" className="w-full rounded-xl border px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
          <input required value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="Slug (e.g. studio-elite)" className="w-full rounded-xl border px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
          <div className="grid grid-cols-3 gap-2">
            <input type="number" value={priceInr} onChange={(e) => setPriceInr(e.target.value)} placeholder="₹/mo" className="rounded-xl border px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800" />
            <input type="number" value={storageGb} onChange={(e) => setStorageGb(e.target.value)} placeholder="GB" className="rounded-xl border px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800" />
            <input type="number" value={uploadLimit} onChange={(e) => setUploadLimit(e.target.value)} placeholder="Uploads" className="rounded-xl border px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800" />
          </div>
          <button type="submit" className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white dark:bg-blue-600">
            Create Subscription Plan
          </button>
        </form>

        <div className="space-y-3 lg:col-span-2">
          {plans.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <h3 className="text-base font-bold">{p.name} ({p.slug})</h3>
                <p className="text-xs text-slate-500">
                  ₹{(p.price_monthly_cents / 100).toFixed(0)}/mo • {(p.storage_limit_bytes / (1024 * 1024 * 1024)).toFixed(0)} GB • {p.monthly_upload_limit} uploads/mo • {p.subscriber_count} active
                </p>
              </div>
              <button
                onClick={() => toggleActive(p.id, p.is_active)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                  p.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                }`}
              >
                {p.is_active ? "Active" : "Disabled"}
              </button>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
