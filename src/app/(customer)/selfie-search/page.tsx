"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ScanFace,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  StopCircle,
  Trash2,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PhotoGalleryGrid, type GalleryPhotoItem } from "@/components/PhotoGalleryGrid";

interface FaceProfile {
  id: string;
  profile_name: string;
  relationship: string;
  is_primary: boolean;
  confidence_threshold: number;
  selfieUrl: string | null;
  has_embedding: boolean;
}

interface FaceAnalysisResult {
  scanId?: string | null;
  analyzed: boolean;
  facesDetected: number;
  confidence?: number;
  framingQuality: "excellent" | "good" | "too_small" | "multiple_faces" | "no_face";
  readyForMatching: boolean;
  analysisSummary: string;
  dimensions: { width: number; height: number };
  primaryBbox?: { x: number; y: number; width: number; height: number };
}

interface StoredFaceScan {
  id: string;
  scan_source: string;
  faces_detected: number;
  confidence: number;
  framing_quality: string;
  analysis_summary: string;
  face_profile_id: string | null;
  scanUrl: string | null;
  created_at: string;
}

export default function SelfieSearchPage() {
  const [isOnboarding, setIsOnboarding] = useState(false);
  const [profiles, setProfiles] = useState<FaceProfile[]>([]);
  const [scanHistory, setScanHistory] = useState<StoredFaceScan[]>([]);
  const [aiOnline, setAiOnline] = useState<boolean | null>(null);
  const [profileName, setProfileName] = useState("My Primary Face");
  const [relationship, setRelationship] = useState("self");
  const [consentGranted, setConsentGranted] = useState(true);
  const [threshold, setThreshold] = useState(0.363);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showLogs, setShowLogs] = useState(false);

  const [scannedFile, setScannedFile] = useState<File | null>(null);
  const [scannedPreviewUrl, setScannedPreviewUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<FaceAnalysisResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const [searchResults, setSearchResults] = useState<GalleryPhotoItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const loadProfiles = useCallback(async () => {
    const [profRes, scanRes] = await Promise.all([
      fetch("/api/ai/face-profiles"),
      fetch("/api/ai/analyze-face"),
    ]);
    if (profRes.ok) {
      const data = await profRes.json();
      setProfiles(data.profiles || []);
    }
    if (scanRes.ok) {
      const sdata = await scanRes.json();
      setScanHistory(sdata.scans || []);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      setIsOnboarding(sp.get("onboarding") === "1");
    }
    void loadProfiles();
    fetch("/api/ai/health")
      .then((r) => r.json())
      .then((d) => setAiOnline(Boolean(d.online)))
      .catch(() => setAiOnline(false));

    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [loadProfiles]);

  const analyzeFaceFile = async (file: File, previewUrl: string, scanSource: "camera" | "upload") => {
    setScannedFile(file);
    setScannedPreviewUrl(previewUrl);
    setAnalysis(null);
    setError(null);
    setFeedback(null);
    setAnalyzing(true);
    try {
      const form = new FormData();
      form.append("selfie", file);
      form.append("scanSource", scanSource);
      const res = await fetch("/api/ai/analyze-face", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Face analysis failed");
        return;
      }
      setAnalysis(data);
      await loadProfiles();
    } catch {
      setError("Unable to reach AI face analysis service.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileChosen = (file: File | null) => {
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    void analyzeFaceFile(file, previewUrl, "upload");
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) handleFileChosen(dropped);
  };

  const startCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      setError("Camera access was denied or unavailable. Drag & drop or upload a selfie instead.");
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const previewUrl = canvas.toDataURL("image/jpeg", 0.92);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const capturedFile = new File([blob], `customer-face-scan-${Date.now()}.jpg`, { type: "image/jpeg" });
        stopCamera();
        void analyzeFaceFile(capturedFile, previewUrl, "camera");
      },
      "image/jpeg",
      0.92
    );
  };

  const handleEnrollAnalyzedFace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scannedFile || !analysis?.readyForMatching) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const form = new FormData();
      form.append("selfie", scannedFile);
      form.append("profileName", profileName);
      form.append("relationship", relationship);
      form.append("isPrimary", String(profiles.length === 0));
      form.append("consentGranted", String(consentGranted));
      form.append("confidenceThreshold", String(threshold));
      if (analysis.scanId) form.append("scanId", analysis.scanId);

      const res = await fetch("/api/ai/face-profiles", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Face enrollment failed");
        return;
      }
      setFeedback(
        `Face scanned, analyzed, and saved! Confidence ${(data.confidence * 100).toFixed(1)}%. Matched ${data.matchesFound} event photo(s) in your gallery.`
      );
      await loadProfiles();
    } finally {
      setBusy(false);
    }
  };

  const handleInstantSearch = async () => {
    if (!scannedFile || !analysis?.readyForMatching) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const form = new FormData();
      form.append("selfie", scannedFile);
      form.append("threshold", String(threshold));
      const res = await fetch("/api/ai/selfie-search", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Selfie search failed");
        return;
      }
      setSearchResults(data.matches || []);
      setFeedback(
        `Face scan complete: matched ${data.matches?.length || 0} photo(s) sorted by similarity.`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProfile = async (id: string) => {
    const res = await fetch(`/api/ai/face-profiles/${id}`, { method: "DELETE" });
    if (res.ok) {
      setFeedback("Biometric face profile and vector embeddings permanently deleted.");
      await loadProfiles();
    }
  };

  const stepActive = !scannedFile ? 1 : !analysis?.readyForMatching ? 2 : 3;

  return (
    <AppShell
      mode="customer"
      title="Face Scan & AI Matching"
      subtitle="Scan your face once — our AI finds and sorts every event photograph you appear in."
      actions={
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
              aiOnline
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                : "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
            }`}
          >
            {aiOnline ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
            {aiOnline === null ? "Checking AI..." : aiOnline ? "AI Engine Online" : "AI Engine Offline"}
          </span>
          <Link
            href="/my-photos"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
          >
            My Photos <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {/* 3-Step Visual Progress Stepper */}
        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          {[
            { n: 1, label: "1. Scan or Upload" },
            { n: 2, label: "2. AI Face Analysis" },
            { n: 3, label: "3. Save & Match Photos" },
          ].map((st) => (
            <div
              key={st.n}
              className={`rounded-xl px-3 py-2 text-center text-xs font-semibold transition ${
                stepActive >= st.n
                  ? "bg-slate-900 text-white dark:bg-blue-600"
                  : "text-slate-400 dark:text-zinc-500"
              }`}
            >
              {st.label}
            </div>
          ))}
        </div>

        {isOnboarding && profiles.length === 0 && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50/90 px-4 py-3 text-xs font-medium text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
            <strong>Welcome to PIXSENDRA!</strong> Scan your face below to unlock personalized AI event matching.
          </div>
        )}

        {feedback && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            <span>{feedback}</span>
            <Link href="/my-photos" className="inline-flex items-center gap-1 font-bold underline">
              Open My Photos <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {/* Primary 2-Column Workspace */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Left: Scan / Drag-and-Drop */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            className="flex flex-col justify-between space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">Capture or Upload Selfie</h2>
                <p className="text-xs text-slate-500">Use good lighting and face forward for best match accuracy.</p>
              </div>
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Camera className="h-4 w-4" /> Use Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600"
                >
                  <StopCircle className="h-4 w-4" /> Stop
                </button>
              )}
            </div>

            {cameraActive ? (
              <div className="flex flex-col items-center gap-3 py-2">
                <div className="relative overflow-hidden rounded-3xl border-2 border-blue-500 bg-black">
                  <video ref={videoRef} playsInline muted className="h-64 w-64 object-cover -scale-x-100 sm:h-72 sm:w-72" />
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="h-48 w-36 rounded-full border-2 border-dashed border-emerald-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={captureFromCamera}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <ScanFace className="h-4 w-4" /> Capture &amp; Analyze Face
                </button>
              </div>
            ) : (
              <label className="flex flex-1 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-10 text-center transition hover:border-blue-400 hover:bg-blue-50/30 dark:border-zinc-700 dark:bg-zinc-800/40">
                <Upload className="mb-3 h-8 w-8 text-blue-600" />
                <span className="text-sm font-semibold">
                  {scannedFile ? scannedFile.name : "Drag & drop selfie here, or click to browse"}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  JPEG, PNG, or WEBP • Analyzed immediately on upload
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handleFileChosen(e.target.files?.[0] || null)}
                />
              </label>
            )}
          </div>

          {/* Right: Face Analysis Output + Action */}
          <form
            onSubmit={handleEnrollAnalyzedFace}
            className="flex flex-col justify-between space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">AI Face Analysis</h2>
                {analyzing && <span className="animate-pulse text-xs font-semibold text-blue-600">Scanning landmarks...</span>}
              </div>

              {scannedPreviewUrl ? (
                <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
                  <div className="relative h-36 w-36 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-black">
                    <img src={scannedPreviewUrl} alt="Scanned face" className="h-full w-full object-contain" />
                    {analysis?.primaryBbox && (
                      <div
                        className="pointer-events-none absolute rounded-lg border-2 border-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.7)]"
                        style={{
                          left: `${analysis.primaryBbox.x * 100}%`,
                          top: `${analysis.primaryBbox.y * 100}%`,
                          width: `${analysis.primaryBbox.width * 100}%`,
                          height: `${analysis.primaryBbox.height * 100}%`,
                        }}
                      />
                    )}
                  </div>

                  <div className="flex-1 space-y-2 text-xs">
                    {analysis ? (
                      <>
                        <div
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-bold capitalize ${
                            analysis.readyForMatching
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          <Sparkles className="h-3.5 w-3.5" /> {analysis.framingQuality.replace("_", " ")}
                        </div>
                        <p className="font-medium text-slate-700 dark:text-zinc-200">{analysis.analysisSummary}</p>
                        <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-500">
                          <div className="rounded-xl bg-slate-50 p-2 dark:bg-zinc-800">
                            Faces: <strong className="text-slate-900 dark:text-white">{analysis.facesDetected}</strong>
                          </div>
                          <div className="rounded-xl bg-slate-50 p-2 dark:bg-zinc-800">
                            Confidence:{" "}
                            <strong className="text-slate-900 dark:text-white">
                              {analysis.confidence ? `${(analysis.confidence * 100).toFixed(1)}%` : "0%"}
                            </strong>
                          </div>
                        </div>
                      </>
                    ) : (
                      <p className="text-slate-500">{analyzing ? "Detecting facial landmarks..." : "Ready for scan."}</p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-4 rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-zinc-800">
                  Capture with camera or upload a selfie to run live AI face detection &amp; framing verification.
                </div>
              )}
            </div>

            {/* Collapsible Advanced Profile & Sensitivity Options */}
            <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-zinc-400"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {showAdvanced ? "Hide profile & sensitivity options" : "Customize profile label & match sensitivity"}
              </button>

              {showAdvanced && (
                <div className="space-y-3 rounded-2xl bg-slate-50 p-3.5 dark:bg-zinc-800/50">
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      placeholder="Profile Label"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                    />
                    <select
                      value={relationship}
                      onChange={(e) => setRelationship(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      <option value="self">Primary (Self)</option>
                      <option value="family">Family Member</option>
                      <option value="friend">Close Friend</option>
                      <option value="secondary">Secondary Angle</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      Match Similarity Threshold ({Math.round(threshold * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.28}
                      max={0.75}
                      step={0.01}
                      value={threshold}
                      onChange={(e) => setThreshold(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>
              )}

              <label className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-zinc-800/60">
                <input
                  type="checkbox"
                  checked={consentGranted}
                  onChange={(e) => setConsentGranted(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I grant biometric consent to securely store my private 128-D facial embedding for event photo matching.
                </span>
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={busy || !analysis?.readyForMatching || !consentGranted}
                  className="flex-1 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-blue-600"
                >
                  {busy ? "Saving & Matching..." : "Save Face Profile & Find Photos"}
                </button>
                <button
                  type="button"
                  onClick={handleInstantSearch}
                  disabled={busy || !analysis?.readyForMatching}
                  className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Quick Search Only
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Enrolled Profiles */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold">Saved Face Profiles ({profiles.length})</h3>
            {profiles.length > 0 && (
              <Link href="/my-photos" className="text-xs font-semibold text-blue-600 hover:underline">
                View Matched Gallery →
              </Link>
            )}
          </div>
          {profiles.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {profiles.map((fp) => (
                <div key={fp.id} className="flex items-center justify-between rounded-2xl border border-slate-100 p-3 dark:border-zinc-800">
                  <div className="flex items-center gap-3">
                    {fp.selfieUrl ? (
                      <img src={fp.selfieUrl} alt={fp.profile_name} className="h-12 w-12 rounded-xl object-cover" />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 dark:bg-zinc-800">
                        <ScanFace className="h-5 w-5" />
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-semibold">{fp.profile_name}</p>
                      <p className="text-xs capitalize text-slate-500">
                        {fp.relationship} {fp.is_primary ? "• Primary" : ""} • {fp.has_embedding ? "Indexed" : "Pending"}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteProfile(fp.id)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    title="Delete biometric profile"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">No face profiles enrolled yet. Scan or upload a selfie above to begin.</p>
          )}
        </section>

        {/* Quick Search Results */}
        {searchResults.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-lg font-bold">Matched Photos ({searchResults.length})</h3>
            <PhotoGalleryGrid photos={searchResults} />
          </section>
        )}

        {/* Collapsible Saved Face Scan & Analysis Logs */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setShowLogs(!showLogs)}
            className="flex w-full items-center justify-between text-left text-sm font-bold"
          >
            <span>Saved Face Scan &amp; Analysis Logs ({scanHistory.length})</span>
            {showLogs ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
          </button>

          {showLogs && (
            <div className="mt-4 space-y-2.5">
              {scanHistory.length > 0 ? (
                scanHistory.map((sc) => (
                  <div key={sc.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-xs dark:border-zinc-800">
                    <div className="flex items-center gap-3">
                      {sc.scanUrl && (
                        <img src={sc.scanUrl} alt="Scan" className="h-10 w-10 rounded-lg border object-cover" />
                      )}
                      <div>
                        <p className="font-semibold capitalize">
                          {sc.scan_source} scan • Quality: {sc.framing_quality.replace("_", " ")} ({Math.round(sc.confidence * 100)}%)
                        </p>
                        <p className="text-slate-500">{sc.analysis_summary}</p>
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-slate-400">
                      <div>{sc.face_profile_id ? "Linked to Face Profile ✓" : "Analysis Stored"}</div>
                      <div>{new Date(sc.created_at).toLocaleString()}</div>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500">No face scans recorded in the database yet.</p>
              )}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
