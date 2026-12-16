"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Save, Smartphone } from "lucide-react";
import { AppShell } from "@/components/AppShell";

export default function StudioBrandingPage() {
  const [studioSlug, setStudioSlug] = useState("");
  const [studioName, setStudioName] = useState("");
  const [tagline, setTagline] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [instagramHandle, setInstagramHandle] = useState("");
  const [address, setAddress] = useState("");
  const [whiteLabelDomain, setWhiteLabelDomain] = useState("");
  const [watermarkText, setWatermarkText] = useState("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [mobileAppEnabled, setMobileAppEnabled] = useState(false);
  const [mobileAppName, setMobileAppName] = useState("Studio App");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/photographer/branding")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.businessProfile) {
          const bp = d.businessProfile;
          setStudioSlug(bp.studio_slug || "");
          setStudioName(bp.studio_name || "");
          setTagline(bp.tagline || "");
          setContactEmail(bp.contact_email || "");
          setContactPhone(bp.contact_phone || "");
          setWebsiteUrl(bp.website_url || "");
          setInstagramHandle(bp.instagram_handle || "");
          setAddress(bp.address || "");
          setWhiteLabelDomain(bp.white_label_domain || "");
          setLogoUrl(bp.logoUrl || null);
          setMobileAppEnabled(Boolean(bp.mobile_app_config?.enabled));
          setMobileAppName(bp.mobile_app_config?.appName || bp.studio_name || "Studio App");
        }
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/photographer/branding", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studioName,
        tagline,
        contactEmail,
        contactPhone,
        websiteUrl,
        instagramHandle,
        address,
        whiteLabelDomain,
        newWatermarkText: watermarkText || undefined,
        mobileAppConfig: { enabled: mobileAppEnabled, appName: mobileAppName },
      }),
    });
    if (res.ok) {
      setWatermarkText("");
      setMsg("Studio branding, portfolio, and white-label settings saved!");
    }
  };

  const handleLogoUpload = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const b64 = String(reader.result);
      await fetch("/api/photographer/branding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ logoBase64: b64 }),
      });
      setLogoUrl(b64);
      setMsg("Studio logo updated!");
    };
    reader.readAsDataURL(file);
  };

  return (
    <AppShell
      mode="photographer"
      title="Business Branding & Portfolio"
      subtitle="Customize your studio identity, watermarks, white-label website, and branded mobile app configuration."
      actions={
        studioSlug && (
          <Link
            href={`/portfolio/${studioSlug}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-blue-600"
          >
            View Public Portfolio <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        )
      }
    >
      <form onSubmit={handleSave} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        {msg && <div className="rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-700">{msg}</div>}

        <div className="flex items-center gap-4">
          {logoUrl && <img src={logoUrl} alt="Studio Logo" className="h-16 w-16 rounded-2xl border object-cover" />}
          <label className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-zinc-700">
            Upload Studio Logo
            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleLogoUpload(e.target.files?.[0] || null)} />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold">Studio Name</label>
            <input value={studioName} onChange={(e) => setStudioName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Tagline</label>
            <input value={tagline} onChange={(e) => setTagline(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Contact Email</label>
            <input value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Contact Phone</label>
            <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Website URL</label>
            <input value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Instagram Handle</label>
            <input value={instagramHandle} onChange={(e) => setInstagramHandle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">White-Label Custom Domain</label>
            <input value={whiteLabelDomain} onChange={(e) => setWhiteLabelDomain(e.target.value)} placeholder="gallery.yourstudio.com" className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Add Custom Watermark Text</label>
            <input value={watermarkText} onChange={(e) => setWatermarkText(e.target.value)} placeholder="© Your Studio Name" className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold">Studio Address</label>
          <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
        </div>

        {/* Branded Mobile App Architecture Config */}
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-zinc-800/50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Smartphone className="h-4 w-4 text-blue-600" /> Branded Mobile App (PWA / White-Label Manifest)
            </div>
            <input type="checkbox" checked={mobileAppEnabled} onChange={(e) => setMobileAppEnabled(e.target.checked)} />
          </div>
          <input
            value={mobileAppName}
            onChange={(e) => setMobileAppName(e.target.value)}
            placeholder="Mobile App Display Name"
            className="mt-3 w-full max-w-sm rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
          />
        </div>

        <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white dark:bg-blue-600">
          <Save className="h-4 w-4" /> Save Branding & Portfolio
        </button>
      </form>
    </AppShell>
  );
}
