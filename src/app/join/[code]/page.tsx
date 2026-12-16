"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Users, CheckCircle2, Clock } from "lucide-react";

export default function JoinGroupPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const [status, setStatus] = useState<"loading" | "joined" | "pending" | "auth_needed" | "error">("loading");
  const [message, setMessage] = useState("");
  const [groupId, setGroupId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/groups/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: params.code }),
    })
      .then(async (res) => {
        if (res.status === 401) {
          setStatus("auth_needed");
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          setStatus("error");
          setMessage(data.error || "Invalid invitation code");
          return;
        }
        setGroupId(data.groupId);
        if (data.status === "pending_approval") {
          setStatus("pending");
          setMessage(`Access request submitted for "${data.groupName}".`);
        } else {
          setStatus("joined");
          setMessage(`Welcome to "${data.groupName}"!`);
        }
      })
      .catch(() => {
        setStatus("error");
        setMessage("Unable to process invitation");
      });
  }, [params.code]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-zinc-950">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950">
          {status === "joined" ? (
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
          ) : status === "pending" ? (
            <Clock className="h-6 w-6 text-amber-500" />
          ) : (
            <Users className="h-6 w-6" />
          )}
        </div>
        <h1 className="text-xl font-bold">Group Invitation</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-zinc-400">
          {status === "loading" && "Joining group..."}
          {status === "auth_needed" && "Please sign in or register to accept this group invitation."}
          {(status === "joined" || status === "pending" || status === "error") && message}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          {status === "auth_needed" && (
            <Link href="/login" className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white dark:bg-blue-600">
              Sign In to Join
            </Link>
          )}
          {status === "joined" && groupId && (
            <button
              onClick={() => router.push(`/groups/${groupId}`)}
              className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white dark:bg-blue-600"
            >
              Open Group Gallery
            </button>
          )}
          <Link href="/groups" className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold dark:border-zinc-700">
            My Groups
          </Link>
        </div>
      </div>
    </div>
  );
}
