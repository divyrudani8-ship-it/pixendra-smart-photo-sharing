import { NextResponse } from "next/server";
import { checkAiHealth } from "@/lib/ai/client";

export async function GET() {
  const status = await checkAiHealth();
  return NextResponse.json(status, { status: status.online ? 200 : 503 });
}
