const AI_URL = process.env.AI_SERVICE_URL || "http://127.0.0.1:8001";
const AI_KEY = process.env.AI_SERVICE_API_KEY || "pixsendra-internal-ai-key";

export interface AiHealthStatus {
  online: boolean;
  model?: string;
  error?: string;
}

export async function checkAiHealth(): Promise<AiHealthStatus> {
  try {
    const res = await fetch(`${AI_URL}/health`, {
      method: "GET",
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (!res.ok) {
      return { online: false, error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as { status: string; model?: string };
    return { online: data.status === "ok", model: data.model };
  } catch (err) {
    return { online: false, error: err instanceof Error ? err.message : "AI service unreachable" };
  }
}

export async function detectFacesWithAi(params: {
  imageBuffer: Buffer;
  filename: string;
  mimeType: string;
}): Promise<{
  faces_detected: number;
  faces: Array<{
    face_index: number;
    confidence: number;
    bbox: {
      x: number;
      y: number;
      width: number;
      height: number;
      pixelX: number;
      pixelY: number;
      pixelWidth: number;
      pixelHeight: number;
    };
  }>;
}> {
  const form = new FormData();
  form.append("include_embeddings", "false");
  form.append(
    "file",
    new Blob([new Uint8Array(params.imageBuffer)], { type: params.mimeType }),
    params.filename
  );

  const res = await fetch(`${AI_URL}/detect-faces`, {
    method: "POST",
    headers: { "x-ai-key": AI_KEY },
    body: form,
    signal: AbortSignal.timeout(20000),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: "Face detection failed" }));
    throw new Error(body.detail || `AI service error (${res.status})`);
  }
  return res.json();
}

export async function enrollSelfieWithAi(params: {
  faceProfileId: string;
  imageBuffer: Buffer;
  filename: string;
  mimeType: string;
}): Promise<{
  enrolled: boolean;
  embedding_id: string;
  confidence: number;
  initial_matches: Array<{ photo_id: string; similarity: number }>;
}> {
  const form = new FormData();
  form.append("face_profile_id", params.faceProfileId);
  form.append(
    "file",
    new Blob([new Uint8Array(params.imageBuffer)], { type: params.mimeType }),
    params.filename
  );

  const res = await fetch(`${AI_URL}/enroll-selfie`, {
    method: "POST",
    headers: { "x-ai-key": AI_KEY },
    body: form,
    signal: AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: "Selfie processing failed" }));
    throw new Error(body.detail || `AI service error (${res.status})`);
  }
  return res.json();
}

export async function processPhotoWithAi(params: {
  photoId: string;
  imageBuffer: Buffer;
  filename: string;
  mimeType: string;
}): Promise<{
  photo_id: string;
  faces_detected: number;
  profile_matches_count: number;
  matched_user_ids: string[];
}> {
  const form = new FormData();
  form.append("photo_id", params.photoId);
  form.append(
    "file",
    new Blob([new Uint8Array(params.imageBuffer)], { type: params.mimeType }),
    params.filename
  );

  const res = await fetch(`${AI_URL}/process-photo`, {
    method: "POST",
    headers: { "x-ai-key": AI_KEY },
    body: form,
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: "Photo AI processing failed" }));
    throw new Error(body.detail || `AI service error (${res.status})`);
  }
  return res.json();
}

export async function searchSelfieWithAi(params: {
  imageBuffer: Buffer;
  filename: string;
  mimeType: string;
  eventId?: string | null;
  threshold?: number;
}): Promise<{
  faces_in_selfie: number;
  confidence: number;
  matches_count: number;
  matches: Array<{ photo_id: string; event_id: string | null; group_id: string | null; album_id: string | null; similarity: number }>;
}> {
  const form = new FormData();
  if (params.eventId) form.append("event_id", params.eventId);
  if (params.threshold) form.append("threshold", String(params.threshold));
  form.append(
    "file",
    new Blob([new Uint8Array(params.imageBuffer)], { type: params.mimeType }),
    params.filename
  );

  const res = await fetch(`${AI_URL}/search-selfie`, {
    method: "POST",
    headers: { "x-ai-key": AI_KEY },
    body: form,
    signal: AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: "Selfie search failed" }));
    throw new Error(body.detail || `AI service error (${res.status})`);
  }
  return res.json();
}
