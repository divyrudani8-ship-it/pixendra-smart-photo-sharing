"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Camera, Globe, Instagram, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";

export default function PhotographerPortfolioPage() {
  const params = useParams<{ slug: string }>();
  const [data, setData] = useState<{
    studio: {
      studio_name: string;
      tagline: string | null;
      specialty: string;
      years_experience: number;
      verification_status: string;
      logoUrl: string | null;
      contact_email: string | null;
      contact_phone: string | null;
      website_url: string | null;
      instagram_handle: string | null;
      address: string | null;
      portfolio_categories: string[];
      services: Array<{ title: string; price: string; description: string }>;
    };
    publicEvents: Array<{ id: string; title: string; event_date: string; location: string | null }>;
    showcasePhotos: Array<{ id: string; originalFilename: string; thumbnailUrl: string; signedUrl: string }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/portfolio/${params.slug}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setError("Photographer portfolio not found"));
  }, [params.slug]);

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center p-8 text-sm text-slate-500">
        {error || "Loading portfolio..."}
      </div>
    );
  }

  const { studio, publicEvents, showcasePhotos } = data;

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="border-b border-slate-100 px-4 py-10 dark:border-zinc-800 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            {studio.logoUrl ? (
              <img src={studio.logoUrl} alt={studio.studio_name} className="h-16 w-16 rounded-2xl object-cover border" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-900 text-white dark:bg-blue-600">
                <Camera className="h-7 w-7" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-serif text-3xl font-bold">{studio.studio_name}</h1>
                {studio.verification_status === "verified" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5" /> Verified Studio
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
                {studio.tagline || studio.specialty} • {studio.years_experience}+ yrs experience
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {studio.portfolio_categories?.map((cat) => (
                  <span key={cat} className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-medium dark:bg-zinc-800">
                    {cat}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1 text-xs text-slate-600 dark:text-zinc-400">
            {studio.contact_email && <div className="flex items-center gap-2"><Mail className="h-3.5 w-3.5" /> {studio.contact_email}</div>}
            {studio.contact_phone && <div className="flex items-center gap-2"><Phone className="h-3.5 w-3.5" /> {studio.contact_phone}</div>}
            {studio.address && <div className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5" /> {studio.address}</div>}
            {studio.instagram_handle && <div className="flex items-center gap-2"><Instagram className="h-3.5 w-3.5" /> {studio.instagram_handle}</div>}
            {studio.website_url && <div className="flex items-center gap-2"><Globe className="h-3.5 w-3.5" /> {studio.website_url}</div>}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-4 py-10 sm:px-8">
        {/* Services & Pricing */}
        {studio.services && studio.services.length > 0 && (
          <section>
            <h2 className="mb-4 text-xl font-bold">Photography Services & Packages</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {studio.services.map((svc, idx) => (
                <div key={idx} className="rounded-2xl border border-slate-200 p-5 dark:border-zinc-800 dark:bg-zinc-900">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold">{svc.title}</h3>
                    <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                      {svc.price}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-500 dark:text-zinc-400">{svc.description}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Public Events */}
        {publicEvents.length > 0 && (
          <section>
            <h2 className="mb-4 text-xl font-bold">Recent Public Galleries</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {publicEvents.map((ev) => (
                <Link
                  key={ev.id}
                  href={`/events/${ev.id}`}
                  className="rounded-2xl border border-slate-200 p-5 transition hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <p className="text-xs text-slate-500">{ev.event_date?.slice(0, 10)}</p>
                  <h3 className="mt-1 font-bold">{ev.title}</h3>
                  <p className="mt-1 text-xs text-blue-600">Open AI Gallery →</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Showcase Photos */}
        {showcasePhotos.length > 0 && (
          <section>
            <h2 className="mb-4 text-xl font-bold">Portfolio Showcase</h2>
            <div className="masonry-grid">
              {showcasePhotos.map((p) => (
                <div key={p.id} className="masonry-item overflow-hidden rounded-2xl border border-slate-200 dark:border-zinc-800">
                  <img src={p.thumbnailUrl} alt={p.originalFilename} className="w-full object-cover" />
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
