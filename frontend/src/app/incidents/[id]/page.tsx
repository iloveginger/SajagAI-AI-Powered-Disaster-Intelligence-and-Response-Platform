"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Loader2,
  MapPin,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { SeverityBadge, StatusBadge } from "@/components/Badges";
import {
  assignTeamToIncident,
  fetchIncident,
  fetchTeams,
  resolveMediaUrl,
  updateIncidentStatus,
  verifyIncident,
} from "@/lib/api";
import type { Incident, IncidentStatus, ResponseTeam, SeverityLevel } from "@/types";

export default function IncidentDetailPage() {
  const params = useParams<{ id: string }>();
  const incidentId = params?.id;

  const [incident, setIncident] = useState<Incident | null>(null);
  const [teams, setTeams] = useState<ResponseTeam[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [selectedSeverity, setSelectedSeverity] = useState<SeverityLevel>("high");
  const [selectedStatus, setSelectedStatus] = useState<IncidentStatus>("verified");
  const [selectedTeamId, setSelectedTeamId] = useState("");

  const loadData = useCallback(async () => {
    if (!incidentId) return;
    try {
      const [incData, teamsData] = await Promise.all([
        fetchIncident(incidentId),
        fetchTeams(),
      ]);
      setIncident(incData);
      setTeams(teamsData);
      setSelectedStatus(incData.status);
      const initialSev = (incData.confirmed_severity ||
        incData.ai_analysis?.suggested_severity ||
        "medium") as SeverityLevel;
      if (["low", "medium", "high", "critical"].includes(initialSev)) {
        setSelectedSeverity(initialSev);
      }
      if (teamsData.length > 0 && !selectedTeamId) {
        const available = teamsData.find((t) => t.availability_status === "available");
        setSelectedTeamId((available || teamsData[0]).id);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load incident.");
    } finally {
      setLoading(false);
    }
  }, [incidentId, selectedTeamId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleVerify(action: "verify" | "reject") {
    if (!incident) return;
    setActionLoading(true);
    setFeedback(null);
    setError(null);
    try {
      const updated = await verifyIncident(incident.id, {
        action,
        confirmed_severity: selectedSeverity,
      });
      setIncident(updated);
      setSelectedStatus(updated.status);
      setFeedback(
        action === "verify"
          ? "Incident verified and human-confirmed severity saved."
          : "Incident marked as rejected."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification action failed.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleStatusUpdate(nextStatus?: IncidentStatus) {
    if (!incident) return;
    const target = nextStatus || selectedStatus;
    setActionLoading(true);
    setFeedback(null);
    setError(null);
    try {
      const updated = await updateIncidentStatus(incident.id, {
        status: target,
        confirmed_severity: selectedSeverity,
      });
      setIncident(updated);
      setSelectedStatus(updated.status);
      setFeedback(`Incident status updated to '${updated.status}'.`);
      const refreshedTeams = await fetchTeams();
      setTeams(refreshedTeams);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status update failed.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleAssignTeam() {
    if (!incident || !selectedTeamId) return;
    setActionLoading(true);
    setFeedback(null);
    setError(null);
    try {
      const updated = await assignTeamToIncident(incident.id, selectedTeamId);
      setIncident(updated);
      setSelectedStatus(updated.status);
      setFeedback("Response team assigned successfully.");
      const refreshedTeams = await fetchTeams();
      setTeams(refreshedTeams);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Team assignment failed.");
    } finally {
      setActionLoading(false);
    }
  }

  const imageUrl = resolveMediaUrl(incident?.image_url);
  const audioUrl = resolveMediaUrl(incident?.audio_url);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar variant="dark" />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Responder Dashboard
          </Link>
          {incident && <StatusBadge status={incident.status} />}
        </div>

        {loading ? (
          <div className="flex items-center gap-2 py-12 text-sm text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading incident details...
          </div>
        ) : !incident ? (
          <div className="rounded-xl border border-red-500/40 bg-red-950/40 p-6 text-sm text-red-200">
            {error || "Incident not found."}
          </div>
        ) : (
          <>
            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {feedback && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/60 p-3 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{feedback}</span>
              </div>
            )}

            {/* Header */}
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-semibold uppercase text-slate-300">
                      {incident.incident_type}
                    </span>
                    {incident.is_simulated && (
                      <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-xs font-semibold text-indigo-300">
                        Simulated Demo Incident
                      </span>
                    )}
                  </div>
                  <h1 className="mt-2 text-2xl font-bold text-white">{incident.title}</h1>
                  <p className="mt-1 text-xs text-slate-400">
                    ID: <span className="font-mono">{incident.id}</span> &bull; Reported{" "}
                    {new Date(incident.created_at).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {incident.ai_analysis && (
                    <SeverityBadge
                      severity={incident.ai_analysis.suggested_severity}
                      source="ai"
                    />
                  )}
                  {incident.confirmed_severity && (
                    <SeverityBadge severity={incident.confirmed_severity} source="human" />
                  )}
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Left column: Original Citizen Report */}
              <div className="space-y-6 lg:col-span-2">
                <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                    Original Citizen Report
                  </h2>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-100">
                    {incident.description}
                  </p>

                  {(incident.original_transcript || incident.translated_description) && (
                    <div className="mt-4 grid gap-3 rounded-lg border border-slate-800 bg-slate-950 p-3.5 text-xs sm:grid-cols-2">
                      <div>
                        <span className="font-semibold text-slate-400">
                          Original Voice Transcript ({incident.detected_language || "Auto"})
                        </span>
                        <p className="mt-1 text-slate-200">{incident.original_transcript}</p>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-400">English Translation</span>
                        <p className="mt-1 text-slate-200">{incident.translated_description}</p>
                      </div>
                    </div>
                  )}

                  {audioUrl && (
                    <div className="mt-4">
                      <span className="mb-1 block text-xs font-semibold text-slate-400">
                        Consented Voice Recording
                      </span>
                      <audio controls src={audioUrl} className="h-9 w-full" />
                    </div>
                  )}

                  {imageUrl && (
                    <div className="mt-4">
                      <span className="mb-1.5 block text-xs font-semibold text-slate-400">
                        Submitted Photograph
                      </span>
                      <img
                        src={imageUrl}
                        alt="Citizen submitted incident photograph"
                        className="max-h-80 w-full rounded-lg border border-slate-800 object-cover"
                      />
                    </div>
                  )}

                  <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-800 pt-4 text-xs sm:grid-cols-3">
                    <div>
                      <span className="text-slate-400">Location</span>
                      <p className="mt-0.5 font-medium text-white">
                        {incident.address || "Not provided"}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">GPS Coordinates</span>
                      <p className="mt-0.5 flex items-center gap-1 font-mono text-white">
                        <MapPin className="h-3 w-3 text-red-400" />
                        {incident.latitude != null && incident.longitude != null
                          ? `${incident.latitude.toFixed(5)}, ${incident.longitude.toFixed(5)}`
                          : "Not captured"}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Road Blocked (Reported)</span>
                      <p className="mt-0.5 font-medium text-white">
                        {incident.road_blocked ? "Yes" : "No / Unspecified"}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">People Affected (Citizen)</span>
                      <p className="mt-0.5 font-medium text-white">
                        {incident.people_affected ?? "Unknown"}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">People Trapped (Citizen)</span>
                      <p className="mt-0.5 font-medium text-white">
                        {incident.people_trapped ?? "Unknown"}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Requested Assistance</span>
                      <p className="mt-0.5 font-medium text-white">
                        {incident.assistance_required.length > 0
                          ? incident.assistance_required.join(", ")
                          : "None specified"}
                      </p>
                    </div>
                  </div>
                </section>

                {/* Visually Distinct Gemini AI Assessment */}
                <section className="rounded-xl border-2 border-indigo-500/40 bg-indigo-950/20 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-indigo-300">
                      <Bot className="h-4 w-4" />
                      Gemini AI Assessment (Preliminary &amp; Unverified)
                    </h2>
                    {incident.ai_analysis && (
                      <SeverityBadge
                        severity={incident.ai_analysis.suggested_severity}
                        source="ai"
                      />
                    )}
                  </div>

                  {!incident.ai_analysis ? (
                    <p className="mt-3 text-xs text-slate-400">No AI analysis stored.</p>
                  ) : (
                    <div className="mt-4 space-y-4 text-xs">
                      {incident.ai_analysis.analysis_error && (
                        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-amber-200">
                          <strong>AI Notice:</strong> {incident.ai_analysis.analysis_error}
                        </div>
                      )}

                      <div className="rounded-lg bg-slate-950/80 p-3.5">
                        <span className="font-semibold text-indigo-300">AI Summary</span>
                        <p className="mt-1 text-sm text-slate-100">
                          {incident.ai_analysis.summary}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-slate-400">
                          <span>
                            Predicted Type:{" "}
                            <strong className="text-slate-200">
                              {incident.ai_analysis.predicted_type}
                            </strong>
                          </span>
                          <span>
                            Confidence:{" "}
                            <strong className="text-slate-200">
                              {Math.round(incident.ai_analysis.confidence * 100)}%
                            </strong>
                          </span>
                          <span>
                            Model:{" "}
                            <strong className="text-slate-200">
                              {incident.ai_analysis.model_name || "configured"}
                            </strong>
                          </span>
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-lg bg-slate-950/80 p-3.5">
                          <span className="font-semibold text-indigo-300">
                            Extracted Structured Signals
                          </span>
                          <ul className="mt-2 space-y-1 text-slate-300">
                            <li>
                              Extracted Trapped:{" "}
                              <strong>
                                {incident.ai_analysis.extracted_information?.people_trapped ??
                                  "Not stated"}
                              </strong>
                            </li>
                            <li>
                              Extracted Affected:{" "}
                              <strong>
                                {incident.ai_analysis.extracted_information?.people_affected ??
                                  "Not stated"}
                              </strong>
                            </li>
                            <li>
                              Road Blocked:{" "}
                              <strong>
                                {incident.ai_analysis.extracted_information?.road_blocked === null ||
                                incident.ai_analysis.extracted_information?.road_blocked ===
                                  undefined
                                  ? "Not stated"
                                  : incident.ai_analysis.extracted_information.road_blocked
                                    ? "Yes"
                                    : "No"}
                              </strong>
                            </li>
                            <li>
                              Extracted Aid:{" "}
                              <strong>
                                {(
                                  incident.ai_analysis.extracted_information?.assistance_required ||
                                  []
                                ).join(", ") || "None"}
                              </strong>
                            </li>
                          </ul>
                        </div>

                        <div className="rounded-lg bg-slate-950/80 p-3.5">
                          <span className="font-semibold text-amber-300">
                            Missing Information to Verify
                          </span>
                          <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-300">
                            {incident.ai_analysis.missing_information.length > 0 ? (
                              incident.ai_analysis.missing_information.map((m, i) => (
                                <li key={i}>{m}</li>
                              ))
                            ) : (
                              <li>None flagged.</li>
                            )}
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {/* Right column: Human Operator Assessment & Response Actions */}
              <div className="space-y-6">
                <section className="rounded-xl border-2 border-emerald-500/40 bg-slate-900 p-5 space-y-4">
                  <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-emerald-300">
                    <ShieldCheck className="h-4 w-4" />
                    Human Operator Verification
                  </h2>
                  <p className="text-xs text-slate-400">
                    Human-confirmed severity and status are stored independently and are never
                    overwritten by Gemini.
                  </p>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Human-Confirmed Severity
                    </label>
                    <select
                      value={selectedSeverity}
                      onChange={(e) => setSelectedSeverity(e.target.value as SeverityLevel)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleVerify("verify")}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Verify Incident
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleVerify("reject")}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-500/50 bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-900/50 disabled:opacity-60"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>

                  <div className="border-t border-slate-800 pt-4 space-y-3">
                    <label className="block text-xs font-semibold text-slate-300">
                      Workflow Status
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={selectedStatus}
                        onChange={(e) => setSelectedStatus(e.target.value as IncidentStatus)}
                        className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      >
                        <option value="pending">Pending</option>
                        <option value="verified">Verified</option>
                        <option value="assigned">Assigned</option>
                        <option value="resolved">Resolved</option>
                        <option value="rejected">Rejected</option>
                      </select>
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => handleStatusUpdate()}
                        className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                      >
                        Update
                      </button>
                    </div>

                    {incident.status !== "resolved" && (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => handleStatusUpdate("resolved")}
                        className="w-full rounded-lg border border-emerald-500/40 bg-emerald-500/10 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                      >
                        Mark Incident as Resolved
                      </button>
                    )}
                  </div>
                </section>

                {/* Rescue Team Assignment */}
                <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4">
                  <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-sky-300">
                    <Users className="h-4 w-4" />
                    Response Team Assignment
                  </h2>

                  <div className="space-y-2">
                    <select
                      value={selectedTeamId}
                      onChange={(e) => setSelectedTeamId(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    >
                      {teams.map((team) => (
                        <option key={team.id} value={team.id}>
                          {team.team_name} ({team.availability_status})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={actionLoading || !selectedTeamId || incident.status === "rejected"}
                      onClick={handleAssignTeam}
                      className="w-full rounded-lg bg-sky-600 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                    >
                      Assign Selected Rescue Team
                    </button>
                  </div>

                  <div className="border-t border-slate-800 pt-3">
                    <span className="text-xs font-semibold text-slate-400">
                      Assigned Teams ({incident.assignments.length})
                    </span>
                    <div className="mt-2 space-y-2">
                      {incident.assignments.length === 0 ? (
                        <p className="text-xs text-slate-500">No rescue teams assigned yet.</p>
                      ) : (
                        incident.assignments.map((a) => (
                          <div
                            key={a.id}
                            className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-white">
                                {a.team?.team_name || a.team_id}
                              </span>
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] capitalize text-slate-300">
                                {a.assignment_status}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {a.team?.team_type} &bull; Assigned{" "}
                              {new Date(a.assigned_at).toLocaleString()}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
