"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Plus, Shield, Users } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { StatusBadge } from "@/components/Badges";
import {
  assignTeamToIncident,
  createTeam,
  fetchIncidents,
  fetchTeams,
} from "@/lib/api";
import type { Incident, ResponseTeam, TeamAvailability } from "@/types";

export default function TeamsPage() {
  const [teams, setTeams] = useState<ResponseTeam[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create team form
  const [teamName, setTeamName] = useState("");
  const [teamType, setTeamType] = useState("Search & Rescue");
  const [availability, setAvailability] = useState<TeamAvailability>("available");
  const [creating, setCreating] = useState(false);

  // Assign incident map per team
  const [selectedIncidentByTeam, setSelectedIncidentByTeam] = useState<Record<string, string>>({});
  const [assigningTeamId, setAssigningTeamId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [teamList, incidentList] = await Promise.all([
        fetchTeams(),
        fetchIncidents(),
      ]);
      setTeams(teamList);
      const openIncidents = incidentList.filter(
        (i) => i.status !== "resolved" && i.status !== "rejected"
      );
      setIncidents(openIncidents);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load response teams.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateTeam(e: React.FormEvent) {
    e.preventDefault();
    if (!teamName.trim()) return;
    setCreating(true);
    setError(null);
    setFeedback(null);
    try {
      await createTeam({
        team_name: teamName.trim(),
        team_type: teamType.trim(),
        availability_status: availability,
      });
      setTeamName("");
      setFeedback("Response team added.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create response team.");
    } finally {
      setCreating(false);
    }
  }

  async function handleQuickAssign(teamId: string) {
    const incidentId = selectedIncidentByTeam[teamId] || incidents[0]?.id;
    if (!incidentId) return;
    setAssigningTeamId(teamId);
    setError(null);
    setFeedback(null);
    try {
      await assignTeamToIncident(incidentId, teamId);
      setFeedback("Team assigned to incident successfully.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Team assignment failed.");
    } finally {
      setAssigningTeamId(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar variant="dark" />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
              <Users className="h-6 w-6 text-sky-400" />
              Emergency Response Teams
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              View rescue, medical, and engineering teams and assign them to active incidents.
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">
            {error}
          </div>
        )}
        {feedback && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/60 p-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Create Team */}
        <form
          onSubmit={handleCreateTeam}
          className="rounded-xl border border-slate-800 bg-slate-900 p-4"
        >
          <h2 className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Plus className="h-4 w-4 text-sky-400" />
            Register Response Team
          </h2>
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              type="text"
              required
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Team name (e.g., Pokhara Rescue Bravo)"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500"
            />
            <input
              type="text"
              required
              value={teamType}
              onChange={(e) => setTeamType(e.target.value)}
              placeholder="Team type"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
            <select
              value={availability}
              onChange={(e) => setAvailability(e.target.value as TeamAvailability)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            >
              <option value="available">Available</option>
              <option value="deployed">Deployed</option>
              <option value="unavailable">Unavailable</option>
            </select>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
            >
              {creating ? "Creating..." : "Add Team"}
            </button>
          </div>
        </form>

        {/* Teams Grid */}
        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading response teams...
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {teams.map((team) => {
              const badgeColor =
                team.availability_status === "available"
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                  : team.availability_status === "deployed"
                    ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
                    : "bg-slate-700/40 text-slate-400 border-slate-600";

              return (
                <div
                  key={team.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900 p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="flex items-center gap-2 text-base font-bold text-white">
                          <Shield className="h-4 w-4 text-sky-400" />
                          {team.team_name}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-400">{team.team_type}</p>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${badgeColor}`}
                      >
                        {team.availability_status}
                      </span>
                    </div>

                    <div className="mt-4">
                      <span className="text-xs font-semibold text-slate-400">
                        Currently Assigned Incidents ({team.assigned_incidents.length})
                      </span>
                      {team.assigned_incidents.length === 0 ? (
                        <p className="mt-1 text-xs text-slate-500">
                          No active incident assignments.
                        </p>
                      ) : (
                        <div className="mt-2 space-y-2">
                          {team.assigned_incidents.map((inc) => (
                            <Link
                              key={inc.id}
                              href={`/incidents/${inc.id}`}
                              className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs hover:border-slate-600"
                            >
                              <span className="truncate font-medium text-slate-200">
                                {inc.title}
                              </span>
                              <StatusBadge status={inc.status} />
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {incidents.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-800 pt-3">
                      <select
                        value={selectedIncidentByTeam[team.id] || incidents[0]?.id}
                        onChange={(e) =>
                          setSelectedIncidentByTeam((prev) => ({
                            ...prev,
                            [team.id]: e.target.value,
                          }))
                        }
                        className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        {incidents.map((inc) => (
                          <option key={inc.id} value={inc.id}>
                            [{inc.status}] {inc.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={assigningTeamId === team.id}
                        onClick={() => handleQuickAssign(team.id)}
                        className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                      >
                        {assigningTeamId === team.id ? "Assigning..." : "Assign"}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
