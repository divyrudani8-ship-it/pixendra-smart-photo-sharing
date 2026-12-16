# PIXSENDRA Testing & QA Documentation

## Test Suites

### 1. TypeScript & Static Analysis
```bash
npm run typecheck
npm run lint
npm run build
```

### 2. Node Unit Tests (`tests/unit.test.mjs`)
Covers:
- `scrypt` password hashing and `timingSafeEqual` verification
- Signed local storage HMAC-SHA256 validation & expiration enforcement
- Razorpay server-side HMAC-SHA256 payment signature verification

Run:
```bash
npm test
```

### 3. Python AI Microservice Tests (`ai-service/tests/test_face_engine.py`)
Covers:
- OpenCV YuNet + SFace ONNX model initialization
- Invalid image byte rejection
- Blank image 0-face detection
- Cosine similarity mathematics

Run:
```bash
cd ai-service && .venv/bin/python -m pytest -v
```

### 4. Full-Stack End-to-End Integration Suite (`tests/integration_e2e.mjs`)
Runs against live PostgreSQL 18 + pgvector, live Python FastAPI AI service (`:8001`), and live Next.js server (`:3000`):
1. Verifies 34 database tables + `pgvector` `<=>` distance query
2. Verifies AI `/health` endpoint
3. Registers customer & verifies role-based access control (customer receives `403` on `/api/admin/overview`)
4. Logs in as seeded Photographer & Super Admin
5. Creates Event, Album, and uploads JPEG image via `/api/photos/upload` with watermarking
6. Verifies SHA-256 duplicate photo detection
7. Verifies signed URL access (`200`) and tampered URL rejection (`403`)
8. Tests Group creation, invite-code join, Favorites, Comments, Client Selections, Single Download, Payment Order Creation, Photographer Dashboard stats, and Super Admin Overview stats.

Run (with Next.js and AI service running):
```bash
node tests/integration_e2e.mjs
```
