import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQueryOne } from "@/lib/db";

const albumSchema = z.object({
  title: z.string().min(2).max(120),
  description: z.string().max(500).optional(),
  isFlipbook: z.boolean().default(false),
  isForSale: z.boolean().default(false),
  packagePriceCents: z.number().int().min(0).default(0),
  privacy: z.enum(["inherit", "public", "private", "client_only"]).default("inherit"),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { id: eventId } = await context.params;

  const event = await dbQueryOne<{ id: string; photographer_id: string; user_id: string }>(
    `SELECT e.id, e.photographer_id, p.user_id
     FROM public.events e JOIN public.photographers p ON p.id = e.photographer_id
     WHERE e.id = $1`,
    [eventId],
    { role: "service_role" }
  );
  if (!event || (event.user_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Event not found or unauthorized" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = albumSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid album input" }, { status: 400 });
  }

  const album = await dbQueryOne(
    `INSERT INTO public.albums (event_id, photographer_id, title, description, is_flipbook, is_for_sale, package_price_cents, privacy)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      eventId,
      event.photographer_id,
      parsed.data.title.trim(),
      parsed.data.description?.trim() ?? null,
      parsed.data.isFlipbook,
      parsed.data.isForSale,
      parsed.data.packagePriceCents,
      parsed.data.privacy,
    ],
    { role: "service_role" }
  );

  return NextResponse.json({ album }, { status: 201 });
}
