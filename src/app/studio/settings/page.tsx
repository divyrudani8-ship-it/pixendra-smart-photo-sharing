"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Sparkles, UserPlus } from "lucide-react";
import { AppShell } from "@/components/AppShell";

export default function StudioSettingsPage() {
  const [members, setMembers] = useState<Array<{ id: string; email: string; full_name: string | null; role: string; status: string }>>([]);
  const [plans, setPlans] = useState<Array<{ id: string; name: string; description: string; price_monthly_cents: number; storage_limit_bytes: number }>>([]);
  const [currentSub, setCurrentSub] = useState<{ plan_name: string; status: string } | null>(null);

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"manager" | "editor" | "uploader" | "viewer">("editor");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [teamRes, subRes] = await Promise.all([fetch("/api/photographer/team"), fetch("/api/subscriptions")]);
    if (teamRes.ok) {
      const td = await teamRes.json();
      setMembers(td.members || []);
    }
    if (subRes.ok) {
      const sd = await subRes.json();
      setPlans(sd.plans || []);
      setCurrentSub(sd.currentSubscription || null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const addTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/photographer/team", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, fullName, password, role }),
    });
    if (res.ok) {
      setEmail("");
      setFullName("");
      setPassword("");
      setMsg("Team member added with role permissions!");
      await load();
    }
  };

  const handlePlanSelect = async (planId: string, priceCents: number) => {
    setMsg(null);
    if (priceCents === 0) {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId }),
      });
      if (res.ok) {
        setMsg("Switched to free plan.");
        await load();
      }
      return;
    }

    const res = await fetch("/api/payments/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderType: "subscription", targetId: planId, billingCycle: "monthly" }),
    });
    const d = await res.json();
    setMsg(
      d.razorpay?.configured
        ? `Razorpay Order ${d.razorpay.razorpayOrderId} initialized.`
        : `Order ${d.orderId} created. ${d.razorpay?.message}`
    );
  };

  return (
    <AppShell
      mode="photographer"
      title="Team & Subscription Settings"
      subtitle="Invite multi-login team members with role permissions and manage your storage subscription."
    >
      <div className="space-y-8">
        {msg && <div className="rounded-xl bg-blue-50 p-3 text-xs font-medium text-blue-800">{msg}</div>}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <form onSubmit={addTeamMember} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <UserPlus className="h-4 w-4 text-blue-600" /> Add Studio Team Account
            </h2>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Staff Full Name"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Staff Email"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Temp Password"
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as typeof role)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
              >
                <option value="manager">Manager (Full)</option>
                <option value="editor">Editor</option>
                <option value="uploader">Uploader Only</option>
                <option value="viewer">Analytics Viewer</option>
              </select>
            </div>
            <button type="submit" className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white dark:bg-blue-600">
              Create Team Login
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="mb-3 text-base font-bold">Team Members ({members.length})</h2>
            <div className="space-y-2.5">
              {members.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-zinc-800">
                  <div>
                    <p className="font-semibold">{m.full_name || m.email}</p>
                    <p className="text-slate-500">{m.email}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold uppercase dark:bg-zinc-800">
                    {m.role}
                  </span>
                </div>
              ))}
              {members.length === 0 && <p className="text-xs text-slate-500">No additional team logins added yet.</p>}
            </div>
          </div>
        </div>

        {/* Subscription Plans */}
        <div>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <Sparkles className="h-4 w-4 text-blue-600" /> Subscription Plans{" "}
            {currentSub && <span className="text-xs font-normal text-emerald-600">(Active: {currentSub.plan_name})</span>}
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {plans.map((p) => (
              <div key={p.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
                <div>
                  <h3 className="text-base font-bold">{p.name}</h3>
                  <p className="mt-1 text-2xl font-extrabold">
                    ₹{(p.price_monthly_cents / 100).toFixed(0)}
                    <span className="text-xs font-normal text-slate-500">/mo</span>
                  </p>
                  <p className="mt-2 text-xs text-slate-500">{p.description}</p>
                </div>
                <button
                  onClick={() => handlePlanSelect(p.id, p.price_monthly_cents)}
                  className="mt-5 w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
                >
                  {p.price_monthly_cents === 0 ? "Switch to Free" : "Upgrade via Razorpay"}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
