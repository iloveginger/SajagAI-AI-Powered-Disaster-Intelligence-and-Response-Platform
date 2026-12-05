"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ImagePlus,
  Loader2,
  MapPin,
  Navigation,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { SeverityBadge } from "@/components/Badges";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { submitIncidentForm } from "@/lib/api";
import type { Incident, IncidentType } from "@/types";

const ASSISTANCE_OPTIONS = [
  { id: "rescue", label: "Rescue" },
  { id: "medical_assistance", label: "Medical assistance" },
  { id: "food", label: "Food" },
  { id: "drinking_water", label: "Drinking water" },
  { id: "temporary_shelter", label: "Temporary shelter" },
];

export default function ReportEmergencyPage() {
  const [incidentType, setIncidentType] = useState<IncidentType>("landslide");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [peopleAffected, setPeopleAffected] = useState("");
  const [peopleTrapped, setPeopleTrapped] = useState("");
  const [roadBlocked, setRoadBlocked] = useState(false);
  const [assistance, setAssistance] = useState<string[]>([]);
  const [isSimulated, setIsSimulated] = useState(false);

  // Voice fields
  const [originalTranscript, setOriginalTranscript] = useState("");
  const [translatedDescription, setTranslatedDescription] = useState("");
  const [detectedLanguage, setDetectedLanguage] = useState("");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  // Image upload
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  // Status
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedIncident, setSubmittedIncident] = useState<Incident | null>(null);

  function toggleAssistance(id: string) {
    setAssistance((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.type)) {
      setError("Please upload a JPEG, PNG, or WebP photograph.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Photograph exceeds the 10 MB size limit.");
      return;
    }
    setError(null);
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  }

  function clearImage() {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(null);
    setImagePreview(null);
  }

  function handleCaptureGPS() {
    setGpsStatus(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus("Browser GPS is unavailable. Please enter coordinates or address manually.");
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setGpsStatus("GPS location captured from browser.");
        setGpsLoading(false);
      },
      () => {
        setGpsStatus(
          "Location permission denied or unavailable. Please enter latitude, longitude, or address manually."
        );
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function loadSimulatedDemoScenario() {
    setIncidentType("landslide");
    setDescription(
      "Hamro ghar najik pahiro gayo. Tin jana manche bhitra chan. Bato pani banda cha. Hamilai chito uddhar chahiyo."
    );
    setAddress("Barhabise, Sindhupalchok");
    setLatitude("27.7915");
    setLongitude("85.8812");
    setPeopleTrapped("3");
    setRoadBlocked(true);
    setAssistance(["rescue", "medical_assistance"]);
    setDetectedLanguage("Romanized Nepali");
    setIsSimulated(true);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!description.trim()) {
      setError("Please provide an incident description in Nepali or English.");
      return;
    }

    if (latitude.trim()) {
      const lat = Number(latitude);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
        setError("Latitude must be a valid number between -90 and 90.");
        return;
      }
    }
    if (longitude.trim()) {
      const lng = Number(longitude);
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
        setError("Longitude must be a valid number between -180 and 180.");
        return;
      }
    }

    const formData = new FormData();
    formData.append("description", description.trim());
    formData.append("incident_type", incidentType);
    if (address.trim()) formData.append("address", address.trim());
    if (latitude.trim()) formData.append("latitude", latitude.trim());
    if (longitude.trim()) formData.append("longitude", longitude.trim());
    if (peopleAffected.trim()) formData.append("people_affected", peopleAffected.trim());
    if (peopleTrapped.trim()) formData.append("people_trapped", peopleTrapped.trim());
    formData.append("road_blocked", String(roadBlocked));
    formData.append("assistance_required", JSON.stringify(assistance));
    formData.append("is_simulated", String(isSimulated));

    if (originalTranscript) formData.append("original_transcript", originalTranscript);
    if (translatedDescription) formData.append("translated_description", translatedDescription);
    if (detectedLanguage) formData.append("detected_language", detectedLanguage);
    if (audioUrl) formData.append("audio_url", audioUrl);
    if (imageFile) formData.append("image", imageFile);

    setSubmitting(true);
    try {
      const created = await submitIncidentForm(formData);
      setSubmittedIncident(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit incident report.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar variant="light" />

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Report Flood or Landslide Emergency
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Submit details in Nepali (नेपाली / Romanized) or English. Only the description and
              incident type are required.
            </p>
          </div>
          <button
            type="button"
            onClick={loadSimulatedDemoScenario}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Load Simulated Nepali Demo
          </button>
        </div>

        {submittedIncident ? (
          <div className="rounded-2xl border border-emerald-300 bg-white p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
              <div className="flex-1">
                <h2 className="text-xl font-bold text-slate-900">
                  Emergency Report Submitted
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Your report has been recorded and analyzed for responder triage.
                </p>

                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-slate-700">
                      Incident ID: <strong>{submittedIncident.id}</strong>
                    </span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                      Status: {submittedIncident.status}
                    </span>
                  </div>
                  <p className="mt-2 font-semibold text-slate-900">{submittedIncident.title}</p>

                  {submittedIncident.ai_analysis && (
                    <div className="mt-3 rounded-lg border border-sky-200 bg-white p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-sky-900">
                          Gemini AI Preliminary Triage (Requires Human Verification)
                        </span>
                        <SeverityBadge
                          severity={submittedIncident.ai_analysis.suggested_severity}
                          source="ai"
                        />
                      </div>
                      <p className="mt-2 text-xs text-slate-700">
                        {submittedIncident.ai_analysis.summary}
                      </p>
                      {submittedIncident.ai_analysis.analysis_error && (
                        <p className="mt-2 text-xs text-amber-700">
                          Note: {submittedIncident.ai_analysis.analysis_error}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap gap-3">
                  <Link
                    href={`/incidents/${submittedIncident.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    View Incident Details
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Open Responder Dashboard
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedIncident(null);
                      setDescription("");
                      setOriginalTranscript("");
                      setTranslatedDescription("");
                      clearImage();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Submit Another Report
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {isSimulated && (
              <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs text-indigo-900">
                <span>
                  <strong>Simulated Demo Mode:</strong> This submission will be labeled as a
                  simulated training/demo incident, not an actual emergency.
                </span>
                <button
                  type="button"
                  onClick={() => setIsSimulated(false)}
                  className="font-semibold underline"
                >
                  Clear demo flag
                </button>
              </div>
            )}

            {/* Voice Reporting */}
            <VoiceRecorder
              onConfirmTranscript={(data) => {
                setDescription(data.description);
                setOriginalTranscript(data.originalTranscript);
                setTranslatedDescription(data.englishTranslation);
                setDetectedLanguage(data.detectedLanguage);
                setAudioUrl(data.audioUrl || null);
              }}
            />

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
              {/* Incident Type */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-900">
                  Incident Type
                </label>
                <div className="grid grid-cols-3 gap-3">
                  {(["landslide", "flood", "other"] as IncidentType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setIncidentType(type)}
                      className={`rounded-xl border px-4 py-2.5 text-sm font-semibold capitalize transition ${
                        incidentType === type
                          ? "border-red-600 bg-red-50 text-red-700"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor="description"
                  className="mb-1.5 block text-sm font-semibold text-slate-900"
                >
                  Incident Description (Nepali or English) <span className="text-red-600">*</span>
                </label>
                <textarea
                  id="description"
                  rows={4}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe what happened, how many people are affected or trapped, and whether roads are blocked (e.g., हाम्रो घर नजिक पहिरो गयो... or Hamro ghar najik pahiro gayo...)"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
                {translatedDescription && (
                  <p className="mt-1.5 text-xs text-slate-600">
                    <strong>Confirmed English translation:</strong> {translatedDescription}
                  </p>
                )}
              </div>

              {/* Photo Upload */}
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-900">
                  Photograph (Optional)
                </label>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100">
                    <ImagePlus className="h-4 w-4 text-slate-500" />
                    <span>{imageFile ? "Change Photo" : "Upload Photo (JPEG, PNG, WebP)"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageChange}
                      className="hidden"
                    />
                  </label>
                  {imagePreview && (
                    <div className="relative inline-block">
                      <img
                        src={imagePreview}
                        alt="Uploaded incident preview"
                        className="h-24 w-36 rounded-lg border border-slate-200 object-cover"
                      />
                      <button
                        type="button"
                        onClick={clearImage}
                        aria-label="Remove uploaded photo"
                        className="absolute -right-2 -top-2 rounded-full bg-slate-900 p-1 text-white shadow hover:bg-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Location & GPS */}
              <div className="border-t border-slate-100 pt-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <MapPin className="h-4 w-4 text-red-600" />
                    Location &amp; GPS Coordinates (Optional)
                  </label>
                  <button
                    type="button"
                    onClick={handleCaptureGPS}
                    disabled={gpsLoading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                  >
                    {gpsLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Navigation className="h-3.5 w-3.5 text-sky-600" />
                    )}
                    Use My GPS Location
                  </button>
                </div>

                {gpsStatus && (
                  <p className="mb-3 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700">
                    {gpsStatus}
                  </p>
                )}

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Location / Ward / District (e.g., Barhabise-4, Sindhupalchok)"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <input
                      type="number"
                      step="any"
                      value={latitude}
                      onChange={(e) => setLatitude(e.target.value)}
                      placeholder="Latitude (e.g., 27.7915)"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <input
                      type="number"
                      step="any"
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value)}
                      placeholder="Longitude (e.g., 85.8812)"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Impact & Assistance */}
              <div className="border-t border-slate-100 pt-5 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Number of People Affected (if known)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={peopleAffected}
                      onChange={(e) => setPeopleAffected(e.target.value)}
                      placeholder="Leave blank if unknown"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Number of People Trapped (if known)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={peopleTrapped}
                      onChange={(e) => setPeopleTrapped(e.target.value)}
                      placeholder="Leave blank if unknown"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={roadBlocked}
                    onChange={(e) => setRoadBlocked(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-red-600"
                  />
                  Road or highway access is blocked
                </label>

                <div>
                  <span className="mb-2 block text-sm font-semibold text-slate-900">
                    Assistance Required
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {ASSISTANCE_OPTIONS.map((opt) => {
                      const active = assistance.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleAssistance(opt.id)}
                          className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                            active
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-slate-500">
                Assistance tool only — call 100 / 1114 / 1149 for immediate official emergency
                services.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Submitting &amp; Analyzing...
                  </>
                ) : (
                  <>
                    Submit Emergency Report
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
