"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, MapPin, Plus, ShieldCheck } from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { ResponderLoginGate } from "@/components/ResponderLoginGate";
import {
  clearSession,
  createAuthority,
  fetchAuthorities,
  fetchNearbyAuthorities,
  getStoredSession,
} from "@/lib/api";
import type { AuthSession, Authority, NearbyAuthorityMatch } from "@/types";

export default function AuthoritiesPage() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [checkedAuth, setCheckedAuth] = useState(false);

  const [authorities, setAuthorities] = useState<Authority[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Nearby test lookup
  const [testLat, setTestLat] = useState("27.7915");
  const [testLng, setTestLng] = useState("85.8812");
  const [testType, setTestType] = useState("landslide");
  const [matches, setMatches] = useState<NearbyAuthorityMatch[] | null>(null);

  // Add authority form
  const [orgName, setOrgName] = useState("");
  const [orgType, setOrgType] = useState("disaster_management");
  const [phone, setPhone] = useState("");
  const [serviceArea, setServiceArea] = useState("");
  const [lat, setLat] = useState("27.7172");
  const [lng, setLng] = useState("85.3240");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setSession(getStoredSession());
    setCheckedAuth(true);
  }, []);

  const loadAuthorities = useCallback(async () => {
    if (!session) return;
    try {
      const list = await fetchAuthorities();
      setAuthorities(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load authorities.");
      if (!getStoredSession()) setSession(null);
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    if (session) loadAuthorities();
  }, [session, loadAuthorities]);

  async function handleTestNearby(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetchNearbyAuthorities(Number(testLat), Number(testLng), testType);
      setMatches(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nearby lookup failed.");
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setFeedback(null);
    try {
      await createAuthority({
        organization_name: orgName.trim(),
        organization_type: orgType,
        phone_number: phone.trim(),
        sms_enabled: true,
        latitude: Number(lat),
        longitude: Number(lng),
        service_area: serviceArea.trim(),
        service_radius_km: 50,
        supported_incident_types: ["landslide", "flood", "earthquake", "fire", "other"],
        is_verified: true,
        is_demo: false,
      });
      setOrgName("");
      setPhone("");
      setServiceArea("");
      setFeedback("Authority added to verified registry.");
      await loadAuthorities();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add authority.");
    } finally {
      setCreating(false);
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
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Verified Authorities Registry</h1>
          <p className="text-xs text-slate-500">
            Demo entries are clearly marked DEMO DATA with test phone numbers. Import verified
            Nepalese organizations here for live dispatch.
          </p>
        </div>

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

        {/* Test Nearby Matcher */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <MapPin className="h-4 w-4 text-sky-600" />
            Test Authority Matching by Coordinates
          </h2>
          <form onSubmit={handleTestNearby} className="mt-3 grid gap-3 sm:grid-cols-4">
            <input
              type="number"
              step="any"
              value={testLat}
              onChange={(e) => setTestLat(e.target.value)}
              placeholder="Latitude"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              type="number"
              step="any"
              value={testLng}
              onChange={(e) => setTestLng(e.target.value)}
              placeholder="Longitude"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <select
              value={testType}
              onChange={(e) => setTestType(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="landslide">Landslide</option>
              <option value="flood">Flood</option>
              <option value="fire">Fire</option>
              <option value="earthquake">Earthquake</option>
              <option value="other">Other</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              Find Nearest Authorities
            </button>
          </form>

          {matches && (
            <div className="mt-4 space-y-2">
              {matches.length === 0 ? (
                <p className="text-xs text-amber-700">
                  No verified authorities matched these coordinates.
                </p>
              ) : (
                matches.map((m) => (
                  <div
                    key={m.authority.id}
                    className="rounded-lg border border-sky-200 bg-sky-50/50 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span>{m.authority.organization_name}</span>
                      <span>{m.distance_km} km away</span>
                    </div>
                    <p className="mt-1 text-slate-600">{m.selection_reason}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </section>

        {/* Add Verified Authority */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Plus className="h-4 w-4 text-slate-700" />
            Add Verified Authority
          </h2>
          <form onSubmit={handleCreate} className="mt-3 grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Organization name"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <select
              value={orgType}
              onChange={(e) => setOrgType(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="disaster_management">Disaster Management</option>
              <option value="police">Police</option>
              <option value="fire_rescue">Fire &amp; Rescue</option>
              <option value="medical">Medical Response</option>
              <option value="rescue">Search &amp; Rescue</option>
            </select>
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Verified SMS phone (+977-...)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={serviceArea}
              onChange={(e) => setServiceArea(e.target.value)}
              placeholder="Service area (e.g., Lalitpur)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              type="number"
              step="any"
              required
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              placeholder="Latitude"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              type="number"
              step="any"
              required
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              placeholder="Longitude"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 sm:col-span-3 sm:w-fit"
            >
              {creating ? "Saving..." : "Save Verified Authority"}
            </button>
          </form>
        </section>

        {/* Directory */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-3">
            <h2 className="text-sm font-bold text-slate-900">
              Registered Authorities ({authorities.length})
            </h2>
          </div>
          {loading ? (
            <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading authorities...
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {authorities.map((auth) => (
                <div
                  key={auth.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">{auth.organization_name}</span>
                      {auth.is_demo && (
                        <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                          DEMO DATA
                        </span>
                      )}
                      {auth.is_verified && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <ShieldCheck className="h-3 w-3" />
                          Verified
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-slate-500">
                      Type: {auth.organization_type} &bull; Area: {auth.service_area} (
                      {auth.service_radius_km} km) &bull; Phone: {auth.phone_number}
                    </p>
                  </div>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium capitalize text-slate-700">
                    {auth.availability_status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
