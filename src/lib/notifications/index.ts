import { dbQuery } from "@/lib/db";

export type NotificationType =
  | "photo_match"
  | "event_invite"
  | "group_invite"
  | "new_album"
  | "access_request"
  | "upload_complete"
  | "download"
  | "payment"
  | "subscription"
  | "system";

export async function createNotification(params: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  linkUrl?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await dbQuery(
      `INSERT INTO public.notifications (user_id, type, title, message, link_url, metadata)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        params.userId,
        params.type,
        params.title,
        params.message,
        params.linkUrl ?? null,
        JSON.stringify(params.metadata ?? {}),
      ],
      { role: "service_role" }
    );
  } catch (err) {
    console.error("Failed to insert notification:", err);
  }
}
