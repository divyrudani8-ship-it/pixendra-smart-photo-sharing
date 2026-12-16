import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl as getS3SignedUrl } from "@aws-sdk/s3-request-presigner";
import { createClient } from "@supabase/supabase-js";

export type StorageProvider = "local" | "supabase" | "s3";

export function getStorageProvider(): StorageProvider {
  const mode = (process.env.STORAGE_PROVIDER || "local").toLowerCase();
  if (mode === "supabase" && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return "supabase";
  }
  if (mode === "s3" && process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY) {
    return "s3";
  }
  return "local";
}

function getLocalVaultRoot(): string {
  const root = process.env.LOCAL_STORAGE_ROOT || "./storage_vault";
  const resolved = path.resolve(process.cwd(), root);
  fs.mkdirSync(resolved, { recursive: true });
  return resolved;
}

function getSignedUrlSecret(): string {
  return process.env.SIGNED_URL_SECRET || "pixsendra-dev-signed-url-secret";
}

function getS3Client(): S3Client {
  return new S3Client({
    region: process.env.S3_REGION || "ap-south-1",
    endpoint: process.env.S3_ENDPOINT || undefined,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
    },
  });
}

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "",
    process.env.SUPABASE_SERVICE_ROLE_KEY || ""
  );
}

/**
 * Generates an HMAC-SHA256 signed URL for private local vault objects.
 * Private images are NEVER served from /public.
 */
export function signLocalStorageKey(
  storageKey: string,
  ttlSeconds = Number(process.env.SIGNED_URL_TTL_SECONDS || 900),
  downloadFilename?: string
): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${storageKey}:${exp}:${downloadFilename || ""}`;
  const sig = crypto.createHmac("sha256", getSignedUrlSecret()).update(payload).digest("hex");
  const params = new URLSearchParams({
    key: storageKey,
    exp: String(exp),
    sig,
  });
  if (downloadFilename) {
    params.set("download", downloadFilename);
  }
  return `/api/media/signed?${params.toString()}`;
}

export function verifyLocalSignedParams(
  storageKey: string,
  expStr: string,
  sig: string,
  downloadFilename = ""
): boolean {
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const payload = `${storageKey}:${exp}:${downloadFilename}`;
  const expectedSig = crypto.createHmac("sha256", getSignedUrlSecret()).update(payload).digest("hex");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function putObject(storageKey: string, buffer: Buffer, contentType: string): Promise<void> {
  const sanitizedKey = storageKey.replace(/^\/+/, "").replace(/\.\./g, "");
  const provider = getStorageProvider();

  if (provider === "supabase") {
    const sb = getSupabaseAdmin();
    const { error } = await sb.storage.from("pixsendra-private").upload(sanitizedKey, buffer, {
      contentType,
      upsert: true,
    });
    if (error) throw new Error(`Supabase upload failed: ${error.message}`);
    return;
  }

  if (provider === "s3") {
    const s3 = getS3Client();
    await s3.send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET!,
        Key: sanitizedKey,
        Body: buffer,
        ContentType: contentType,
      })
    );
    return;
  }

  const root = getLocalVaultRoot();
  const fullPath = path.resolve(root, sanitizedKey);
  if (!fullPath.startsWith(root)) {
    throw new Error("Invalid storage key path");
  }
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, buffer);
}

export async function readObjectBuffer(storageKey: string): Promise<Buffer> {
  const sanitizedKey = storageKey.replace(/^\/+/, "").replace(/\.\./g, "");
  const provider = getStorageProvider();

  if (provider === "supabase") {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb.storage.from("pixsendra-private").download(sanitizedKey);
    if (error || !data) throw new Error(`Supabase download failed: ${error?.message}`);
    return Buffer.from(await data.arrayBuffer());
  }

  if (provider === "s3") {
    const s3 = getS3Client();
    const out = await s3.send(
      new GetObjectCommand({
        Bucket: process.env.S3_BUCKET!,
        Key: sanitizedKey,
      })
    );
    const bytes = await out.Body?.transformToByteArray();
    if (!bytes) throw new Error("Empty S3 object");
    return Buffer.from(bytes);
  }

  const root = getLocalVaultRoot();
  const fullPath = path.resolve(root, sanitizedKey);
  if (!fullPath.startsWith(root) || !fs.existsSync(fullPath)) {
    throw new Error("Object not found in private vault");
  }
  return fs.readFileSync(fullPath);
}

export async function deleteObject(storageKey: string | null | undefined): Promise<void> {
  if (!storageKey) return;
  const sanitizedKey = storageKey.replace(/^\/+/, "").replace(/\.\./g, "");
  const provider = getStorageProvider();

  try {
    if (provider === "supabase") {
      const sb = getSupabaseAdmin();
      await sb.storage.from("pixsendra-private").remove([sanitizedKey]);
      return;
    }

    if (provider === "s3") {
      const s3 = getS3Client();
      await s3.send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET!, Key: sanitizedKey }));
      return;
    }

    const root = getLocalVaultRoot();
    const fullPath = path.resolve(root, sanitizedKey);
    if (fullPath.startsWith(root) && fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch (err) {
    console.error("deleteObject error:", err);
  }
}

export async function getSignedReadUrl(
  storageKey: string | null | undefined,
  downloadFilename?: string
): Promise<string> {
  if (!storageKey) return "";
  const sanitizedKey = storageKey.replace(/^\/+/, "").replace(/\.\./g, "");
  const provider = getStorageProvider();
  const ttl = Number(process.env.SIGNED_URL_TTL_SECONDS || 900);

  if (provider === "supabase") {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb.storage
      .from("pixsendra-private")
      .createSignedUrl(sanitizedKey, ttl, downloadFilename ? { download: downloadFilename } : undefined);
    if (!error && data?.signedUrl) return data.signedUrl;
  }

  if (provider === "s3") {
    const s3 = getS3Client();
    return getS3SignedUrl(
      s3,
      new GetObjectCommand({
        Bucket: process.env.S3_BUCKET!,
        Key: sanitizedKey,
        ...(downloadFilename
          ? { ResponseContentDisposition: `attachment; filename="${downloadFilename}"` }
          : {}),
      }),
      { expiresIn: ttl }
    );
  }

  return signLocalStorageKey(sanitizedKey, ttl, downloadFilename);
}

export interface ProcessedImageVariants {
  originalBuffer: Buffer;
  compressedBuffer: Buffer;
  thumbnailBuffer: Buffer;
  width: number;
  height: number;
  sha256: string;
}

/**
 * Generates original preservation + compressed web view + 480px thumbnail + SHA-256 hash for deduplication.
 * Optionally overlays a subtle SVG watermark on compressed/thumbnail variants.
 */
export async function processUploadedImage(
  inputBuffer: Buffer,
  watermarkText?: string | null
): Promise<ProcessedImageVariants> {
  const sha256 = crypto.createHash("sha256").update(inputBuffer).digest("hex");
  const metadata = await sharp(inputBuffer).rotate().metadata();
  const width = metadata.width || 1200;
  const height = metadata.height || 800;

  let compressedPipeline = sharp(inputBuffer)
    .rotate()
    .resize({ width: 1920, height: 1920, fit: "inside", withoutEnlargement: true });

  if (watermarkText) {
    const safeText = watermarkText.replace(/[<>&"']/g, "");
    const svgOverlay = Buffer.from(
      `<svg width="420" height="60" xmlns="http://www.w3.org/2000/svg">
        <text x="20" y="40" font-family="sans-serif" font-size="22" font-weight="700" fill="rgba(255,255,255,0.45)">${safeText}</text>
      </svg>`
    );
    compressedPipeline = compressedPipeline.composite([{ input: svgOverlay, gravity: "southeast" }]);
  }

  const compressedBuffer = await compressedPipeline.jpeg({ quality: 84, mozjpeg: true }).toBuffer();

  const thumbnailBuffer = await sharp(inputBuffer)
    .rotate()
    .resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 78 })
    .toBuffer();

  return {
    originalBuffer: inputBuffer,
    compressedBuffer,
    thumbnailBuffer,
    width,
    height,
    sha256,
  };
}
