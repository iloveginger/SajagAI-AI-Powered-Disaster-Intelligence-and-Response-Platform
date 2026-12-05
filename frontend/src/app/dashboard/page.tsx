"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { DeliveryBadge, SeverityBadge, StatusBadge } from "@/components/Badges";
import { ResponderLoginGate } from "@/components/ResponderLoginGate";

const ResponderMap = dynamic(
  () => import("@/components/ResponderMap").then((mod) => mod.ResponderMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-80 w-full bg-slate-100 flex items-center justify-center text-sm text-slate-500 rounded-lg">
        Loading response map...
      </div>
    ),
  }
);
import {
  clearSession,
  fetchDashboardStats,
  fetchIncidents,
  fetchRecentNotifications,
  generateSituationSummary,
  getStoredSession,
} from "@/lib/api";
import type {
  AuthSession,
  DashboardStats,
  Incident,
  NotificationRecord,
  SituationSummary,
} from "@/types";

export default function ResponderDashboardPage() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [checkedAuth, setCheckedAuth] = useState(false);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [summary, setSummary] = useState<SituationSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  useEffect(() => {
    setSession(getStoredSession());
    setCheckedAuth(true);
  }, []);

  const loadData = useCallback(async () => {
    if (!session) return;
    try {
      const [statsRes, incRes, notifRes] = await Promise.all([
        fetchDashboardStats(),
        fetchIncidents({
          status: statusFilter,
          incident_type: typeFilter,
          search,
        }),
        fetchRecentNotifications(),
      ]);
      setStats(statsRes);
      setIncidents(incRes);
      setNotifications(notifRes.slice(0, 8));
      setError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load dashboard.";
      setError(msg);
      if (!getStoredSession()) {
        setSession(null);
      }
    } finally {
      setLoading(false);
    }
  }, [session, statusFilter, typeFilter, search]);

  useEffect(() => {
    if (!session) return;
    loadData();
    const timer = setInterval(loadData, 8000);
    return () => clearInterval(timer);
  }, [session, loadData]);

  async function handleGenerateSummary() {
    setSummaryLoading(true);
    try {
      const data = await generateSituationSummary();
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate summary.");
    } finally {
      setSummaryLoading(false);
    }
  }

  function handleLogout() {
    clearSession();
    setSession(null);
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

  const statItems = [
    { label: "Active Incidents", value: stats?.total_active_incidents ?? 0, tone: "text-slate-900" },
    { label: "New Incidents", value: stats?.new_incidents ?? 0, tone: "text-orange-600" },
    { label: "Critical", value: stats?.critical_incidents ?? 0, tone: "text-red-600" },
    {
      label: "Awaiting Acknowledgement",
      value: stats?.awaiting_acknowledgement ?? 0,
      tone: "text-amber-700",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <PublicHeader
        mode="responder"
        userEmail={session.user_email}
        onLogout={handleLogout}
      />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Responder Dashboard</h1>
            <p className="text-xs text-slate-500">
              Live incident intake, automated authority matching, and delivery tracking.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleGenerateSummary}
              disabled={summaryLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-60"
            >
              {summaryLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              AI Situation Summary
            </button>
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Stats */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {statItems.map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <p className="text-xs font-medium text-slate-500">{item.label}</p>
              <p className={`mt-1.5 text-2xl font-bold ${item.tone}`}>{item.value}</p>
            </div>
          ))}
        </section>

        {summary && (
          <section className="rounded-xl border border-sky-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold text-sky-800">
                AI Operational Summary (Verify against stored incidents)
              </span>
              <span>{new Date(summary.generated_at).toLocaleTimeString()}</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-800">{summary.summary}</p>
          </section>
        )}

        {/* Map + Notification Feed */}
        <section className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <ResponderMap incidents={incidents} />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Bell className="h-4 w-4 text-sky-600" />
              Notification History
            </h2>
            <div className="mt-3 space-y-2.5">
              {notifications.length === 0 ? (
                <p className="py-6 text-xs text-slate-500">No notifications recorded yet.</p>
              ) : (
                notifications.map((n) => (
                  <Link
                    key={n.id}
                    href={`/incidents/${n.incident_id}`}
                    className="block rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs transition hover:border-slate-300"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 truncate">
                        {n.authority?.organization_name || n.recipient}
                      </span>
                      <DeliveryBadge
                        status={n.delivery_status}
                        isSimulated={n.is_simulated}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Channel: <strong className="uppercase">{n.channel}</strong> &bull;{" "}
                      {n.recipient}
                    </p>
                  </Link>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Incident List */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
            <h2 className="text-sm font-bold text-slate-900">
              Incidents ({incidents.length})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search location or report..."
                  className="rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="all">All types</option>
                <option value="landslide">Landslide</option>
                <option value="flood">Flood</option>
                <option value="earthquake">Earthquake</option>
                <option value="fire">Fire</option>
                <option value="other">Other</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="all">All statuses</option>
                <option value="new">New</option>
                <option value="pending_review">Pending review</option>
                <option value="acknowledged">Acknowledged</option>
                <option value="investigating">Investigating</option>
                <option value="responding">Responding</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading incidents...
            </div>
          ) : incidents.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No incidents match your filters.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {incidents.map((inc) => {
                const acked = inc.assignments.some((a) => Boolean(a.acknowledged_at));
                return (
                  <div
                    key={inc.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/incidents/${inc.id}`}
                          className="text-sm font-bold capitalize text-slate-900 hover:text-sky-700"
                        >
                          {inc.incident_type} &mdash;{" "}
                          {inc.resolved_address || "Location unconfirmed"}
                        </Link>
                        {inc.is_simulated && (
                          <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                            DEMO
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 line-clamp-2">
                        {inc.ai_summary || inc.original_description}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {inc.latitude != null && inc.longitude != null
                            ? `${inc.latitude.toFixed(4)}, ${inc.longitude.toFixed(4)}`
                            : "No GPS"}
                        </span>
                        <span>{new Date(inc.reported_at).toLocaleString()}</span>
                        <span>Notified: {inc.assignments.length} unit(s)</span>
                        {acked && (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" />
                            Acknowledged
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {inc.confirmed_severity ? (
                        <SeverityBadge severity={inc.confirmed_severity} source="human" />
                      ) : (
                        <SeverityBadge
                          severity={inc.ai_suggested_severity || "medium"}
                          source="ai"
                        />
                      )}
                      <StatusBadge status={inc.status} />
                      <Link
                        href={`/incidents/${inc.id}`}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        Open
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
