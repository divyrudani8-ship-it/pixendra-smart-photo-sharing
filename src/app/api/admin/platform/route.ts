import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, writeAuditLog } from "@/lib/db";
import { checkAiHealth } from "@/lib/ai/client";
import { getStorageProvider } from "@/lib/storage";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const [aiHealth, jobs, settings, auditLogs, storageBreakdown] = await Promise.all([
    checkAiHealth(),
    dbQuery(
      `SELECT id, job_type, status, attempts, last_error, created_at, updated_at
       FROM public.background_jobs
       ORDER BY created_at DESC
       LIMIT 40`,
      [],
      { role: "service_role" }
    ),
    dbQuery(`SELECT key, value, updated_at FROM public.platform_settings ORDER BY key ASC`, [], {
      role: "service_role",
    }),
    dbQuery(
      `SELECT al.*, u.email AS actor_email
       FROM public.audit_logs al
       LEFT JOIN public.users u ON u.id = al.actor_user_id
       ORDER BY al.created_at DESC
       LIMIT 50`,
      [],
      { role: "service_role" }
    ),
    dbQuery(
      `SELECT p.id, bp.studio_name, p.storage_used_bytes::text, p.storage_limit_bytes::text
       FROM public.photographers p
       LEFT JOIN public.business_profiles bp ON bp.photographer_id = p.id
       ORDER BY p.storage_used_bytes DESC
       LIMIT 25`,
      [],
      { role: "service_role" }
    ),
  ]);

  return NextResponse.json({
    storageProvider: getStorageProvider(),
    aiHealth,
    jobs: jobs.rows,
    settings: settings.rows,
    auditLogs: auditLogs.rows,
    storageBreakdown: storageBreakdown.rows.map((r) => ({
      ...r,
      storage_used_bytes: Number(r.storage_used_bytes),
      storage_limit_bytes: Number(r.storage_limit_bytes),
    })),
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const body = (await req.json()) as {
    settingKey?: string;
    settingValue?: Record<string, unknown>;
    broadcastTitle?: string;
    broadcastMessage?: string;
  };

  if (body.settingKey && body.settingValue) {
    await dbQuery(
      `INSERT INTO public.platform_settings (key, value, updated_by, updated_at)
       VALUES ($1, $2::jsonb, $3, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [body.settingKey, JSON.stringify(body.settingValue), session.userId],
      { role: "service_role" }
    );
    await writeAuditLog({
      actorUserId: session.userId,
      action: "admin.platform_setting_updated",
      resourceType: "platform_setting",
      resourceId: body.settingKey,
    });
  }

  if (body.broadcastTitle && body.broadcastMessage) {
    await dbQuery(
      `INSERT INTO public.notifications (user_id, type, title, message)
       SELECT id, 'system', $1, $2 FROM public.users WHERE status = 'active'`,
      [body.broadcastTitle, body.broadcastMessage],
      { role: "service_role" }
    );
    await writeAuditLog({
      actorUserId: session.userId,
      action: "admin.broadcast_notification",
      resourceType: "notification",
    });
  }

  return NextResponse.json({ ok: true });
}
