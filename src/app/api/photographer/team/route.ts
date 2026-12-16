import { NextRequest, NextResponse } from "next/server";
import { hashPassword, requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne, withDbContext } from "@/lib/db";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const photog = await dbQueryOne<{ id: string }>(
    `SELECT id FROM public.photographers WHERE user_id = $1`,
    [session.userId],
    { role: "service_role" }
  );
  if (!photog) return NextResponse.json({ error: "Photographer not found" }, { status: 404 });

  const members = await dbQuery(
    `SELECT tm.id, tm.role, tm.permissions, tm.status, tm.created_at,
            u.email, up.full_name
     FROM public.teams t
     JOIN public.team_members tm ON tm.team_id = t.id
     JOIN public.users u ON u.id = tm.user_id
     LEFT JOIN public.user_profiles up ON up.user_id = u.id
     WHERE t.photographer_id = $1
     ORDER BY tm.created_at DESC`,
    [photog.id],
    { role: "service_role" }
  );

  return NextResponse.json({ members: members.rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const photog = await dbQueryOne<{ id: string }>(
    `SELECT id FROM public.photographers WHERE user_id = $1`,
    [session.userId],
    { role: "service_role" }
  );
  if (!photog) return NextResponse.json({ error: "Photographer not found" }, { status: 404 });

  const body = (await req.json()) as {
    email: string;
    fullName: string;
    password: string;
    role: "manager" | "editor" | "uploader" | "viewer";
  };

  if (!body.email || !body.fullName || !body.password) {
    return NextResponse.json({ error: "Email, full name, and temporary password are required" }, { status: 400 });
  }

  const email = body.email.trim().toLowerCase();

  await withDbContext({ role: "service_role" }, async (client) => {
    const teamRes = await client.query<{ id: string }>(
      `SELECT id FROM public.teams WHERE photographer_id = $1 LIMIT 1`,
      [photog.id]
    );
    let teamId = teamRes.rows[0]?.id;
    if (!teamId) {
      const createdTeam = await client.query<{ id: string }>(
        `INSERT INTO public.teams (photographer_id, name) VALUES ($1, 'Studio Team') RETURNING id`,
        [photog.id]
      );
      teamId = createdTeam.rows[0].id;
    }

    const userRow = await client.query<{ id: string }>(`SELECT id FROM public.users WHERE email = $1`, [email]);
    let memberUserId = userRow.rows[0]?.id;
    if (!memberUserId) {
      const createdUser = await client.query<{ id: string }>(
        `INSERT INTO public.users (email, password_hash, role, status) VALUES ($1, $2, 'photographer', 'active') RETURNING id`,
        [email, hashPassword(body.password)]
      );
      memberUserId = createdUser.rows[0].id;
      await client.query(
        `INSERT INTO public.user_profiles (user_id, full_name) VALUES ($1, $2)`,
        [memberUserId, body.fullName.trim()]
      );
    }

    const perms =
      body.role === "manager"
        ? { upload: true, editEvents: true, viewAnalytics: true, manageClients: true }
        : body.role === "editor"
          ? { upload: true, editEvents: true, viewAnalytics: false, manageClients: true }
          : body.role === "uploader"
            ? { upload: true, editEvents: false, viewAnalytics: false, manageClients: false }
            : { upload: false, editEvents: false, viewAnalytics: true, manageClients: false };

    await client.query(
      `INSERT INTO public.team_members (team_id, user_id, role, permissions, status)
       VALUES ($1, $2, $3, $4::jsonb, 'active')
       ON CONFLICT (team_id, user_id) DO UPDATE SET role = EXCLUDED.role, permissions = EXCLUDED.permissions`,
      [teamId, memberUserId, body.role || "editor", JSON.stringify(perms)]
    );
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}
