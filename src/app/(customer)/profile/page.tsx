"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Save, Trash2, User } from "lucide-react";
import { AppShell } from "@/components/AppShell";

export default function ProfilePage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [city, setCity] = useState("");
  const [bio, setBio] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [biometricConsent, setBiometricConsent] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [orders, setOrders] = useState<Array<{ id: string; order_type: string; total_cents: number; status: string; invoice_number: string | null; created_at: string }>>([]);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) {
          setFullName(d.user.full_name || "");
          setCity(d.user.city || "");
          setBio(d.user.bio || "");
          setEmail(d.user.email || "");
          setPhone(d.user.phone || "");
          setBiometricConsent(Boolean(d.user.biometric_consent));
          setAvatarUrl(d.user.avatarUrl || null);
        }
      });

    fetch("/api/payments/history")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.orders && setOrders(d.orders));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName, city, bio, biometricConsent }),
    });
    if (res.ok) setMessage("Profile & account settings saved.");
  };

  const handleAvatarChange = async (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = String(reader.result);
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatarBase64: base64 }),
      });
      if (res.ok) {
        setAvatarUrl(base64);
        setMessage("Profile photo updated.");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteAccount = async () => {
    if (!confirm("Permanently delete your account and all biometric face data? This cannot be undone.")) return;
    const res = await fetch("/api/auth/me", { method: "DELETE" });
    if (res.ok) router.push("/login");
  };

  return (
    <AppShell
      mode="customer"
      title="Profile & Settings"
      subtitle="Manage your personal identity, biometric privacy consent, and order history."
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-2">
          {message && <div className="rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-700">{message}</div>}

          <div className="flex items-center gap-4">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Avatar" className="h-16 w-16 rounded-2xl object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 dark:bg-zinc-800">
                <User className="h-7 w-7 text-slate-400" />
              </div>
            )}
            <label className="cursor-pointer rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-zinc-700">
              Upload Profile Photo
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleAvatarChange(e.target.files?.[0] || null)} />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Full Name</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">City</label>
              <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Email</label>
              <input value={email} disabled className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-500 dark:border-zinc-700 dark:bg-zinc-800/50" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Phone</label>
              <input value={phone} disabled className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-500 dark:border-zinc-700 dark:bg-zinc-800/50" />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Bio</label>
            <textarea rows={2} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
          </div>

          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={biometricConsent} onChange={(e) => setBiometricConsent(e.target.checked)} />
            Enable AI Facial Recognition matching across invited events
          </label>

          <div className="flex items-center justify-between pt-2">
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white dark:bg-blue-600">
              <Save className="h-4 w-4" /> Save Changes
            </button>
            <button type="button" onClick={handleDeleteAccount} className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-4 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50">
              <Trash2 className="h-4 w-4" /> Delete Account & Face Data
            </button>
          </div>
        </form>

        {/* Order History */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-4 text-base font-bold">Order & Payment History</h2>
          <div className="space-y-3">
            {orders.map((o) => (
              <div key={o.id} className="rounded-xl border border-slate-100 p-3 text-xs dark:border-zinc-800">
                <div className="flex justify-between font-semibold">
                  <span className="capitalize">{o.order_type.replace("_", " ")}</span>
                  <span>₹{(o.total_cents / 100).toFixed(2)}</span>
                </div>
                <p className="mt-1 text-slate-500">Status: {o.status} {o.invoice_number ? `• ${o.invoice_number}` : ""}</p>
              </div>
            ))}
            {orders.length === 0 && <p className="text-xs text-slate-500">No purchases yet.</p>}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
