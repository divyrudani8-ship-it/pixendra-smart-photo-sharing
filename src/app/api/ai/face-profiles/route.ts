import { NextRequest, NextResponse } from "next/server";
import { getClientIp, requireAuth } from "@/lib/auth";
import { enrollSelfieWithAi } from "@/lib/ai/client";
import { dbQuery, dbQueryOne, writeAuditLog } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { getSignedReadUrl, putObject } from "@/lib/storage";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  const rows = await dbQuery<{
    id: string;
    profile_name: string;
    relationship: string;
    is_primary: boolean;
    selfie_storage_key: string | null;
    consent_granted: boolean;
    confidence_threshold: number;
    created_at: string;
    has_embedding: boolean;
  }>(
    `SELECT fp.id, fp.profile_name, fp.relationship, fp.is_primary, fp.selfie_storage_key,
            fp.consent_granted, fp.confidence_threshold, fp.created_at,
            EXISTS(SELECT 1 FROM public.face_embeddings fe WHERE fe.face_profile_id = fp.id) AS has_embedding
     FROM public.face_profiles fp
     WHERE fp.user_id = $1 AND fp.is_active = TRUE
     ORDER BY fp.is_primary DESC, fp.created_at ASC`,
    [session.userId],
    { userId: session.userId, role: session.role }
  );

  const profiles = await Promise.all(
    rows.rows.map(async (r) => ({
      ...r,
      selfieUrl: r.selfie_storage_key ? await getSignedReadUrl(r.selfie_storage_key) : null,
    }))
  );

  return NextResponse.json({ profiles });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { session } = auth;

  try {
    const formData = await req.formData();
    const file = formData.get("selfie");
    const profileName = String(formData.get("profileName") || "Primary Selfie").trim();
    const relationship = String(formData.get("relationship") || "self");
    const isPrimary = String(formData.get("isPrimary") || "false") === "true";
    const consentGranted = String(formData.get("consentGranted") || "false") === "true";
    const threshold = Number(formData.get("confidenceThreshold") || 0.363);
    const scanId = formData.get("scanId") ? String(formData.get("scanId")) : null;

    if (!consentGranted) {
      return NextResponse.json(
        { error: "Explicit biometric consent is required before creating a facial profile." },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Selfie image file is required" }, { status: 400 });
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return NextResponse.json({ error: "Only JPEG, PNG, or WEBP selfies are supported" }, { status: 400 });
    }

    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json({ error: "Selfie exceeds 15 MB limit" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // Record user-level biometric consent
    await dbQuery(
      `UPDATE public.user_profiles SET biometric_consent = TRUE, biometric_consent_at = COALESCE(biometric_consent_at, NOW()) WHERE user_id = $1`,
      [session.userId],
      { userId: session.userId, role: session.role }
    );

    if (isPrimary) {
      await dbQuery(
        `UPDATE public.face_profiles SET is_primary = FALSE WHERE user_id = $1 AND is_primary = TRUE`,
        [session.userId],
        { role: "service_role" }
      );
    }

    const existingCountRow = await dbQueryOne<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM public.face_profiles WHERE user_id = $1 AND is_active = TRUE`,
      [session.userId],
      { role: "service_role" }
    );
    const shouldBePrimary = isPrimary || Number(existingCountRow?.count || 0) === 0;

    const storageKey = `biometrics/${session.userId}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    await putObject(storageKey, buffer, file.type);

    const created = await dbQueryOne<{ id: string }>(
      `INSERT INTO public.face_profiles (
         user_id, profile_name, relationship, is_primary, selfie_storage_key,
         consent_granted, consent_granted_at, confidence_threshold
       ) VALUES ($1, $2, $3, $4, $5, TRUE, NOW(), $6)
       RETURNING id`,
      [
        session.userId,
        profileName,
        ["self", "family", "friend", "secondary"].includes(relationship) ? relationship : "secondary",
        shouldBePrimary,
        storageKey,
        Math.min(0.95, Math.max(0.25, threshold)),
      ],
      { userId: session.userId, role: session.role }
    );

    if (!created) {
      return NextResponse.json({ error: "Failed to create face profile" }, { status: 500 });
    }

    // Call Python AI microservice to validate face, generate 128-D SFace embedding, and match existing photos
    let aiResult;
    try {
      aiResult = await enrollSelfieWithAi({
        faceProfileId: created.id,
        imageBuffer: buffer,
        filename: file.name,
        mimeType: file.type,
      });
    } catch (aiErr) {
      // Clean up profile if selfie has no valid face or AI service fails
      await dbQuery(`DELETE FROM public.face_profiles WHERE id = $1`, [created.id], { role: "service_role" });
      return NextResponse.json(
        { error: aiErr instanceof Error ? aiErr.message : "AI facial enrollment failed" },
        { status: 422 }
      );
    }

    if (scanId) {
      await dbQuery(
        `UPDATE public.face_scans SET face_profile_id = $1 WHERE id = $2 AND user_id = $3`,
        [created.id, scanId, session.userId],
        { role: "service_role" }
      );
    }

    // Persist initial photo matches in photo_matches
    let savedMatches = 0;
    for (const m of aiResult.initial_matches) {
      const photoRow = await dbQueryOne<{ event_id: string | null }>(
        `SELECT event_id FROM public.photos WHERE id = $1`,
        [m.photo_id],
        { role: "service_role" }
      );
      await dbQuery(
        `INSERT INTO public.photo_matches (photo_id, face_profile_id, user_id, event_id, similarity_score, status)
         VALUES ($1, $2, $3, $4, $5, 'matched')
         ON CONFLICT (photo_id, face_profile_id) DO UPDATE SET similarity_score = GREATEST(public.photo_matches.similarity_score, EXCLUDED.similarity_score)`,
        [m.photo_id, created.id, session.userId, photoRow?.event_id ?? null, m.similarity],
        { role: "service_role" }
      );
      savedMatches += 1;
    }

    if (savedMatches > 0) {
      await createNotification({
        userId: session.userId,
        type: "photo_match",
        title: `${savedMatches} Photo Matches Found`,
        message: `AI facial recognition matched ${savedMatches} photo(s) for profile "${profileName}".`,
        linkUrl: "/my-photos",
      });
    }

    await writeAuditLog({
      actorUserId: session.userId,
      action: "biometrics.face_profile_enrolled",
      resourceType: "face_profile",
      resourceId: created.id,
      ipAddress: getClientIp(req),
      details: { confidence: aiResult.confidence, initialMatches: savedMatches },
    });

    return NextResponse.json(
      {
        profileId: created.id,
        confidence: aiResult.confidence,
        matchesFound: savedMatches,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Face profile POST error:", err);
    return NextResponse.json({ error: "Failed to enroll face profile" }, { status: 500 });
  }
}
