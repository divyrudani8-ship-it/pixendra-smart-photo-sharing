# PIXSENDRA Production Deployment Guide

## 1. Database (Supabase or Managed PostgreSQL + pgvector)
1. Provision a PostgreSQL 16+ database (e.g., Supabase) with `pgcrypto` and `vector` (`pgvector`) extensions enabled.
2. Run all sequential SQL migrations in `database/migrations/001_*.sql` through `005_*.sql` (`npm run db:migrate`).
3. Run `database/seed.sql` to populate default subscription plans, gallery themes, and platform settings.

## 2. AI Facial Recognition Microservice (`ai-service/`)
Deploy the Python FastAPI service on Cloud Run, Fly.io, Railway, or ECS with at least 1 GB RAM:
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn app.main:app --host 0.0.0.0 --port 8001`
- Environment variables:
  - `DATABASE_URL` (pointing to your production PostgreSQL + pgvector instance)
  - `AI_SERVICE_API_KEY` (matching the Next.js app's `AI_SERVICE_API_KEY`)
  - `AI_DEFAULT_SIMILARITY_THRESHOLD=0.363`

## 3. Private Cloud Storage
Set `STORAGE_PROVIDER` to `supabase` or `s3`:
- **Supabase Storage**: Create a **private** bucket named `pixsendra-private` and set `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
- **Amazon S3 / Cloudflare R2**: Create a private bucket with public access blocked, and set `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.

## 4. Next.js Web Application & API (Vercel / Node Server)
1. Configure all variables from `.env.example` in your hosting provider.
2. Ensure `JWT_SECRET` and `SIGNED_URL_SECRET` are strong 32+ byte random secrets.
3. Configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `NEXT_PUBLIC_RAZORPAY_KEY_ID` for live/test checkout.
4. Build & run: `npm run build && npm run start`.
