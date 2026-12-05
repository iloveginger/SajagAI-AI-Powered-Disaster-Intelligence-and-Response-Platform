"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bot,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { SeverityBadge, StatusBadge } from "@/components/Badges";
import { IncidentMap } from "@/components/IncidentMap";
import {
  fetchDashboardStats,
  fetchIncidents,
  generateSituationReport,
} from "@/lib/api";
import type { DashboardStats, Incident, SituationReport } from "@/types";

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSynced, setLastSynced] = useState<string>("");

  // Filters
  const [incidentType, setIncidentType] = useState("all");
  const [severity, setSeverity] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  // Situation report
  const [sitrep, setSitrep] = useState<SituationReport | null>(null);
  const [sitrepLoading, setSitrepLoading] = useState(false);
  const [sitrepError, setSitrepError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const [statsData, incidentsData] = await Promise.all([
        fetchDashboardStats(),
        fetchIncidents({
          incident_type: incidentType,
          severity,
          status: statusFilter,
          search,
        }),
      ]);
      setStats(statsData);
      setIncidents(incidentsData);
      setError(null);
      setLastSynced(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, [incidentType, severity, statusFilter, search]);

  useEffect(() => {
    loadDashboard();
    const timer = setInterval(loadDashboard, 8000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  async function handleGenerateSituationReport() {
    setSitrepLoading(true);
    setSitrepError(null);
    try {
      const result = await generateSituationReport();
      setSitrep(result);
    } catch (err) {
      setSitrepError(
        err instanceof Error ? err.message : "Failed to generate situation report."
      );
    } finally {
      setSitrepLoading(false);
    }
  }

  const statCards = [
    { label: "Total Incidents", value: stats?.total_incidents ?? 0, tone: "text-white" },
    {
      label: "Pending Verification",
      value: stats?.pending_verification ?? 0,
      tone: "text-amber-400",
    },
    { label: "Verified", value: stats?.verified_incidents ?? 0, tone: "text-sky-400" },
    {
      label: "Critical (AI-Suggested)",
      value: stats?.critical_ai_suggested ?? 0,
      tone: "text-red-400",
    },
    { label: "Assigned", value: stats?.assigned_incidents ?? 0, tone: "text-indigo-400" },
    { label: "Resolved", value: stats?.resolved_incidents ?? 0, tone: "text-emerald-400" },
  ];

  const recentIncidents = incidents.slice(0, 4);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar variant="dark" />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Emergency Operations Dashboard
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Live PostgreSQL/database metrics &bull; Auto-refreshing every 8s
              {lastSynced ? ` • Last synced ${lastSynced}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={loadDashboard}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Now
            </button>
            <Link
              href="/teams"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <Users className="h-3.5 w-3.5 text-sky-400" />
              Manage Teams
            </Link>
            <Link
              href="/report"
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              + New Report
            </Link>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-950/50 p-4 text-sm text-red-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Stats cards */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {statCards.map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-slate-800 bg-slate-900/90 p-4"
            >
              <p className="text-xs font-medium text-slate-400">{card.label}</p>
              <p className={`mt-2 text-2xl font-bold ${card.tone}`}>{card.value}</p>
            </div>
          ))}
        </section>

        {/* Filters */}
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search location or description..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <select
              value={incidentType}
              onChange={(e) => setIncidentType(e.target.value)}
              aria-label="Filter by incident type"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
            >
              <option value="all">All Types (Flood / Landslide / Other)</option>
              <option value="landslide">Landslide Only</option>
              <option value="flood">Flood Only</option>
              <option value="other">Other</option>
            </select>

            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              aria-label="Filter by severity"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by verification status"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
            >
              <option value="all">All Verification Statuses</option>
              <option value="pending">Pending Verification</option>
              <option value="verified">Verified</option>
              <option value="assigned">Assigned</option>
              <option value="resolved">Resolved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </section>

        {/* Map + Recent Incidents */}
        <section className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <IncidentMap incidents={incidents} />
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Clock className="h-4 w-4 text-sky-400" />
              Recent Incidents
            </h2>
            <div className="mt-3 space-y-3">
              {loading ? (
                <div className="flex items-center gap-2 py-8 text-xs text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading incidents...
                </div>
              ) : recentIncidents.length === 0 ? (
                <p className="py-8 text-xs text-slate-400">
                  No incidents match the active filters.
                </p>
              ) : (
                recentIncidents.map((inc) => (
                  <Link
                    key={inc.id}
                    href={`/incidents/${inc.id}`}
                    className="block rounded-lg border border-slate-800 bg-slate-950/70 p-3 transition hover:border-slate-600"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-white line-clamp-1">
                        {inc.title}
                      </span>
                      <StatusBadge status={inc.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                      {inc.ai_analysis?.summary || inc.description}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="capitalize">{inc.incident_type}</span>
                      {inc.confirmed_severity ? (
                        <SeverityBadge severity={inc.confirmed_severity} source="human" />
                      ) : (
                        <SeverityBadge
                          severity={inc.ai_analysis?.suggested_severity || "medium"}
                          source="ai"
                        />
                      )}
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </section>

        {/* AI Situation Report */}
        <section className="rounded-xl border border-indigo-500/30 bg-slate-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-white">
                <Bot className="h-5 w-5 text-indigo-400" />
                AI Situation Report
                <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                  AI-Assisted &amp; Unverified
                </span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Aggregates real database counts and incident reports via Gemini to brief human
                operators.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateSituationReport}
              disabled={sitrepLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {sitrepLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Generating Briefing...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Generate Situation Report
                </>
              )}
            </button>
          </div>

          {sitrepError && (
            <p className="mt-3 rounded-lg bg-red-950/60 p-3 text-xs text-red-200">
              {sitrepError}
            </p>
          )}

          {sitrep && (
            <div className="mt-4 space-y-4 border-t border-slate-800 pt-4">
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                {sitrep.unverified_notice}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-lg bg-slate-950 p-3">
                  <span className="text-slate-400">Flood / Landslide</span>
                  <p className="mt-1 font-bold text-white">
                    {sitrep.stats.flood_incidents} Flood / {sitrep.stats.landslide_incidents}{" "}
                    Landslide
                  </p>
                </div>
                <div className="rounded-lg bg-slate-950 p-3">
                  <span className="text-slate-400">Awaiting Verification</span>
                  <p className="mt-1 font-bold text-amber-400">
                    {sitrep.stats.pending_verification}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-950 p-3">
                  <span className="text-slate-400">Reported Road Blockages</span>
                  <p className="mt-1 font-bold text-orange-400">
                    {sitrep.stats.reported_road_blockages}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-950 p-3">
                  <span className="text-slate-400">Reported Trapped People</span>
                  <p className="mt-1 font-bold text-red-400">
                    {sitrep.stats.reported_trapped_people}
                  </p>
                </div>
              </div>

              <div className="rounded-lg bg-slate-950 p-4 text-sm text-slate-200">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  Situation Overview
                </h3>
                <p className="mt-1.5 leading-relaxed">{sitrep.report.situation_overview}</p>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-lg bg-slate-950 p-3.5 text-xs">
                  <h4 className="font-semibold text-amber-300">
                    Important Incidents Requiring Review
                  </h4>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-300">
                    {sitrep.report.important_incidents_requiring_review.length > 0 ? (
                      sitrep.report.important_incidents_requiring_review.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))
                    ) : (
                      <li>No additional flagged items.</li>
                    )}
                  </ul>
                </div>

                <div className="rounded-lg bg-slate-950 p-3.5 text-xs">
                  <h4 className="font-semibold text-sky-300">
                    Resource Shortages Mentioned
                  </h4>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-300">
                    {sitrep.report.resource_shortages_mentioned.length > 0 ? (
                      sitrep.report.resource_shortages_mentioned.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))
                    ) : (
                      <li>None explicitly reported.</li>
                    )}
                  </ul>
                </div>

                <div className="rounded-lg bg-slate-950 p-3.5 text-xs">
                  <h4 className="font-semibold text-emerald-300">
                    Suggested Operator Actions
                  </h4>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-300">
                    {sitrep.report.suggested_operator_actions.length > 0 ? (
                      sitrep.report.suggested_operator_actions.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))
                    ) : (
                      <li>Continue verifying incoming reports.</li>
                    )}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Full Incident List */}
        <section className="rounded-xl border border-slate-800 bg-slate-900">
          <div className="border-b border-slate-800 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-white">
              Incident Queue ({incidents.length})
            </h2>
          </div>

          <div className="divide-y divide-slate-800">
            {incidents.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No incidents found. Citizens can submit reports at{" "}
                <Link href="/report" className="text-sky-400 underline">
                  /report
                </Link>
                .
              </div>
            ) : (
              incidents.map((inc) => (
                <div
                  key={inc.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-900/70"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/incidents/${inc.id}`}
                        className="text-sm font-semibold text-white hover:text-sky-400"
                      >
                        {inc.title}
                      </Link>
                      {inc.is_simulated && (
                        <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-indigo-300">
                          Simulated Demo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-2">
                      {inc.ai_analysis?.summary || inc.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                      <span className="capitalize">Type: {inc.incident_type}</span>
                      {inc.address && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {inc.address}
                        </span>
                      )}
                      <span>
                        {new Date(inc.created_at).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {inc.confirmed_severity ? (
                      <SeverityBadge severity={inc.confirmed_severity} source="human" />
                    ) : (
                      <SeverityBadge
                        severity={inc.ai_analysis?.suggested_severity || "medium"}
                        source="ai"
                      />
                    )}
                    <StatusBadge status={inc.status} />
                    <Link
                      href={`/incidents/${inc.id}`}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-500"
                    >
                      Review &amp; Act
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
