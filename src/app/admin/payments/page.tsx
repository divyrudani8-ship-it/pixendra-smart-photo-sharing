"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<Array<{
    id: string;
    buyer_email: string | null;
    buyer_name: string | null;
    order_type: string;
    amount_cents: number;
    currency: string;
    status: string;
    verified: boolean;
    invoice_number: string | null;
    created_at: string;
  }>>([]);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/payments");
    if (res.ok) {
      const d = await res.json();
      setPayments(d.payments || []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRefund = async (paymentId: string) => {
    await fetch("/api/admin/payments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentId, action: "refund" }),
    });
    await load();
  };

  return (
    <AppShell
      mode="admin"
      title="Payments, Transactions & Invoices"
      subtitle="Monitor Razorpay verified transactions, issue refunds, and audit platform revenue."
    >
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-100 text-slate-500 dark:border-zinc-800">
              <th className="p-3.5">Invoice / Buyer</th>
              <th className="p-3.5">Type</th>
              <th className="p-3.5">Amount</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="p-3.5">
                  <p className="font-bold">{p.invoice_number || p.id.slice(0, 8)}</p>
                  <p className="text-slate-500">{p.buyer_name} ({p.buyer_email})</p>
                </td>
                <td className="p-3.5 capitalize">{p.order_type.replace("_", " ")}</td>
                <td className="p-3.5 font-semibold">₹{(p.amount_cents / 100).toFixed(2)}</td>
                <td className="p-3.5">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold capitalize dark:bg-zinc-800">
                    {p.status} {p.verified ? "✓" : ""}
                  </span>
                </td>
                <td className="p-3.5">
                  {p.status === "captured" && (
                    <button
                      onClick={() => handleRefund(p.id)}
                      className="rounded-lg border border-red-200 px-2.5 py-1 font-semibold text-red-600"
                    >
                      Mark Refunded
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {payments.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-slate-500">No transactions recorded yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
