"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MapPin,
  Send,
} from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { DeliveryBadge } from "@/components/Badges";
import { submitEmergencyAlert } from "@/lib/api";
import type { ReporterSubmissionResponse } from "@/types";

const LocationPinPicker = dynamic(
  () => import("@/components/LocationPinPicker").then((mod) => mod.LocationPinPicker),
  {
    ssr: false,
    loading: () => (
      <div className="h-64 w-full bg-slate-100 flex items-center justify-center text-sm text-slate-500 rounded-lg">
        Loading map picker...
      </div>
    ),
  }
);

type LocationState = "detecting" | "detected" | "unavailable";

export default function HomePage() {
  const [description, setDescription] = useState("");
  const [originalTranscript, setOriginalTranscript] = useState("");
  const [translatedDescription, setTranslatedDescription] = useState("");
  const [detectedLanguage, setDetectedLanguage] = useState("");

  // Location state
  const [locState, setLocState] = useState<LocationState>("detecting");
  const [locSource, setLocSource] = useState<"gps" | "pin" | "none">("none");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [manualLocation, setManualLocation] = useState("");
  const [showPinPicker, setShowPinPicker] = useState(false);

  // Submission state
  const [isSimulated, setIsSimulated] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}`
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<ReporterSubmissionResponse | null>(null);

  const requestLocation = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocState("unavailable");
      return;
    }
    setLocState("detecting");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude);
        setLongitude(pos.coords.longitude);
        setAccuracy(pos.coords.accuracy);
        setLocState("detected");
        setLocSource("gps");
        setShowPinPicker(false);
      },
      () => {
        setLocState("unavailable");
        setLocSource("none");
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  }, []);

  useEffect(() => {
    requestLocation();
  }, [requestLocation]);

  function resetForm() {
    setDescription("");
    setOriginalTranscript("");
    setTranslatedDescription("");
    setDetectedLanguage("");
    setManualLocation("");
    setShowPinPicker(false);
    setLocSource(latitude !== null && longitude !== null ? "gps" : "none");
    setIsSimulated(false);
    setError(null);
    setConfirmation(null);
    setIdempotencyKey(
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}`
    );
  }

  function loadSindhupalchokDemo() {
    setDescription(
      "Hamro ghar najik pahiro gayo. Tin jana manche bhitra chan. Bato pani banda cha. Hamilai chito uddhar chahiyo."
    );
    setLatitude(27.7915);
    setLongitude(85.8812);
    setAccuracy(25);
    setLocState("detected");
    setLocSource("gps");
    setShowPinPicker(false);
    setManualLocation("Barhabise, Sindhupalchok");
    setIsSimulated(true);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!description.trim()) {
      setError("Please describe what is happening in Nepali or English before sending.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await submitEmergencyAlert({
        description: description.trim(),
        original_transcript: originalTranscript || undefined,
        translated_description: translatedDescription || undefined,
        detected_language: detectedLanguage || undefined,
        latitude,
        longitude,
        location_accuracy: accuracy,
        manual_location: manualLocation.trim() || undefined,
        idempotency_key: idempotencyKey,
        is_simulated: isSimulated,
      });
      setConfirmation(response);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not send emergency alert. Please try again or call 100 / 1114."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-stone-50 text-slate-900">
      <PublicHeader mode="reporter" />

      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
        {confirmation ? (
          <section className="rounded-xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-emerald-600" />
              <div className="min-w-0 flex-1">
                <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                  {confirmation.message}
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  {confirmation.notification_summary}
                </p>

                <dl className="mt-6 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Reference Number</dt>
                    <dd className="mt-0.5 break-all font-mono text-xs font-semibold text-slate-900">
                      {confirmation.incident_id}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Status</dt>
                    <dd className="mt-0.5 font-semibold capitalize text-emerald-700">
                      {confirmation.processed ? "Processed" : "Pending"} &bull;{" "}
                      {confirmation.status.replaceAll("_", " ")}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-medium text-slate-500">Detected Location</dt>
                    <dd className="mt-0.5 text-slate-900">
                      {confirmation.detected_location}
                      {confirmation.location_accuracy_uncertain && (
                        <span className="ml-2 text-xs text-amber-700">
                          (Approximate location)
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                {confirmation.delivery_states.length > 0 && (
                  <div className="mt-5">
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Response Units Notified ({confirmation.notified_authorities_count})
                    </h2>
                    <ul className="mt-2 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                      {confirmation.delivery_states.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-slate-900">
                              {item.organization_name}
                            </span>
                            <span className="ml-2 uppercase text-slate-500">
                              ({item.channel})
                            </span>
                          </div>
                          <DeliveryBadge
                            status={item.delivery_status}
                            isSimulated={item.is_simulated}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                  <p className="text-xs text-slate-500">
                    For immediate official dispatch in Nepal, call <strong>100</strong> (Police)
                    or <strong>1114</strong> (APF).
                  </p>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Send another report
                  </button>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Report an Emergency
            </h1>
            <p className="mt-1.5 text-base text-slate-600">
              Tell us what happened. We&apos;ll help notify the right people.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <textarea
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe what is happening..."
                  aria-label="Describe what is happening"
                  className="w-full rounded-lg border border-slate-300 bg-white p-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  Write in Nepali, Romanized Nepali, or English. We detect the type and translate
                  automatically.
                </p>
              </div>

              <VoiceRecorder
                onConfirmTranscript={(data) => {
                  setDescription(data.description);
                  setOriginalTranscript(data.originalTranscript);
                  setTranslatedDescription(data.englishTranslation);
                  setDetectedLanguage(data.detectedLanguage);
                }}
              />

              {/* Location status indicator */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm">
                    <MapPin
                      className={`h-4 w-4 ${
                        locState === "detected"
                          ? "text-teal-600"
                          : locState === "detecting"
                            ? "text-sky-600"
                            : "text-amber-600"
                      }`}
                    />
                    {locState === "detecting" && (
                      <span className="font-medium text-sky-800">Getting your location...</span>
                    )}
                    {locState === "detected" && (
                      <span className="font-medium text-teal-800">
                        Location detected
                        {accuracy ? ` (±${Math.round(accuracy)}m)` : ""}
                      </span>
                    )}
                    {locState === "unavailable" && (
                      <span className="font-medium text-amber-800">Location unavailable</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={requestLocation}
                      className="text-xs font-medium text-sky-700 hover:underline"
                    >
                      Refresh GPS
                    </button>
                    {(locState === "unavailable" || locSource === "pin") && (
                      <button
                        type="button"
                        onClick={() => setShowPinPicker((v) => !v)}
                        className="text-xs font-medium text-slate-700 hover:underline"
                      >
                        {showPinPicker ? "Hide map" : "Pick on map"}
                      </button>
                    )}
                  </div>
                </div>

                {(locState === "unavailable" || locSource === "pin" || showPinPicker) && (
                  <div className="mt-3 space-y-3">
                    <input
                      type="text"
                      value={manualLocation}
                      onChange={(e) => setManualLocation(e.target.value)}
                      placeholder="Where are you? (e.g., Barhabise Bazaar, Sindhupalchok)"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                    />
                    {showPinPicker && (
                      <LocationPinPicker
                        latitude={latitude}
                        longitude={longitude}
                        onSelect={(lat, lng) => {
                          setLatitude(lat);
                          setLongitude(lng);
                          setAccuracy(500);
                          setLocState("detected");
                          setLocSource("pin");
                        }}
                      />
                    )}
                  </div>
                )}

                <p className="mt-2 text-xs text-slate-500">
                  Location permission helps us find the closest verified response units. Your
                  alert still goes through even if GPS is unavailable.
                </p>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-orange-600 px-6 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-orange-700 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Sending Emergency Alert...
                  </>
                ) : (
                  <>
                    <Send className="h-5 w-5" />
                    Send Emergency Alert
                  </>
                )}
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
                <span>
                  Assistance tool only &bull; Call <strong>100</strong> / <strong>1114</strong> in
                  life-threatening emergencies.
                </span>
                <button
                  type="button"
                  onClick={loadSindhupalchokDemo}
                  className="font-medium text-sky-700 hover:underline"
                >
                  Load Sindhupalchok demo
                </button>
              </div>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}
