"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MapPin,
} from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { DeliveryBadge, SeverityBadge, StatusBadge } from "@/components/Badges";
import { ResponderLoginGate } from "@/components/ResponderLoginGate";

const ResponderMap = dynamic(
  () => import("@/components/ResponderMap").then((mod) => mod.ResponderMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-64 w-full bg-slate-100 flex items-center justify-center text-sm text-slate-500 rounded-lg">
        Loading response map...
      </div>
    ),
  }
);
import {
  acknowledgeIncident,
  clearSession,
  fetchIncident,
  getStoredSession,
  updateIncidentStatus,
} from "@/lib/api";
import type {
  AuthSession,
  DisasterType,
  Incident,
  IncidentStatus,
  SeverityLevel,
} from "@/types";

export default function IncidentDetailPage() {
  const params = useParams<{ id: string }>();
  const incidentId = params?.id;

  const [session, setSession] = useState<AuthSession | null>(null);
  const [checkedAuth, setCheckedAuth] = useState(false);

  const [incident, setIncident] = useState<Incident | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Editable responder fields
  const [confirmedSeverity, setConfirmedSeverity] = useState<SeverityLevel>("medium");
  const [status, setStatus] = useState<IncidentStatus>("new");
  const [incidentType, setIncidentType] = useState<DisasterType>("other");
  const [peopleTrapped, setPeopleTrapped] = useState("");
  const [peopleAffected, setPeopleAffected] = useState("");
  const [injuriesReported, setInjuriesReported] = useState("");
  const [roadBlocked, setRoadBlocked] = useState(false);
  const [responseNotes, setResponseNotes] = useState("");

  useEffect(() => {
    setSession(getStoredSession());
    setCheckedAuth(true);
  }, []);

  const loadIncident = useCallback(async () => {
    if (!session || !incidentId) return;
    try {
      const data = await fetchIncident(incidentId);
      setIncident(data);
      setStatus(data.status);
      setConfirmedSeverity(
        ((data.confirmed_severity || data.ai_suggested_severity || "medium") as SeverityLevel)
      );
      setIncidentType((data.incident_type as DisasterType) || "other");
      setPeopleTrapped(data.people_trapped != null ? String(data.people_trapped) : "");
      setPeopleAffected(data.people_affected != null ? String(data.people_affected) : "");
      setInjuriesReported(data.injuries_reported != null ? String(data.injuries_reported) : "");
      setRoadBlocked(Boolean(data.road_blocked));
      setResponseNotes(data.response_notes || "");
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load incident.");
      if (!getStoredSession()) setSession(null);
    } finally {
      setLoading(false);
    }
  }, [session, incidentId]);

  useEffect(() => {
    if (session) loadIncident();
  }, [session, loadIncident]);

  async function handleAcknowledge() {
    if (!incident) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const updated = await acknowledgeIncident(incident.id, {
        confirmed_severity: confirmedSeverity,
        notes: responseNotes || undefined,
      });
      setIncident(updated);
      setStatus(updated.status);
      setFeedback("Incident acknowledged.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Acknowledge failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStatus(nextStatus: IncidentStatus) {
    if (!incident) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const updated = await updateIncidentStatus(incident.id, {
        status: nextStatus,
        confirmed_severity: confirmedSeverity,
        response_notes: responseNotes || undefined,
      });
      setIncident(updated);
      setStatus(updated.status);
      setFeedback(`Status updated to ${updated.status}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveCorrections(e: React.FormEvent) {
    e.preventDefault();
    if (!incident) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const updated = await updateIncidentStatus(incident.id, {
        status,
        confirmed_severity: confirmedSeverity,
        incident_type: incidentType,
        people_trapped: peopleTrapped !== "" ? Number(peopleTrapped) : undefined,
        people_affected: peopleAffected !== "" ? Number(peopleAffected) : undefined,
        injuries_reported: injuriesReported !== "" ? Number(injuriesReported) : undefined,
        road_blocked: roadBlocked,
        response_notes: responseNotes,
      });
      setIncident(updated);
      setFeedback("Responder corrections and notes saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save updates.");
    } finally {
      setSaving(false);
    }
  }

  if (!checkedAuth) {
    return (
      <div className="min-h-screen bg-slate-50">
        <PublicHeader mode="responder" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-slate-50">
        <PublicHeader mode="responder" />
        <main className="px-4 py-8">
          <ResponderLoginGate onAuthenticated={(s) => setSession(s)} />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <PublicHeader
        mode="responder"
        userEmail={session.user_email}
        onLogout={() => {
          clearSession();
          setSession(null);
        }}
      />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Link>
          {incident && <StatusBadge status={incident.status} />}
        </div>

        {loading ? (
          <div className="flex items-center gap-2 py-12 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading incident...
          </div>
        ) : !incident ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error || "Incident not found."}
          </div>
        ) : (
          <>
            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {feedback && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{feedback}</span>
              </div>
            )}

            {/* Header summary */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold uppercase text-slate-700">
                      {incident.incident_type}
                    </span>
                    {incident.is_simulated && (
                      <span className="rounded bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800">
                        DEMO INCIDENT
                      </span>
                    )}
                    {incident.corrected_by_human && (
                      <span className="rounded bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-700">
                        Human-corrected
                      </span>
                    )}
                  </div>
                  <h1 className="mt-2 text-xl font-bold text-slate-900">
                    {incident.resolved_address || "Location unconfirmed"}
                  </h1>
                  <p className="mt-1 text-xs text-slate-500">
                    ID: <span className="font-mono">{incident.id}</span> &bull; Reported{" "}
                    {new Date(incident.reported_at).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <SeverityBadge
                    severity={incident.ai_suggested_severity || "medium"}
                    source="ai"
                  />
                  {incident.confirmed_severity && (
                    <SeverityBadge severity={incident.confirmed_severity} source="human" />
                  )}
                </div>
              </div>
            </section>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Left 2 columns: Report, AI extraction, Map, Notifications, Agent Logs */}
              <div className="space-y-6 lg:col-span-2">
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                  <h2 className="text-sm font-bold text-slate-900">
                    Reporter Statement &amp; Translation
                  </h2>

                  <div>
                    <span className="text-xs font-semibold text-slate-500">
                      Original Report ({incident.detected_language || "Auto"})
                    </span>
                    <p className="mt-1 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900">
                      {incident.original_description}
                    </p>
                  </div>

                  {incident.translated_description && (
                    <div>
                      <span className="text-xs font-semibold text-slate-500">
                        English Translation
                      </span>
                      <p className="mt-1 whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-800">
                        {incident.translated_description}
                      </p>
                    </div>
                  )}

                  {incident.ai_summary && (
                    <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-3">
                      <span className="text-xs font-semibold text-sky-900">
                        AI-Generated Operational Summary (Preliminary)
                      </span>
                      <p className="mt-1 text-sm text-slate-800">{incident.ai_summary}</p>
                      {incident.ai_confidence !== null && incident.ai_confidence !== undefined && (
                        <p className="mt-1 text-xs text-slate-500">
                          AI confidence: {Math.round(incident.ai_confidence * 100)}%
                        </p>
                      )}
                    </div>
                  )}

                  {incident.ai_error && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      AI fallback notice: {incident.ai_error}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-4">
                    <div>
                      <span className="text-slate-500">GPS Coordinates</span>
                      <p className="mt-0.5 flex items-center gap-1 font-mono font-medium text-slate-900">
                        <MapPin className="h-3 w-3 text-sky-600" />
                        {incident.latitude != null && incident.longitude != null
                          ? `${incident.latitude.toFixed(5)}, ${incident.longitude.toFixed(5)}`
                          : "Unavailable"}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Location Accuracy</span>
                      <p className="mt-0.5 font-medium text-slate-900">
                        {incident.location_accuracy != null
                          ? `±${Math.round(incident.location_accuracy)} m`
                          : "Uncertain"}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">People Trapped</span>
                      <p className="mt-0.5 font-medium text-slate-900">
                        {incident.people_trapped ?? "Not specified"}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Road Blocked</span>
                      <p className="mt-0.5 font-medium text-slate-900">
                        {incident.road_blocked ? "Yes" : "No / Unknown"}
                      </p>
                    </div>
                  </div>
                </section>

                <ResponderMap incidents={[incident]} height={260} />

                {/* Notifications & Delivery Status */}
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-sm font-bold text-slate-900">
                    Notified Authorities &amp; Delivery Status
                  </h2>
                  {incident.notifications.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">
                      No automated notifications were sent (awaiting human responder review).
                    </p>
                  ) : (
                    <div className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200">
                      {incident.notifications.map((n) => (
                        <div
                          key={n.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-slate-900">
                              {n.authority?.organization_name || n.recipient}
                            </span>
                            <div className="text-[11px] text-slate-500">
                              {n.channel.toUpperCase()} &bull; {n.recipient} &bull; Attempts:{" "}
                              {n.attempt_count}
                              {n.provider_message_id ? ` • Ref: ${n.provider_message_id}` : ""}
                            </div>
                            {n.error_message && (
                              <div className="mt-0.5 text-[11px] text-red-600">
                                {n.error_message}
                              </div>
                            )}
                          </div>
                          <DeliveryBadge
                            status={n.delivery_status}
                            isSimulated={n.is_simulated}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Agent Decision & Action Logs */}
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-sm font-bold text-slate-900">
                    Agent Decision &amp; Action Trail
                  </h2>
                  <div className="mt-3 space-y-2">
                    {incident.agent_logs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-slate-900">
                            {log.action_name}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              log.status === "success"
                                ? "bg-emerald-100 text-emerald-800"
                                : log.status === "warning" || log.status === "fallback"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {log.status}
                          </span>
                        </div>
                        {log.output_summary && (
                          <p className="mt-1 text-slate-700">{log.output_summary}</p>
                        )}
                        {log.error_message && (
                          <p className="mt-1 text-red-700">{log.error_message}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Right column: Responder Actions */}
              <div className="space-y-6">
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                  <h2 className="text-sm font-bold text-slate-900">Responder Actions</h2>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleAcknowledge}
                      className="col-span-2 rounded-lg bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      Acknowledge Incident
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleQuickStatus("investigating")}
                      className="rounded-lg border border-slate-300 bg-white py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      Investigating
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleQuickStatus("responding")}
                      className="rounded-lg border border-slate-300 bg-white py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      Responding
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleQuickStatus("resolved")}
                      className="col-span-2 rounded-lg border border-emerald-300 bg-emerald-50 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      Mark as Resolved
                    </button>
                  </div>

                  <form
                    onSubmit={handleSaveCorrections}
                    className="space-y-3 border-t border-slate-200 pt-4 text-xs"
                  >
                    <h3 className="font-semibold text-slate-800">
                      Human Assessment &amp; Corrections
                    </h3>

                    <div>
                      <label className="mb-1 block font-medium text-slate-600">
                        Confirmed Severity (Human)
                      </label>
                      <select
                        value={confirmedSeverity}
                        onChange={(e) => setConfirmedSeverity(e.target.value as SeverityLevel)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="critical">Critical</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block font-medium text-slate-600">
                        Disaster Type
                      </label>
                      <select
                        value={incidentType}
                        onChange={(e) => setIncidentType(e.target.value as DisasterType)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                      >
                        <option value="landslide">Landslide</option>
                        <option value="flood">Flood</option>
                        <option value="earthquake">Earthquake</option>
                        <option value="fire">Fire</option>
                        <option value="other">Other</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="mb-1 block font-medium text-slate-600">Trapped</label>
                        <input
                          type="number"
                          min={0}
                          value={peopleTrapped}
                          onChange={(e) => setPeopleTrapped(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-medium text-slate-600">Affected</label>
                        <input
                          type="number"
                          min={0}
                          value={peopleAffected}
                          onChange={(e) => setPeopleAffected(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-medium text-slate-600">Injuries</label>
                        <input
                          type="number"
                          min={0}
                          value={injuriesReported}
                          onChange={(e) => setInjuriesReported(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={roadBlocked}
                        onChange={(e) => setRoadBlocked(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300"
                      />
                      Road blocked
                    </label>

                    <div>
                      <label className="mb-1 block font-medium text-slate-600">
                        Response Notes
                      </label>
                      <textarea
                        rows={3}
                        value={responseNotes}
                        onChange={(e) => setResponseNotes(e.target.value)}
                        placeholder="Add field verification or dispatch notes..."
                        className="w-full rounded-lg border border-slate-300 p-2 text-xs"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      Save Corrections &amp; Notes
                    </button>
                  </form>
                </section>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
