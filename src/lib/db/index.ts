import { Pool, PoolClient, QueryResult, QueryResultRow } from "pg";
import type { UserRole } from "@/types";

const globalForPg = globalThis as unknown as { pgPool?: Pool };

export function getPool(): Pool {
  if (!globalForPg.pgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL environment variable is missing.");
    }
    globalForPg.pgPool = new Pool({
      connectionString,
      max: 20,
      idleTimeoutMillis: 30000,
    });
  }
  return globalForPg.pgPool;
}

export interface DbContext {
  userId?: string | null;
  role?: UserRole | "service_role" | "anon";
}

/**
 * Executes queries inside a transaction with PostgreSQL RLS session variables set.
 * This enforces Row Level Security policies at the database layer.
 */
export async function withDbContext<T>(
  ctx: DbContext,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.current_user_id', $1, true)", [ctx.userId ?? ""]);
    await client.query("SELECT set_config('app.current_user_role', $1, true)", [ctx.role ?? "anon"]);
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = [],
  ctx: DbContext = { role: "service_role" }
): Promise<QueryResult<T>> {
  return withDbContext(ctx, (client) => client.query<T>(sql, params));
}

export async function dbQueryOne<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = [],
  ctx: DbContext = { role: "service_role" }
): Promise<T | null> {
  const res = await dbQuery<T>(sql, params, ctx);
  return res.rows[0] ?? null;
}

export async function writeAuditLog(params: {
  actorUserId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    await dbQuery(
      `INSERT INTO public.audit_logs (actor_user_id, action, resource_type, resource_id, ip_address, details)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        params.actorUserId ?? null,
        params.action,
        params.resourceType,
        params.resourceId ?? null,
        params.ipAddress ?? null,
        JSON.stringify(params.details ?? {}),
      ],
      { role: "service_role" }
    );
  } catch (err) {
    console.error("Audit log failed:", err);
  }
}
