import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Lock,
  QrCode,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { dbQuery } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  let publicEvents: Array<{
    id: string;
    title: string;
    event_date: string;
    location: string | null;
    studio_name: string | null;
    studio_slug: string | null;
    photo_count: number;
  }> = [];

  try {
    const res = await dbQuery<{
      id: string;
      title: string;
      event_date: string;
      location: string | null;
      studio_name: string | null;
      studio_slug: string | null;
      photo_count: number;
    }>(
      `SELECT e.id, e.title, e.event_date::text, e.location, bp.studio_name, ph.studio_slug,
              (SELECT COUNT(*)::int FROM public.photos p WHERE p.event_id = e.id AND p.status = 'active') AS photo_count
       FROM public.events e
       JOIN public.photographers ph ON ph.id = e.photographer_id
       LEFT JOIN public.business_profiles bp ON bp.photographer_id = ph.id
       WHERE e.privacy = 'public' AND e.status = 'active'
       ORDER BY e.event_date DESC
       LIMIT 3`,
      [],
      { role: "service_role" }
    );
    publicEvents = res.rows;
  } catch {
    publicEvents = [];
  }

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-blue-600">
              <Camera className="h-4 w-4" />
            </span>
            <span className="text-lg font-extrabold tracking-tight">PIXSENDRA</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-7xl px-4 pb-16 pt-16 sm:px-8 lg:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300">
            <Sparkles className="h-3.5 w-3.5" /> AI Facial Recognition + Private Event Galleries
          </div>
          <h1 className="font-serif text-4xl font-bold tracking-tight text-slate-900 sm:text-6xl dark:text-white">
            Find Every Moment You Appear In, Instantly.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg dark:text-zinc-400">
            PIXSENDRA connects photographers, event guests, and private circles with real-time 128-D AI
            facial matching, QR-instant albums, digital flipbooks, and encrypted private media vaults.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/register?role=customer"
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
            >
              <ScanFace className="h-4 w-4" /> Find My Photos via Selfie
            </Link>
            <Link
              href="/register?role=photographer"
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <Camera className="h-4 w-4" /> Launch Photographer Studio
            </Link>
          </div>
        </div>

        {/* Feature Grid */}
        <div className="mt-20 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: ScanFace,
              title: "YuNet + SFace + pgvector",
              desc: "Multi-face detection & 128-D embeddings indexed in PostgreSQL pgvector with explicit biometric consent.",
            },
            {
              icon: QrCode,
              title: "QR & Link Event Sharing",
              desc: "Guests scan a single QR code to unlock private events, request group access, or run selfie search.",
            },
            {
              icon: BookOpen,
              title: "Digital Flipbooks & Selling",
              desc: "Deliver interactive two-page flipbooks, client proofing exports, and Razorpay photo purchases.",
            },
            {
              icon: Lock,
              title: "Private Signed Storage",
              desc: "Originals & thumbnails stay in private vaults with HMAC-signed expiring URLs and PostgreSQL RLS.",
            },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-900 dark:bg-zinc-800 dark:text-blue-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-zinc-400">{f.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Live Public Events Showcase */}
        <div className="mt-20">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Featured Public Events</h2>
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                Explore live galleries powered by Pixsendra Studios.
              </p>
            </div>
            <Link
              href="/login"
              className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:underline"
            >
              Sign in for private events <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {publicEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                    <span>{ev.event_date}</span>
                    <span>{ev.photo_count} photos</span>
                  </div>
                  <h3 className="mt-2 text-lg font-bold">{ev.title}</h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                    {ev.location || "Live Gallery"} {ev.studio_name ? `• ${ev.studio_name}` : ""}
                  </p>
                </div>
                <div className="mt-5 flex items-center gap-2">
                  <Link
                    href={`/events/${ev.id}`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
                  >
                    Open Gallery <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  {ev.studio_slug && (
                    <Link
                      href={`/portfolio/${ev.studio_slug}`}
                      className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      Studio
                    </Link>
                  )}
                </div>
              </div>
            ))}
            {publicEvents.length === 0 && (
              <div className="col-span-3 rounded-3xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                Create your first public event in the Photographer Studio to feature it here.
              </div>
            )}
          </div>
        </div>

        {/* Platform Pillars */}
        <div className="mt-20 grid grid-cols-1 gap-6 rounded-3xl border border-slate-200 bg-slate-50 p-8 dark:border-zinc-800 dark:bg-zinc-900/60 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2 font-bold">
              <Users className="h-4 w-4 text-blue-600" /> Customer & Guest App
            </div>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-zinc-400">
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Primary & secondary face profiles</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Close Friends & Anonymous viewing</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Bulk ZIP & single original downloads</li>
            </ul>
          </div>
          <div>
            <div className="flex items-center gap-2 font-bold">
              <Camera className="h-4 w-4 text-blue-600" /> Photographer Studio
            </div>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-zinc-400">
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Bulk/folder drag-and-drop uploads</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Client proofing & filename exports</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> White-label portfolio & watermarks</li>
            </ul>
          </div>
          <div>
            <div className="flex items-center gap-2 font-bold">
              <ShieldCheck className="h-4 w-4 text-blue-600" /> Privacy &amp; Biometric Security
            </div>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-zinc-400">
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Explicit consent &amp; 1-click face deletion</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Private vault with signed expiring URLs</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Razorpay server-verified photo orders</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
