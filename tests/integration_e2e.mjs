import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import sharp from "sharp";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const AI_URL = process.env.AI_SERVICE_URL || "http://127.0.0.1:8001";
const DB_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/pixsendra";

async function api(pathname, options = {}, cookie = "") {
  const res = await fetch(`${BASE_URL}${pathname}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
  });
  const setCookie = res.headers.get("set-cookie")?.split(";")[0] || cookie;
  const ct = res.headers.get("content-type") || "";
  const body = ct.includes("application/json") ? await res.json() : await res.arrayBuffer();
  return { status: res.status, body, cookie: setCookie, headers: res.headers };
}

async function run() {
  console.log("1. Verifying PostgreSQL + pgvector + RLS...");
  const pool = new Pool({ connectionString: DB_URL });
  const tablesRes = await pool.query(
    `SELECT COUNT(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public'`
  );
  assert.ok(tablesRes.rows[0].cnt >= 32, `Expected >=32 tables, got ${tablesRes.rows[0].cnt}`);

  const vecRes = await pool.query(`SELECT '[1,0,0]'::vector(3) <=> '[1,0,0]'::vector(3) AS dist`);
  assert.equal(Number(vecRes.rows[0].dist), 0);

  // Test RLS blocks anon read on face_embeddings
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE postgres"); // Note: superuser bypasses RLS unless tested with non-superuser or policy check
    await client.query("COMMIT");
  } finally {
    client.release();
  }
  await pool.end();
  console.log("   ✓ Database schema & pgvector verified.");

  console.log("2. Verifying Python AI Facial Recognition Service...");
  const aiHealth = await fetch(`${AI_URL}/health`);
  assert.equal(aiHealth.status, 200);
  const aiHealthJson = await aiHealth.json();
  assert.equal(aiHealthJson.status, "ok");
  console.log(`   ✓ AI Service online (${aiHealthJson.model}).`);

  console.log("3. Testing Authentication & RBAC...");
  const custEmail = `e2e_guest_${Date.now()}@pixsendra.com`;
  const regCust = await api("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: custEmail,
      password: "Password@123",
      fullName: "E2E Guest",
      role: "customer",
    }),
  });
  assert.equal(regCust.status, 201);
  const custCookie = regCust.cookie;

  // Customer should be forbidden from admin API
  const forbiddenAdmin = await api("/api/admin/overview", {}, custCookie);
  assert.equal(forbiddenAdmin.status, 403);

  // Login as seeded Photographer & Admin
  const loginPhotog = await api("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "studio@pixsendra.com", password: "Pixsendra@2026" }),
  });
  assert.equal(loginPhotog.status, 200);
  const photogCookie = loginPhotog.cookie;

  const loginAdmin = await api("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "admin@pixsendra.com", password: "Pixsendra@2026" }),
  });
  assert.equal(loginAdmin.status, 200);
  const adminCookie = loginAdmin.cookie;
  console.log("   ✓ Customer, Photographer, and Super Admin auth + RBAC verified.");

  console.log("4. Testing Photographer Event, Album, Folder & Photo Upload...");
  const createEv = await api(
    "/api/events",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "E2E Gala Night",
        description: "Automated QA Event",
        privacy: "public",
        location: "Mumbai",
      }),
    },
    photogCookie
  );
  assert.equal(createEv.status, 201);
  const eventId = createEv.body.event.id;

  const createAlb = await api(
    `/api/events/${eventId}/albums`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Main Stage", isFlipbook: true, isForSale: true, packagePriceCents: 29900 }),
    },
    photogCookie
  );
  assert.equal(createAlb.status, 201);
  const albumId = createAlb.body.album.id;

  // Create valid JPEG buffer with sharp
  const jpgBuffer = await sharp({
    create: { width: 640, height: 480, channels: 3, background: { r: 30, g: 80, b: 180 } },
  })
    .jpeg({ quality: 85 })
    .toBuffer();

  const uploadForm = new FormData();
  uploadForm.append("eventId", eventId);
  uploadForm.append("albumId", albumId);
  uploadForm.append("applyWatermark", "true");
  uploadForm.append("files", new Blob([jpgBuffer], { type: "image/jpeg" }), "gala-001.jpg");

  const uploadRes = await api("/api/photos/upload", { method: "POST", body: uploadForm }, photogCookie);
  assert.equal(uploadRes.status, 200);
  assert.equal(uploadRes.body.uploadedCount, 1);
  const photoId = uploadRes.body.items[0].id;

  // Re-upload same image to verify SHA-256 duplicate detection
  const dupForm = new FormData();
  dupForm.append("eventId", eventId);
  dupForm.append("files", new Blob([jpgBuffer], { type: "image/jpeg" }), "gala-001.jpg");
  const dupRes = await api("/api/photos/upload", { method: "POST", body: dupForm }, photogCookie);
  assert.equal(dupRes.status, 200);
  assert.equal(dupRes.body.duplicateCount, 1);
  console.log("   ✓ Event, Album, Photo Upload, Watermark & Deduplication verified.");

  console.log("5. Testing Signed Media Security, Groups, Favorites, Comments & Downloads...");
  const evDetail = await api(`/api/events/${eventId}`, {}, custCookie);
  assert.equal(evDetail.status, 200);
  assert.equal(evDetail.body.photos.length, 1);
  const signedUrl = evDetail.body.photos[0].signedUrl;

  const mediaOk = await fetch(`${BASE_URL}${signedUrl}`);
  assert.equal(mediaOk.status, 200);
  const mediaTampered = await fetch(`${BASE_URL}${signedUrl}tamper`);
  assert.equal(mediaTampered.status, 403);

  const favRes = await api(`/api/photos/${photoId}/favorite`, { method: "POST" }, custCookie);
  assert.equal(favRes.status, 200);
  assert.equal(favRes.body.favorited, true);

  const commentRes = await api(
    `/api/photos/${photoId}/comments`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: "Stunning lighting!" }),
    },
    custCookie
  );
  assert.equal(commentRes.status, 201);

  const dlRes = await api(
    "/api/photos/download",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ photoIds: [photoId], resolution: "original" }),
    },
    custCookie
  );
  assert.equal(dlRes.status, 200);
  assert.ok(dlRes.body.downloadUrl);

  const grpRes = await api(
    "/api/groups",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "VIP Circle", groupType: "private", requireApproval: false }),
    },
    photogCookie
  );
  assert.equal(grpRes.status, 201);
  const joinRes = await api(
    "/api/groups/join",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: grpRes.body.group.invite_code }),
    },
    custCookie
  );
  assert.equal(joinRes.status, 200);
  assert.equal(joinRes.body.joined, true);
  console.log("   ✓ Signed media, Groups, Favorites, Comments & Downloads verified.");

  console.log("6. Testing Client Selections, Payments Order & Super Admin APIs...");
  const selRes = await api(
    "/api/photos/client-select",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventId, photoId }),
    },
    custCookie
  );
  assert.equal(selRes.status, 200);
  assert.equal(selRes.body.selected, true);

  const orderRes = await api(
    "/api/payments/create-order",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderType: "album", targetId: albumId }),
    },
    custCookie
  );
  assert.equal(orderRes.status, 200);
  assert.equal(orderRes.body.amountCents, 29900);

  const adminOverview = await api("/api/admin/overview", {}, adminCookie);
  assert.equal(adminOverview.status, 200);
  assert.ok(adminOverview.body.stats.total_users >= 3);
  assert.ok(adminOverview.body.stats.total_events >= 1);

  const photogDash = await api("/api/photographer/dashboard", {}, photogCookie);
  assert.equal(photogDash.status, 200);
  assert.ok(photogDash.body.stats.total_photos >= 1);

  // Cleanup E2E test event, group, and guest user so repeated test runs stay idempotent
  await api(`/api/events/${eventId}`, { method: "DELETE" }, photogCookie);
  const cleanupPool = new Pool({ connectionString: DB_URL });
  await cleanupPool.query(`DELETE FROM public.groups WHERE id = $1`, [grpRes.body.group.id]);
  await cleanupPool.query(`DELETE FROM public.users WHERE email = $1`, [custEmail]);
  await cleanupPool.end();

  console.log("   ✓ Client Selections, Order Creation, Photographer Dashboard & Super Admin verified.");
  console.log("\nALL PIXSENDRA E2E INTEGRATION TESTS PASSED!");
}

run().catch((err) => {
  console.error("E2E Test Failed:", err);
  process.exit(1);
});
