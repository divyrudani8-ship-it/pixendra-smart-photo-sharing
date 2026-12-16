import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { getClientIp, requireAuth } from "@/lib/auth";
import { detectFacesWithAi } from "@/lib/ai/client";
import { dbQuery, dbQueryOne, writeAuditLog } from "@/lib/db";
import { getSignedReadUrl, putObject } from "@/lib/storage";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const rows = await dbQuery<{
    id: string;
    scan_source: string;
    faces_detected: number;
    confidence: number;
    framing_quality: string;
    ready_for_matching: boolean;
    analysis_summary: string;
    bounding_box: Record<string, unknown> | null;
    image_dimensions: Record<string, unknown> | null;
    scan_storage_key: string | null;
    face_profile_id: string | null;
    created_at: string;
  }>(
    `SELECT id, scan_source, faces_detected, confidence, framing_quality, ready_for_matching,
            analysis_summary, bounding_box, image_dimensions, scan_storage_key, face_profile_id, created_at
     FROM public.face_scans
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 15`,
    [session.userId],
    { userId: session.userId, role: session.role }
  );

  const scans = await Promise.all(
    rows.rows.map(async (s) => ({
      ...s,
      scanUrl: s.scan_storage_key ? await getSignedReadUrl(s.scan_storage_key) : null,
    }))
  );

  return NextResponse.json({ scans });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  try {
    const formData = await req.formData();
    const file = formData.get("selfie");
    const scanSource = String(formData.get("scanSource") || "upload") === "camera" ? "camera" : "upload";

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Image file is required for face analysis" }, { status: 400 });
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return NextResponse.json({ error: "Only JPEG, PNG, or WEBP images are supported" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const meta = await sharp(buffer).metadata();
    const dimensions = { width: meta.width || 0, height: meta.height || 0 };

    const detection = await detectFacesWithAi({
      imageBuffer: buffer,
      filename: file.name,
      mimeType: file.type,
    });

    const scanKey = `biometrics/${session.userId}/scans/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    await putObject(scanKey, buffer, file.type);

    if (detection.faces_detected === 0) {
      const summary = "No face detected. Please face the camera in even lighting and keep your face centered.";
      const savedScan = await dbQueryOne<{ id: string }>(
        `INSERT INTO public.face_scans (
           user_id, scan_source, faces_detected, confidence, framing_quality,
           ready_for_matching, analysis_summary, image_dimensions, scan_storage_key
         ) VALUES ($1, $2, 0, 0, 'no_face', FALSE, $3, $4::jsonb, $5)
         RETURNING id`,
        [session.userId, scanSource, summary, JSON.stringify(dimensions), scanKey],
        { userId: session.userId, role: session.role }
      );

      return NextResponse.json({
        scanId: savedScan?.id ?? null,
        analyzed: true,
        facesDetected: 0,
        framingQuality: "no_face",
        readyForMatching: false,
        analysisSummary: summary,
        dimensions,
        faces: [],
      });
    }

    const primary = detection.faces[0];
    const areaRatio = primary.bbox.width * primary.bbox.height;
    let framingQuality: "excellent" | "good" | "too_small" | "multiple_faces" = "good";
    let summary = `Primary face detected (${(primary.confidence * 100).toFixed(1)}% confidence). Ready for 128-D biometric indexing.`;

    if (detection.faces_detected > 1) {
      framingQuality = "multiple_faces";
      summary = `${detection.faces_detected} faces detected. The primary face (${(
        primary.confidence * 100
      ).toFixed(1)}%) will be used as your profile.`;
    } else if (areaRatio < 0.03) {
      framingQuality = "too_small";
      summary = `Face detected (${(primary.confidence * 100).toFixed(
        1
      )}% confidence), but looks slightly distant. Moving closer improves match accuracy.`;
    } else if (primary.confidence >= 0.85 && areaRatio >= 0.06) {
      framingQuality = "excellent";
      summary = `Excellent scan (${(primary.confidence * 100).toFixed(
        1
      )}% confidence, optimal framing). Ready for biometric matching.`;
    }

    const savedScan = await dbQueryOne<{ id: string }>(
      `INSERT INTO public.face_scans (
         user_id, scan_source, faces_detected, confidence, framing_quality,
         ready_for_matching, analysis_summary, bounding_box, image_dimensions, scan_storage_key
       ) VALUES ($1, $2, $3, $4, $5, TRUE, $6, $7::jsonb, $8::jsonb, $9)
       RETURNING id`,
      [
        session.userId,
        scanSource,
        detection.faces_detected,
        primary.confidence,
        framingQuality,
        summary,
        JSON.stringify(primary.bbox),
        JSON.stringify(dimensions),
        scanKey,
      ],
      { userId: session.userId, role: session.role }
    );

    await writeAuditLog({
      actorUserId: session.userId,
      action: "biometrics.face_scan_analyzed",
      resourceType: "face_scan",
      resourceId: savedScan?.id ?? null,
      ipAddress: getClientIp(req),
      details: { scanSource, facesDetected: detection.faces_detected, confidence: primary.confidence, framingQuality },
    });

    return NextResponse.json({
      scanId: savedScan?.id ?? null,
      analyzed: true,
      facesDetected: detection.faces_detected,
      confidence: primary.confidence,
      framingQuality,
      readyForMatching: true,
      analysisSummary: summary,
      dimensions,
      primaryBbox: primary.bbox,
      faces: detection.faces,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Face analysis failed" },
      { status: 422 }
    );
  }
}
