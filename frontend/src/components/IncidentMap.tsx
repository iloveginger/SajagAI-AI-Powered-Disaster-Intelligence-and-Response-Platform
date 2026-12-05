"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { MapPin } from "lucide-react";
import type { Incident } from "@/types";

const NEPAL_CENTER = { lat: 28.3949, lng: 84.124 };
const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() || "";

function getIncidentSeverity(incident: Incident): string {
  return (
    incident.confirmed_severity ||
    incident.ai_analysis?.suggested_severity ||
    "medium"
  ).toLowerCase();
}

function getMarkerColor(incident: Incident): string {
  if (incident.status === "resolved") return "#10b981";
  if (incident.status === "rejected") return "#64748b";
  const sev = getIncidentSeverity(incident);
  if (sev === "critical") return "#ef4444";
  if (sev === "high") return "#f97316";
  if (sev === "medium") return "#eab308";
  return "#38bdf8";
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

declare global {
  interface Window {
    google?: {
      maps?: {
        Map: new (el: HTMLElement, opts: Record<string, unknown>) => unknown;
        Marker: new (opts: Record<string, unknown>) => {
          addListener: (event: string, cb: () => void) => void;
          setMap: (map: unknown) => void;
        };
        InfoWindow: new (opts?: Record<string, unknown>) => {
          setContent: (html: string) => void;
          open: (map: unknown, marker: unknown) => void;
        };
        SymbolPath: { CIRCLE: unknown };
      };
    };
  }
}

export function IncidentMap({ incidents }: { incidents: Incident[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [engine, setEngine] = useState<"google" | "leaflet">(
    GOOGLE_MAPS_KEY ? "google" : "leaflet"
  );

  const mappable = useMemo(
    () =>
      incidents.filter(
        (i) =>
          typeof i.latitude === "number" &&
          typeof i.longitude === "number" &&
          Number.isFinite(i.latitude) &&
          Number.isFinite(i.longitude)
      ),
    [incidents]
  );

  useEffect(() => {
    if (!GOOGLE_MAPS_KEY) {
      setEngine("leaflet");
      return;
    }
    if (window.google?.maps) {
      setEngine("google");
      return;
    }

    const scriptId = "sajag-google-maps-sdk";
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = scriptId;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
        GOOGLE_MAPS_KEY
      )}`;
      script.async = true;
      script.defer = true;
      script.onload = () => {
        if (window.google?.maps) {
          setEngine("google");
        } else {
          setEngine("leaflet");
        }
      };
      script.onerror = () => {
        setEngine("leaflet");
      };
      document.head.appendChild(script);
    }
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (engine === "google" && window.google?.maps) {
      const gm = window.google.maps;
      const center =
        mappable.length > 0
          ? { lat: mappable[0].latitude as number, lng: mappable[0].longitude as number }
          : NEPAL_CENTER;

      const map = new gm.Map(container, {
        center,
        zoom: mappable.length > 0 ? 8 : 7,
        mapTypeControl: false,
        streetViewControl: false,
      });

      const infoWindow = new gm.InfoWindow();
      const markers = mappable.map((inc) => {
        const marker = new gm.Marker({
          position: { lat: inc.latitude as number, lng: inc.longitude as number },
          map,
          title: inc.title,
          icon: {
            path: gm.SymbolPath.CIRCLE,
            scale: 9,
            fillColor: getMarkerColor(inc),
            fillOpacity: 0.95,
            strokeColor: "#0f172a",
            strokeWeight: 2,
          },
        });
        marker.addListener("click", () => {
          setSelectedIncident(inc);
          const sev = getIncidentSeverity(inc).toUpperCase();
          infoWindow.setContent(
            `<div style="color:#0f172a;max-width:240px;font-family:sans-serif;">
              <strong style="font-size:13px;">${escapeHtml(inc.title)}</strong>
              <div style="font-size:11px;margin-top:4px;">Type: ${escapeHtml(
                inc.incident_type
              )} | Severity: ${escapeHtml(sev)} | Status: ${escapeHtml(inc.status)}</div>
              <div style="font-size:11px;margin-top:4px;">${escapeHtml(
                inc.address || `${inc.latitude}, ${inc.longitude}`
              )}</div>
              <a href="/incidents/${encodeURIComponent(
                inc.id
              )}" style="display:inline-block;margin-top:6px;color:#dc2626;font-weight:600;font-size:12px;">Open Incident Details &rarr;</a>
            </div>`
          );
          infoWindow.open(map, marker);
        });
        return marker;
      });

      return () => {
        markers.forEach((m) => m.setMap(null));
      };
    }

    // Leaflet / OpenStreetMap fallback
    let isCancelled = false;
    let leafletMap: import("leaflet").Map | null = null;

    (async () => {
      const L = await import("leaflet");
      if (isCancelled || !containerRef.current) return;

      const center: [number, number] =
        mappable.length > 0
          ? [mappable[0].latitude as number, mappable[0].longitude as number]
          : [NEPAL_CENTER.lat, NEPAL_CENTER.lng];

      leafletMap = L.map(containerRef.current, {
        center,
        zoom: mappable.length > 0 ? 8 : 7,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(leafletMap);

      const bounds: [number, number][] = [];
      for (const inc of mappable) {
        const lat = inc.latitude as number;
        const lng = inc.longitude as number;
        bounds.push([lat, lng]);
        const color = getMarkerColor(inc);
        const sev = getIncidentSeverity(inc).toUpperCase();

        const marker = L.circleMarker([lat, lng], {
          radius: 9,
          fillColor: color,
          color: "#0f172a",
          weight: 2,
          opacity: 1,
          fillOpacity: 0.92,
        }).addTo(leafletMap);

        marker.on("click", () => setSelectedIncident(inc));
        marker.bindPopup(
          `<div style="min-width:200px;color:#0f172a;">
            <div style="font-weight:700;font-size:13px;">${escapeHtml(inc.title)}</div>
            <div style="font-size:11px;margin-top:4px;">
              Type: <b>${escapeHtml(inc.incident_type)}</b> &bull;
              Severity: <b>${escapeHtml(sev)}</b> &bull;
              Status: <b>${escapeHtml(inc.status)}</b>
            </div>
            <div style="font-size:11px;color:#475569;margin-top:3px;">${escapeHtml(
              inc.address || `${lat.toFixed(4)}, ${lng.toFixed(4)}`
            )}</div>
            <a href="/incidents/${encodeURIComponent(
              inc.id
            )}" style="display:inline-block;margin-top:6px;color:#dc2626;font-weight:600;font-size:12px;">
              View Incident Details &rarr;
            </a>
          </div>`
        );
      }

      if (bounds.length > 1) {
        leafletMap.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
      }
    })();

    return () => {
      isCancelled = true;
      if (leafletMap) {
        leafletMap.remove();
      }
    };
  }, [engine, mappable]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5 text-xs text-slate-300">
        <div className="flex items-center gap-2 font-medium">
          <MapPin className="h-4 w-4 text-red-400" />
          <span>Nepal Incident Map ({mappable.length} geolocated)</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Critical
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-orange-500" /> High
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Medium
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Resolved
          </span>
          <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
            {engine === "google" ? "Google Maps" : "OpenStreetMap Fallback"}
          </span>
        </div>
      </div>

      <div ref={containerRef} className="h-[380px] w-full bg-slate-950" />

      {selectedIncident && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-950/90 px-4 py-2.5 text-xs">
          <div>
            <span className="font-semibold text-white">{selectedIncident.title}</span>
            <span className="ml-2 text-slate-400">
              {selectedIncident.address ||
                `${selectedIncident.latitude?.toFixed(4)}, ${selectedIncident.longitude?.toFixed(4)}`}
            </span>
          </div>
          <Link
            href={`/incidents/${selectedIncident.id}`}
            className="font-semibold text-red-400 hover:text-red-300"
          >
            Open Details &rarr;
          </Link>
        </div>
      )}
    </div>
  );
}
