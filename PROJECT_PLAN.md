# PIXSENDRA — Master Project Plan & Architecture

> **Platform**: PIXSENDRA — AI-Powered Event Photography & Photo-Sharing Platform (Kwikpic-inspired)  
> **Location**: `/Users/divyrudani/.gemini/antigravity/scratch/pixsendra`  
> **Architecture**: Full-Stack Modular Monorepo (Next.js App Router + Node.js REST API + PostgreSQL/Supabase + pgvector + Python FastAPI AI Microservice + S3/Supabase/Local Private Storage + Razorpay Payments)

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
  User["Customer / Photographer / Admin Browser"] --> NextApp["Next.js 15 App Router (React + TypeScript + Tailwind CSS)"]
  NextApp -->|"REST APIs / Auth / RBAC"| NextAPI["Next.js Backend API (/api/*)"]
  NextAPI -->|"SQL + pgvector + RLS"| Postgres["PostgreSQL 16 + pgvector (Supabase compatible)"]
  NextAPI -->|"Signed URLs / Private Objects"| Storage["Storage Adapter (Supabase Storage / S3 / Private Local Vault)"]
  NextAPI -->|"Face Detection & Embeddings"| AIService["Python FastAPI AI Service (YuNet + SFace / FaceNet)"]
  AIService -->|"Read/Write Vector Embeddings"| Postgres
  NextAPI -->|"Orders & HMAC Verification"| Razorpay["Razorpay Payment Gateway"]
  NextAPI -->|"In-App & Web Push"| Notify["Notification & Background Job Worker"]
```

---

## 2. Monorepo Directory Structure

```text
pixsendra/
├── PROJECT_PLAN.md                 # Development phases, architecture, and status
├── README.md                       # Setup, architecture, deployment & testing guide
├── .env.example                    # Environment variable template (no secrets)
├── package.json                    # Root Next.js + TypeScript + API application
├── next.config.ts
├── tsconfig.json
├── tailwind.config.ts
├── src/
│   ├── app/                        # Next.js App Router pages & API routes
│   │   ├── (public)/               # Landing, login, register, reset-password, portfolio/[slug], join/[code]
│   │   ├── (customer)/             # /home, /groups, /my-photos, /selfie-search, /favorites, /notifications, /profile
│   │   ├── (photographer)/         # /studio/dashboard, /events, /albums, /upload, /clients, /galleries, /branding, /analytics, /settings
│   │   ├── (admin)/                # /admin/dashboard, /users, /photographers, /events, /albums, /subscriptions, /payments, /storage, /reports, /settings
│   │   └── api/                    # Complete REST APIs (auth, groups, events, albums, photos, ai, payments, admin, notifications, etc.)
│   ├── components/                 # Reusable UI components (Navigation shells, Masonry/Grid galleries, Lightbox, Flipbook, Modals)
│   ├── lib/
│   │   ├── db/                     # PostgreSQL pool, Supabase client wrapper, query helpers, RLS session context
│   │   ├── auth/                   # Password hashing (scrypt/argon2), JWT sessions, RBAC, rate limiter
│   │   ├── storage/                # Private storage adapter (Supabase Storage / S3 / Local encrypted vault + signed URLs)
│   │   ├── ai/                     # Client bridge to Python AI Facial Recognition service
│   │   ├── payments/               # Razorpay order creation & HMAC SHA256 server-side verification
│   │   ├── notifications/          # In-app notifications & Web Push dispatcher
│   │   ├── jobs/                   # Async background job queue (photo thumbnails, compression, AI embedding extraction)
│   │   └── validation/             # Zod schemas & security helpers
│   └── types/                      # Shared TypeScript interfaces
├── ai-service/                     # Python FastAPI AI Facial Recognition Microservice
│   ├── app/
│   │   ├── main.py                 # FastAPI server (/health, /detect-and-embed, /match-selfie, /process-photo)
│   │   ├── detector.py             # Real face detection (OpenCV YuNet / Haar fallback + alignment)
│   │   ├── embedder.py             # Real 128-D facial embedding generation (SFace ONNX / perceptual fallback guard)
│   │   ├── matcher.py              # Cosine similarity matching & pgvector integration
│   │   └── models/                 # Downloaded Apache-2.0/MIT ONNX face detection & recognition models
│   ├── requirements.txt
│   └── tests/
├── database/
│   ├── migrations/                 # Sequential PostgreSQL + pgvector + RLS migrations
│   │   ├── 001_extensions_and_core.sql
│   │   ├── 002_events_groups_media.sql
│   │   ├── 003_ai_biometrics_pgvector.sql
│   │   ├── 004_engagement_monetization_admin.sql
│   │   └── 005_rls_policies.sql
│   └── seed.sql                    # Development seed data (plans, templates, sample accounts)
├── docs/
│   ├── DEPLOYMENT.md               # Production deployment guide (Vercel + Supabase + Cloud Run/Fly AI)
│   └── TESTING.md                  # QA checklist & automated test documentation
└── tests/                          # Unit, integration, and API tests
```

---

## 3. Database Architecture (32 Normalized Tables + pgvector + RLS)

1. `users` — Core identity (email, phone, password_hash, role: `customer | photographer | admin`, status, email/phone verified flags)
2. `user_profiles` — Display name, avatar_key, bio, biometric_consent, biometric_consent_at, push_subscription, settings JSONB
3. `face_profiles` — Multiple face profiles per user (`is_primary`, label e.g. "Self", "Spouse", "Child", consent flag, selfie_storage_key)
4. `photographers` — Photographer account status, verification_status, specialty, studio_slug
5. `business_profiles` — Studio name, logo_key, contact_email, contact_phone, website, portfolio_config, white_label_domain
6. `teams` — Studio teams owned by a photographer
7. `team_members` — Multi-login staff members with role permissions (`owner`, `editor`, `uploader`, `viewer`)
8. `events` — Event metadata, date, location, privacy (`public | private | invite_only`), unique_slug, qr_token, watermark_id, theme_id
9. `groups` — Customer/event groups (`personal | public | private`), invite_code, qr_token, close_friends_enabled, anonymous_viewing
10. `group_members` — Membership, role, access_level (`full | partial`), is_close_friend, is_blocked, joined_at
11. `albums` — Albums inside events/groups, custom cover_key, is_flipbook, price_cents, sort_order
12. `folders` — Hierarchical folders within events/albums (supports auto-detected & manual folder trees)
13. `photos` — Private storage keys (original_key, compressed_key, thumb_key), dimensions, sha256_hash (dedup), price_cents, ai_status, view_count, download_count
14. `videos` — Private storage keys for event videos, duration, thumbnail_key, size_bytes
15. `face_embeddings` — **Private biometric table**: `vector(128)` pgvector embedding, bounding_box JSONB, detection_confidence, linked to `face_profile_id` OR `photo_id` (never exposed in public APIs)
16. `photo_face_mappings` — Maps detected face instance in `photos` to its `face_embeddings` row
17. `photo_matches` — Matched `(photo_id, face_profile_id, user_id)` with `similarity_score`, `status` (`matched | reported_incorrect | dismissed`)
18. `favorites` — User/client favorited photos
19. `comments` — Comments on photos/albums with moderation status
20. `invitations` — Email/phone/link/QR invitations to groups, events, or client galleries
21. `access_requests` — Pending/approved/rejected requests to join private groups or events
22. `downloads` — Audit trail of single & bulk downloads (for analytics & billing)
23. `notifications` — In-app & push notification queue (`match`, `event_invite`, `group_invite`, `new_album`, `access_request`, `upload_done`, `download`, `payment`, `subscription`)
24. `subscription_plans` — Free & Premium plans with storage_limit_bytes, upload_limit, features JSONB, price_monthly_cents
25. `subscriptions` — Active/expired photographer subscriptions linked to plans
26. `payments` — Razorpay `order_id`, `payment_id`, `signature`, verified boolean, amount_cents, currency, status, invoice_number
27. `orders` — Client photo/album/package purchases & subscription orders
28. `watermarks` — Studio watermarks (text/logo, opacity, position)
29. `gallery_templates` — Reusable gallery themes (colors, fonts, layout mode, cover style)
30. `client_selections` — Client photo proofing / album selection lists + exportable filename manifests
31. `analytics` — Time-series/event engagement metrics (impressions, downloads, registrations)
32. `audit_logs` — Security & compliance trail (auth, biometric consent/deletion, admin actions, payments)

---

## 4. Development Phases & Implementation Status

| Phase | Scope | Status |
| :--- | :--- | :--- |
| **Phase 1** | Workspace Inspection, Architecture & `PROJECT_PLAN.md` | **Completed** |
| **Phase 2** | Environment Setup, PostgreSQL + pgvector + Schema & RLS Migrations | **Completed** |
| **Phase 3** | Python FastAPI AI Facial Recognition Microservice (YuNet + SFace + pgvector) | **Completed** |
| **Phase 4** | Core Backend Infrastructure (Auth, RBAC, Private Storage + Signed URLs, Jobs, Razorpay, Notifications) | **Completed** |
| **Phase 5** | Customer / Guest Application (Auth, Home, Groups, Selfie Search, Galleries, Favorites, Profile) | **Completed** |
| **Phase 6** | Photographer / Business Application (Dashboard, Events, Albums/Folders, Bulk Upload, Clients, Branding, Analytics, Portfolio) | **Completed** |
| **Phase 7** | Super Admin Dashboard (Platform Stats, Users, Photographers, Events, Subscriptions, Payments, Storage, Audit Logs) | **Completed** |
| **Phase 8** | Digital Flipbook Albums, Photo Selling & Razorpay Server-Side Verification | **Completed** |
| **Phase 9** | End-to-End Testing, TypeScript/Lint/Build Verification & Documentation | **Completed** |
