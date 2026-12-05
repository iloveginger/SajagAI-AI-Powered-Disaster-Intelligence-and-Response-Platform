"use client";

import React, { useEffect, useMemo, useRef } from "react";
import type { Incident } from "@/types";

const NEPAL_CENTER: [number, number] = [28.3949, 84.124];

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function pinColor(inc: Incident): string {
  if (inc.status === "resolved") return "#16a34a";
  const sev = (inc.confirmed_severity || inc.ai_suggested_severity || "medium").toLowerCase();
  if (sev === "critical") return "#dc2626";
  if (sev === "high") return "#ea580c";
  if (sev === "medium") return "#d97706";
  return "#0284c7";
}

export function ResponderMap({
  incidents,
  height = 340,
}: {
  incidents: Incident[];
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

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
    let cancelled = false;
    let map: import("leaflet").Map | null = null;

    (async () => {
      const L = await import("leaflet");
      if (cancelled || !containerRef.current) return;

      const center: [number, number] =
        mappable.length > 0
          ? [mappable[0].latitude as number, mappable[0].longitude as number]
          : NEPAL_CENTER;

      map = L.map(containerRef.current, {
        center,
        zoom: mappable.length === 1 ? 12 : mappable.length > 1 ? 8 : 7,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map);

      const bounds: [number, number][] = [];
      for (const inc of mappable) {
        const lat = inc.latitude as number;
        const lng = inc.longitude as number;
        bounds.push([lat, lng]);

        const marker = L.circleMarker([lat, lng], {
          radius: 9,
          fillColor: pinColor(inc),
          color: "#ffffff",
          weight: 2,
          opacity: 1,
          fillOpacity: 0.92,
        }).addTo(map);

        const sev = (inc.confirmed_severity || inc.ai_suggested_severity || "medium").toUpperCase();
        marker.bindPopup(
          `<div style="min-width:190px;font-family:sans-serif;color:#0f172a;">
            <div style="font-weight:700;font-size:13px;text-transform:capitalize;">${escapeHtml(
              inc.incident_type
            )} &bull; ${escapeHtml(sev)}</div>
            <div style="font-size:12px;margin-top:4px;">${escapeHtml(
              inc.resolved_address || `${lat.toFixed(4)}, ${lng.toFixed(4)}`
            )}</div>
            <a href="/incidents/${encodeURIComponent(
              inc.id
            )}" style="display:inline-block;margin-top:6px;color:#0284c7;font-weight:600;font-size:12px;">Open incident &rarr;</a>
          </div>`
        );
      }

      if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 12 });
      }
    })();

    return () => {
      cancelled = true;
      if (map) map.remove();
    };
  }, [mappable]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 text-xs text-slate-600">
        <span className="font-semibold text-slate-800">
          Incident Map ({mappable.length} geolocated)
        </span>
        <span className="text-slate-500">OpenStreetMap</span>
      </div>
      <div ref={containerRef} style={{ height }} className="w-full bg-slate-100" />
    </div>
  );
}
