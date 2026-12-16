import { NextRequest, NextResponse } from "next/server";
import { readObjectBuffer, verifyLocalSignedParams } from "@/lib/storage";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const key = searchParams.get("key") || "";
  const exp = searchParams.get("exp") || "";
  const sig = searchParams.get("sig") || "";
  const download = searchParams.get("download") || "";

  if (!key || !exp || !sig) {
    return NextResponse.json({ error: "Missing signed media parameters" }, { status: 400 });
  }

  if (!verifyLocalSignedParams(key, exp, sig, download)) {
    return NextResponse.json({ error: "Invalid or expired signed media URL" }, { status: 403 });
  }

  try {
    const buffer = await readObjectBuffer(key);
    const ext = key.split(".").pop()?.toLowerCase();
    const contentType =
      ext === "png"
        ? "image/png"
        : ext === "webp"
          ? "image/webp"
          : ext === "mp4"
            ? "video/mp4"
            : "image/jpeg";

    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    };

    if (download) {
      headers["Content-Disposition"] = `attachment; filename="${download.replace(/[^a-zA-Z0-9._-]/g, "_")}"`;
    }

    return new NextResponse(new Uint8Array(buffer), { status: 200, headers });
  } catch {
    return NextResponse.json({ error: "Media object not found" }, { status: 404 });
  }
}
