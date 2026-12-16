import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { getSignedReadUrl } from "@/lib/storage";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format");

  const photog = await dbQueryOne<{ id: string }>(
    `SELECT id FROM public.photographers WHERE user_id = $1`,
    [session.userId],
    { role: "service_role" }
  );
  if (!photog) return NextResponse.json({ error: "Photographer not found" }, { status: 404 });

  const selections = await dbQuery<{
    id: string;
    event_id: string;
    event_title: string;
    client_name: string | null;
    client_email: string | null;
    original_filename: string;
    thumbnail_storage_key: string | null;
    compressed_storage_key: string | null;
    original_storage_key: string;
    selection_status: string;
    notes: string | null;
    created_at: string;
  }>(
    `SELECT cs.id, cs.event_id, e.title AS event_title, up.full_name AS client_name, u.email AS client_email,
            p.original_filename, p.thumbnail_storage_key, p.compressed_storage_key, p.original_storage_key,
            cs.selection_status, cs.notes, cs.created_at
     FROM public.client_selections cs
     JOIN public.events e ON e.id = cs.event_id
     JOIN public.photos p ON p.id = cs.photo_id
     JOIN public.users u ON u.id = cs.client_user_id
     LEFT JOIN public.user_profiles up ON up.user_id = u.id
     WHERE e.photographer_id = $1
     ORDER BY cs.created_at DESC`,
    [photog.id],
    { role: "service_role" }
  );

  if (format === "txt") {
    const filenames = selections.rows.map((r) => `${r.event_title} | ${r.original_filename} | ${r.client_email || r.client_name}`).join("\n");
    return new NextResponse(filenames || "No client selections yet.", {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": 'attachment; filename="client-selected-filenames.txt"',
      },
    });
  }

  const invitations = await dbQuery(
    `SELECT i.*, e.title AS event_title
     FROM public.invitations i
     LEFT JOIN public.events e ON e.id = i.target_id
     WHERE i.inviter_id = $1 AND i.target_type IN ('client_gallery', 'event')
     ORDER BY i.created_at DESC
     LIMIT 40`,
    [session.userId],
    { role: "service_role" }
  );

  const items = await Promise.all(
    selections.rows.map(async (s) => ({
      ...s,
      thumbnailUrl: await getSignedReadUrl(s.thumbnail_storage_key || s.compressed_storage_key || s.original_storage_key),
    }))
  );

  return NextResponse.json({
    selections: items,
    invitations: invitations.rows,
  });
}
