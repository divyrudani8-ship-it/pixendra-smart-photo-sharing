import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;

  return NextResponse.json({
    providers: [
      {
        id: "google_drive",
        name: "Google Drive",
        configured: Boolean(process.env.GOOGLE_DRIVE_CLIENT_ID && process.env.GOOGLE_DRIVE_CLIENT_SECRET),
        requiredEnvVars: ["GOOGLE_DRIVE_CLIENT_ID", "GOOGLE_DRIVE_CLIENT_SECRET"],
      },
      {
        id: "dropbox",
        name: "Dropbox",
        configured: Boolean(process.env.DROPBOX_APP_KEY && process.env.DROPBOX_APP_SECRET),
        requiredEnvVars: ["DROPBOX_APP_KEY", "DROPBOX_APP_SECRET"],
      },
      {
        id: "onedrive",
        name: "Microsoft OneDrive",
        configured: Boolean(process.env.ONEDRIVE_CLIENT_ID && process.env.ONEDRIVE_CLIENT_SECRET),
        requiredEnvVars: ["ONEDRIVE_CLIENT_ID", "ONEDRIVE_CLIENT_SECRET"],
      },
    ],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["photographer", "admin"]);
  if ("error" in auth) return auth.error;

  const body = (await req.json()) as { provider: "google_drive" | "dropbox" | "onedrive"; folderUrl?: string };
  const statusMap = {
    google_drive: Boolean(process.env.GOOGLE_DRIVE_CLIENT_ID && process.env.GOOGLE_DRIVE_CLIENT_SECRET),
    dropbox: Boolean(process.env.DROPBOX_APP_KEY && process.env.DROPBOX_APP_SECRET),
    onedrive: Boolean(process.env.ONEDRIVE_CLIENT_ID && process.env.ONEDRIVE_CLIENT_SECRET),
  };

  if (!statusMap[body.provider]) {
    return NextResponse.json(
      {
        configured: false,
        error: `${body.provider} OAuth credentials are not configured in .env.local. Configure the provider client ID/secret to enable direct cloud folder sync, or use drag-and-drop / folder upload.`,
      },
      { status: 501 }
    );
  }

  return NextResponse.json({
    configured: true,
    queued: true,
    provider: body.provider,
    folderUrl: body.folderUrl,
  });
}
