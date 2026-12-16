import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dbQueryOne } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;
  const { session } = auth;
  const { id: eventId } = await context.params;

  const event = await dbQueryOne<{ id: string; title: string; user_id: string }>(
    `SELECT e.id, e.title, p.user_id FROM public.events e JOIN public.photographers p ON p.id = e.photographer_id WHERE e.id = $1`,
    [eventId],
    { role: "service_role" }
  );
  if (!event || (event.user_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Event not found or unauthorized" }, { status: 404 });
  }

  const body = (await req.json()) as {
    inviteeEmail?: string;
    inviteePhone?: string;
    accessLevel?: "full" | "partial" | "client";
  };

  if (!body.inviteeEmail && !body.inviteePhone) {
    return NextResponse.json({ error: "Invitee email or phone is required" }, { status: 400 });
  }

  const invitation = await dbQueryOne<{ id: string; token: string }>(
    `INSERT INTO public.invitations (inviter_id, target_type, target_id, invitee_email, invitee_phone, access_level)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, token`,
    [
      session.userId,
      body.accessLevel === "client" ? "client_gallery" : "event",
      eventId,
      body.inviteeEmail?.trim().toLowerCase() ?? null,
      body.inviteePhone?.trim() ?? null,
      body.accessLevel || "full",
    ],
    { role: "service_role" }
  );

  // If invitee already has a Pixsendra account, send in-app notification
  const existingUser = await dbQueryOne<{ id: string }>(
    `SELECT id FROM public.users WHERE ($1::text IS NOT NULL AND LOWER(email) = $1) OR ($2::text IS NOT NULL AND phone = $2)`,
    [body.inviteeEmail?.trim().toLowerCase() ?? null, body.inviteePhone?.trim() ?? null],
    { role: "service_role" }
  );
  if (existingUser) {
    await createNotification({
      userId: existingUser.id,
      type: "event_invite",
      title: `Invited to ${event.title}`,
      message: `You have been invited to view photos from "${event.title}".`,
      linkUrl: `/events/${eventId}`,
    });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return NextResponse.json(
    {
      invitation,
      inviteUrl: `${appUrl}/events/${eventId}?invite=${invitation?.token}`,
    },
    { status: 201 }
  );
}
