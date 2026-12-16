"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, Trash2, UserPlus } from "lucide-react";
import { AppShell } from "@/components/AppShell";

interface AdminUser {
  id: string;
  email: string | null;
  phone: string | null;
  full_name: string | null;
  role: "customer" | "photographer" | "admin";
  status: "active" | "suspended" | "deleted";
  biometric_consent: boolean;
  created_at: string;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [q, setQ] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "photographer" | "customer">("admin");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (query = "") => {
    const res = await fetch(`/api/admin/users?q=${encodeURIComponent(query)}`);
    if (res.ok) {
      const d = await res.json();
      setUsers(d.users || []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const createAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName, email, password, role }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Failed to create account");
      return;
    }
    setFullName("");
    setEmail("");
    setPassword("");
    setMsg(`Created ${d.role} account for ${d.email}`);
    await load(q);
  };

  const updateUser = async (userId: string, patch: { role?: string; status?: string }) => {
    await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, ...patch }),
    });
    await load(q);
  };

  const deleteUser = async (userId: string) => {
    if (!confirm("Permanently delete this user and all associated data?")) return;
    await fetch(`/api/admin/users?userId=${userId}`, { method: "DELETE" });
    await load(q);
  };

  return (
    <AppShell
      mode="admin"
      title="User & Admin Access Management"
      subtitle="Create new Super Admin or studio accounts, search users, manage role permissions, and suspend/activate accounts."
    >
      <div className="space-y-6">
        {/* Create New Super Admin / User Account */}
        <form
          onSubmit={createAccount}
          className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
            <UserPlus className="h-4 w-4 text-blue-600" /> Create New Super Admin or User Account
          </h2>
          {msg && <div className="mb-3 rounded-xl bg-emerald-50 p-2.5 text-xs font-medium text-emerald-700">{msg}</div>}
          {err && <div className="mb-3 rounded-xl bg-red-50 p-2.5 text-xs font-medium text-red-700">{err}</div>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
            />
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 8 chars)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as typeof role)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
            >
              <option value="admin">Super Admin</option>
              <option value="photographer">Photographer</option>
              <option value="customer">Customer</option>
            </select>
            <button
              type="submit"
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
            >
              Create Access
            </button>
          </div>
        </form>

        <div className="flex gap-2">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by email or name..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm dark:border-zinc-800 dark:bg-zinc-900"
            />
          </div>
          <button
            onClick={() => load(q)}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-blue-600"
          >
            Search
          </button>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500 dark:border-zinc-800">
                <th className="p-3.5">User</th>
                <th className="p-3.5">Role</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Biometric Consent</th>
                <th className="p-3.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-3.5">
                    <p className="font-bold">{u.full_name || "Unnamed"}</p>
                    <p className="text-slate-500">{u.email || u.phone}</p>
                  </td>
                  <td className="p-3.5">
                    <select
                      value={u.role}
                      onChange={(e) => updateUser(u.id, { role: e.target.value })}
                      className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
                    >
                      <option value="customer">customer</option>
                      <option value="photographer">photographer</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                        u.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                      }`}
                    >
                      {u.status}
                    </span>
                  </td>
                  <td className="p-3.5">{u.biometric_consent ? "Granted" : "No"}</td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => updateUser(u.id, { status: u.status === "active" ? "suspended" : "active" })}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold hover:bg-slate-50 dark:border-zinc-700"
                      >
                        {u.status === "active" ? "Suspend" : "Activate"}
                      </button>
                      <button
                        onClick={() => deleteUser(u.id)}
                        className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                        title="Delete user"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
