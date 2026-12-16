import assert from "node:assert/strict";
import { Pool } from "pg";
import sharp from "sharp";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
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
  const body = ct.includes("application/json") ? await res.json() : await res.text();
  return { status: res.status, body, cookie: setCookie };
}

async function makeUniqueJpeg(r, g, b) {
  return sharp({
    create: { width: 220, height: 180, channels: 3, background: { r, g, b } },
  })
    .jpeg({ quality: 85 })
    .toBuffer();
}

async function run() {
  const pool = new Pool({ connectionString: DB_URL });
  const email = `quota_photog_${Date.now()}@pixsendra.com`;

  try {
    // Register a fresh photographer for isolated quota testing
    const reg = await api("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password: "Password@123",
        fullName: "Quota Tester",
        role: "photographer",
        studioName: "Quota Test Studio",
      }),
    });
    assert.equal(reg.status, 201);
    const cookie = reg.cookie;
    const userId = reg.body.user.userId;
    const photographerId = reg.body.user.photographerId;

    // Create a custom test plan with strict limits: 1 max event, 2 monthly uploads, 20 KB storage
    const planRes = await pool.query(
      `INSERT INTO public.subscription_plans (
         slug, name, description, price_monthly_cents, price_yearly_cents,
         storage_limit_bytes, monthly_upload_limit, max_events, is_active
       ) VALUES ($1, 'Test Micro Plan', 'QA plan', 0, 0, 20480, 2, 1, TRUE)
       RETURNING id`,
      [`test-micro-${Date.now()}`]
    );
    const planId = planRes.rows[0].id;

    await pool.query(`UPDATE public.subscriptions SET status = 'cancelled' WHERE user_id = $1`, [userId]);
    await pool.query(
      `INSERT INTO public.subscriptions (user_id, plan_id, status, billing_cycle) VALUES ($1, $2, 'active', 'monthly')`,
      [userId, planId]
    );
    await pool.query(`UPDATE public.photographers SET storage_limit_bytes = 20480 WHERE id = $1`, [photographerId]);

    // Rule 5: Max events check (1st succeeds -> 201, 2nd fails -> 402)
    console.log("Testing Rule 5: Max events limit on event creation...");
    const ev1 = await api(
      "/api/events",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Quota Event 1", privacy: "public" }),
      },
      cookie
    );
    assert.equal(ev1.status, 201);
    const eventId = ev1.body.event.id;

    const ev2 = await api(
      "/api/events",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Quota Event 2", privacy: "public" }),
      },
      cookie
    );
    assert.equal(ev2.status, 402);
    assert.match(ev2.body.error, /Event limit/i);
    console.log("   ✓ Rule 5 passed (402 on exceeding max_events).");

    // Rule 4: Reject > 50 files in a single multipart request
    console.log("Testing Rule 4: Max 50 files per multipart request...");
    const smallBuf = await makeUniqueJpeg(10, 20, 30);
    const batch51 = new FormData();
    batch51.append("eventId", eventId);
    for (let i = 0; i < 51; i++) {
      batch51.append("files", new Blob([smallBuf], { type: "image/jpeg" }), `img-${i}.jpg`);
    }
    const res51 = await api("/api/photos/upload", { method: "POST", body: batch51 }, cookie);
    assert.equal(res51.status, 400);
    assert.match(res51.body.error, /50 files/i);
    console.log("   ✓ Rule 4 passed (400 on 51 files).");

    // Rule 1: Reject files > 50 MB with HTTP 413
    console.log("Testing Rule 1: Reject >50 MB file with HTTP 413...");
    const oversizedBuf = Buffer.alloc(51 * 1024 * 1024, 1);
    const bigForm = new FormData();
    bigForm.append("eventId", eventId);
    bigForm.append("files", new Blob([oversizedBuf], { type: "image/jpeg" }), "huge.jpg");
    const resBig = await api("/api/photos/upload", { method: "POST", body: bigForm }, cookie);
    assert.equal(resBig.status, 413);
    assert.match(resBig.body.error, /50 MB/i);
    console.log("   ✓ Rule 1 passed (413 on >50 MB file).");

    // Rule 2: Storage quota exceeded (HTTP 402)
    console.log("Testing Rule 2: Storage limit exceeded returns HTTP 402...");
    await pool.query(`UPDATE public.photographers SET storage_limit_bytes = 500 WHERE id = $1`, [photographerId]);
    const tinyLimitForm = new FormData();
    tinyLimitForm.append("eventId", eventId);
    tinyLimitForm.append("files", new Blob([smallBuf], { type: "image/jpeg" }), "too-big-for-plan.jpg");
    const resStorage402 = await api("/api/photos/upload", { method: "POST", body: tinyLimitForm }, cookie);
    assert.equal(resStorage402.status, 402);
    assert.match(resStorage402.body.error, /Storage quota exceeded/i);
    console.log("   ✓ Rule 2 passed (402 on storage_used_bytes + file size > storage_limit_bytes).");

    // Restore storage limit to 500 KB, keep monthly_upload_limit = 2, test Rule 3 + Rule 6 + Rule 7 + Concurrency!
    await pool.query(`UPDATE public.photographers SET storage_limit_bytes = 524288 WHERE id = $1`, [photographerId]);

    // Concurrency & Rule 3 test:
    // monthly_upload_limit is 2. Upload 1st photo first -> 1 remaining.
    const img1 = await makeUniqueJpeg(40, 120, 200);
    const form1 = new FormData();
    form1.append("eventId", eventId);
    form1.append("files", new Blob([img1], { type: "image/jpeg" }), "p1.jpg");
    const up1 = await api("/api/photos/upload", { method: "POST", body: form1 }, cookie);
    assert.equal(up1.status, 200);
    const photo1Id = up1.body.items[0].id;

    // Now 1 monthly slot remains. Fire TWO parallel uploads simultaneously!
    console.log("Testing Rule 3 & Transaction Concurrency Lock (2 parallel uploads for 1 remaining slot)...");
    const img2 = await makeUniqueJpeg(200, 50, 90);
    const img3 = await makeUniqueJpeg(90, 200, 50);
    const form2 = new FormData();
    form2.append("eventId", eventId);
    form2.append("files", new Blob([img2], { type: "image/jpeg" }), "p2.jpg");
    const form3 = new FormData();
    form3.append("eventId", eventId);
    form3.append("files", new Blob([img3], { type: "image/jpeg" }), "p3.jpg");

    const [p2Res, p3Res] = await Promise.all([
      api("/api/photos/upload", { method: "POST", body: form2 }, cookie),
      api("/api/photos/upload", { method: "POST", body: form3 }, cookie),
    ]);
    const statuses = [p2Res.status, p3Res.status].sort();
    assert.deepEqual(statuses, [200, 402], `Expected exactly one 200 and one 402, got ${statuses}`);
    const rejected = p2Res.status === 402 ? p2Res : p3Res;
    assert.match(rejected.body.error, /Monthly upload limit/i);
    console.log("   ✓ Rule 3 & concurrency lock passed (exactly one 200, one 402).");

    // Rule 7: Dashboard usage meter
    console.log("Testing Rule 7: Photographer dashboard usage meter...");
    const dash = await api("/api/photographer/dashboard", {}, cookie);
    assert.equal(dash.status, 200);
    assert.equal(dash.body.usage.monthlyUploadsUsed, 2);
    assert.equal(dash.body.usage.monthlyUploadLimit, 2);
    assert.equal(dash.body.usage.eventsUsed, 1);
    assert.equal(dash.body.usage.maxEvents, 1);
    assert.ok(dash.body.usage.storageUsedBytes > 0);
    console.log("   ✓ Rule 7 passed (dashboard returns live usage meters).");

    // Rule 6: Delete photo & delete event decrement storage_used_bytes
    console.log("Testing Rule 6: Storage decrement on photo delete & event delete...");
    const beforeDel = dash.body.usage.storageUsedBytes;
    const delPhoto = await api(`/api/photos/${photo1Id}`, { method: "DELETE" }, cookie);
    assert.equal(delPhoto.status, 200);
    assert.ok(delPhoto.body.freedBytes > 0);

    const midDash = await api("/api/photographer/dashboard", {}, cookie);
    assert.equal(midDash.body.usage.storageUsedBytes, beforeDel - delPhoto.body.freedBytes);

    const delEv = await api(`/api/events/${eventId}`, { method: "DELETE" }, cookie);
    assert.equal(delEv.status, 200);

    const afterEvDash = await api("/api/photographer/dashboard", {}, cookie);
    assert.equal(afterEvDash.body.usage.storageUsedBytes, 0);
    console.log("   ✓ Rule 6 passed (storage_used_bytes reclaimed on photo & event delete).");

    // Cleanup test photographer and test plan
    await pool.query(`DELETE FROM public.users WHERE id = $1`, [userId]);
    await pool.query(`DELETE FROM public.subscription_plans WHERE id = $1`, [planId]);

    console.log("\nALL 7 QUOTA & CONCURRENCY TESTS PASSED!");
  } finally {
    await pool.end();
  }
}

run().catch((err) => {
  console.error("Quota Test Failed:", err);
  process.exit(1);
});
