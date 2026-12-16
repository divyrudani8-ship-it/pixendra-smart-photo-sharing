# PIXSENDRA — AI-Powered Event Photography & Photo-Sharing Platform

**PIXSENDRA** is a full-stack, Kwikpic-inspired AI event photography platform featuring a Customer/Guest App, a Photographer Studio App, a Super Admin Control Center, a PostgreSQL + `pgvector` database with Row Level Security, private signed media storage, Razorpay payment verification, and a Python FastAPI facial recognition microservice (OpenCV YuNet + SFace 128-D embeddings).

---

## Architecture Overview

1. **Web Application & REST API** (`Next.js 15` App Router + React 19 + TypeScript + Tailwind CSS)
   - **Customer / Guest App**: `/home`, `/groups`, `/my-photos`, `/selfie-search`, `/favorites`, `/notifications`, `/profile`
   - **Photographer Studio**: `/studio/dashboard`, `/studio/events`, `/studio/albums`, `/studio/upload`, `/studio/clients`, `/studio/galleries`, `/studio/branding`, `/studio/analytics`, `/studio/settings`, `/portfolio/[slug]`
   - **Super Admin Dashboard**: `/admin/dashboard`, `/admin/users`, `/admin/photographers`, `/admin/events`, `/admin/albums`, `/admin/subscriptions`, `/admin/payments`, `/admin/storage`, `/admin/reports`, `/admin/settings`
2. **Database** (`PostgreSQL 18 + pgvector`)
   - 34 normalized tables covering identities, biometric profiles, studio branding, teams, events, groups, albums, folders, photos, videos, `vector(128)` HNSW face embeddings, monetization, analytics, and audit logs.
   - Row Level Security policies in `database/migrations/005_rls_policies.sql`.
3. **AI Facial Recognition Microservice** (`ai-service/`, Python FastAPI)
   - Uses Apache-2.0 OpenCV Zoo **YuNet** multi-face detector + **SFace** 128-D face recognizer.
   - Stores and queries `vector(128)` embeddings in PostgreSQL `pgvector` using cosine similarity (`<=>`).
   - Biometric embeddings are never exposed to public clients.
4. **Private Storage & Media Delivery** (`src/lib/storage/index.ts`)
   - Supports **Local Encrypted Vault** (`./storage_vault`, served exclusively via HMAC-SHA256 expiring signed URLs at `/api/media/signed`), **Supabase Storage**, and **Amazon S3 / R2**.
   - Automatic original preservation, compressed web preview generation, optional studio watermarks, and 480px thumbnails via `sharp`.
5. **Payments** (`src/lib/payments/razorpay.ts`)
   - Razorpay Order API + server-side HMAC-SHA256 signature verification (`POST /api/payments/verify`).

---

## Local Installation & Running

### Prerequisites
- Node.js 20+ (verified on Node 26.15.0)
- Python 3.9+
- PostgreSQL 16+ with `pgvector` extension (verified on PostgreSQL 18.7 + pgvector 1.0.0)

### 1. Environment Setup
```bash
cp .env.example .env.local
```
Update `DATABASE_URL`, `JWT_SECRET`, and `SIGNED_URL_SECRET` in `.env.local`. Add `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`, Supabase keys, S3 keys, or Google Drive/Dropbox/OneDrive OAuth credentials when enabling external services.

### 2. Database Migration & Seeding
```bash
npm install
npm run db:migrate
npm run db:seed
```
Seeded demo credentials (all use password `Pixsendra@2026`):
- **Customer**: `guest@pixsendra.com`
- **Photographer**: `studio@pixsendra.com`
- **Super Admin**: `admin@pixsendra.com`

### 3. Start the Python AI Microservice
```bash
cd ai-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8001
```
On first startup, the service downloads the official OpenCV Zoo YuNet & SFace ONNX models into `ai-service/models/`.

### 4. Start the Next.js Application
```bash
npm run dev
# Or production mode:
npm run build && npm run start
```
Visit `http://localhost:3000`.

---

## Testing
See [docs/TESTING.md](docs/TESTING.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
```bash
npm run typecheck
npm run lint
npm test
cd ai-service && .venv/bin/python -m pytest -v
```
