import type { PoolClient } from "pg";

export class QuotaError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function getPlatformMaxFileSizeBytes(client: PoolClient): Promise<{
  maxFileSizeMb: number;
  maxFileSizeBytes: number;
}> {
  const res = await client.query<{ value: { maxFileSizeMb?: number } }>(
    `SELECT value FROM public.platform_settings WHERE key = 'storage_policy' LIMIT 1`
  );
  const mb = Number(res.rows[0]?.value?.maxFileSizeMb ?? 50);
  const maxFileSizeMb = Number.isFinite(mb) && mb > 0 ? mb : 50;
  return {
    maxFileSizeMb,
    maxFileSizeBytes: Math.round(maxFileSizeMb * 1024 * 1024),
  };
}

export interface PhotographerQuotaSnapshot {
  photographerId: string;
  userId: string;
  planName: string;
  planSlug: string;
  storageUsedBytes: number;
  storageLimitBytes: number;
  monthlyUploadsUsed: number;
  monthlyUploadLimit: number;
  eventsUsed: number;
  maxEvents: number;
}

/**
 * Locks the photographer row (FOR UPDATE) inside the current transaction and returns
 * live storage, monthly upload count (calendar month), and event count against plan limits.
 */
export async function getLockedPhotographerQuota(
  client: PoolClient,
  photographerId: string
): Promise<PhotographerQuotaSnapshot> {
  const phRes = await client.query<{
    id: string;
    user_id: string;
    storage_used_bytes: string;
    storage_limit_bytes: string;
  }>(
    `SELECT id, user_id, storage_used_bytes::text, storage_limit_bytes::text
     FROM public.photographers
     WHERE id = $1
     FOR UPDATE`,
    [photographerId]
  );

  const ph = phRes.rows[0];
  if (!ph) {
    throw new QuotaError(404, "Photographer profile not found");
  }

  const subRes = await client.query<{
    name: string;
    slug: string;
    storage_limit_bytes: string;
    monthly_upload_limit: number;
    max_events: number;
  }>(
    `SELECT sp.name, sp.slug, sp.storage_limit_bytes::text, sp.monthly_upload_limit, sp.max_events
     FROM public.subscriptions s
     JOIN public.subscription_plans sp ON sp.id = s.plan_id
     WHERE s.user_id = $1 AND s.status = 'active'
     ORDER BY s.created_at DESC
     LIMIT 1`,
    [ph.user_id]
  );

  let plan = subRes.rows[0];
  if (!plan) {
    const freeRes = await client.query<{
      name: string;
      slug: string;
      storage_limit_bytes: string;
      monthly_upload_limit: number;
      max_events: number;
    }>(
      `SELECT name, slug, storage_limit_bytes::text, monthly_upload_limit, max_events
       FROM public.subscription_plans
       WHERE slug = 'free'
       LIMIT 1`
    );
    plan = freeRes.rows[0] ?? {
      name: "Starter Free",
      slug: "free",
      storage_limit_bytes: "10737418240",
      monthly_upload_limit: 1500,
      max_events: 5,
    };
  }

  const monthlyRes = await client.query<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt
     FROM public.photos p
     LEFT JOIN public.events e ON e.id = p.event_id
     WHERE (e.photographer_id = $1 OR p.uploaded_by = $2)
       AND p.created_at >= date_trunc('month', NOW())
       AND p.status != 'deleted'`,
    [photographerId, ph.user_id]
  );

  const eventsRes = await client.query<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM public.events WHERE photographer_id = $1`,
    [photographerId]
  );

  return {
    photographerId: ph.id,
    userId: ph.user_id,
    planName: plan.name,
    planSlug: plan.slug,
    storageUsedBytes: Number(ph.storage_used_bytes),
    storageLimitBytes: Number(ph.storage_limit_bytes),
    monthlyUploadsUsed: monthlyRes.rows[0]?.cnt ?? 0,
    monthlyUploadLimit: plan.monthly_upload_limit,
    eventsUsed: eventsRes.rows[0]?.cnt ?? 0,
    maxEvents: plan.max_events,
  };
}

export async function adjustPhotographerStorage(
  client: PoolClient,
  photographerId: string,
  deltaBytes: number
): Promise<void> {
  if (!photographerId || deltaBytes === 0) return;
  await client.query(
    `UPDATE public.photographers
     SET storage_used_bytes = GREATEST(0, storage_used_bytes + $2)
     WHERE id = $1`,
    [photographerId, deltaBytes]
  );
}
