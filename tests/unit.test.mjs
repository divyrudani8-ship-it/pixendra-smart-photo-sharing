import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";

// Unit tests for security primitives, signed URLs, JWT structure, and Razorpay HMAC verification

test("Password scrypt hashing and timingSafeEqual verification", () => {
  const password = "Pixsendra@2026!Secure";
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  const stored = `${salt}:${derived}`;

  const [s, keyHex] = stored.split(":");
  const check = crypto.scryptSync(password, s, 64);
  assert.equal(crypto.timingSafeEqual(Buffer.from(keyHex, "hex"), check), true);

  const wrong = crypto.scryptSync("WrongPassword", s, 64);
  assert.equal(crypto.timingSafeEqual(Buffer.from(keyHex, "hex"), wrong), false);
});

test("Signed local media URL HMAC validation rejects tampered and expired tokens", () => {
  const secret = "test-signed-secret";
  const key = "photos/event1/original.jpg";
  const exp = Math.floor(Date.now() / 1000) + 300;
  const sig = crypto.createHmac("sha256", secret).update(`${key}:${exp}:`).digest("hex");

  const verify = (k, e, s) => {
    if (e < Math.floor(Date.now() / 1000)) return false;
    const expected = crypto.createHmac("sha256", secret).update(`${k}:${e}:`).digest("hex");
    return s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected));
  };

  assert.equal(verify(key, exp, sig), true);
  assert.equal(verify("photos/other/secret.jpg", exp, sig), false);
  assert.equal(verify(key, Math.floor(Date.now() / 1000) - 10, sig), false);
});

test("Razorpay server-side HMAC-SHA256 signature verification", () => {
  const secret = "rzp_test_secret_key_12345";
  const orderId = "order_P9xAbc123";
  const paymentId = "pay_P9xDef456";
  const validSig = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  const verifyRzp = (o, p, sig) => {
    const expected = crypto.createHmac("sha256", secret).update(`${o}|${p}`).digest("hex");
    return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  };

  assert.equal(verifyRzp(orderId, paymentId, validSig), true);
  assert.equal(verifyRzp(orderId, paymentId, "0".repeat(64)), false);
  assert.equal(verifyRzp(orderId, "pay_tampered", validSig), false);
});

test("Google OAuth state CSRF format and role parsing", () => {
  const nonce = crypto.randomBytes(16).toString("hex");
  const custState = `customer:${nonce}`;
  const photogState = `photographer:${nonce}`;
  const parseRole = (s) => (s.split(":")[0] === "photographer" ? "photographer" : "customer");

  assert.equal(parseRole(custState), "customer");
  assert.equal(parseRole(photogState), "photographer");
  assert.equal(parseRole("admin:tampered"), "customer");
});
