"use client";

import React, { useEffect, useRef } from "react";

const NEPAL_CENTER: [number, number] = [27.7172, 85.324];

export function LocationPinPicker({
  latitude,
  longitude,
  onSelect,
}: {
  latitude: number | null;
  longitude: number | null;
  onSelect: (lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    let map: import("leaflet").Map | null = null;
    let marker: import("leaflet").CircleMarker | null = null;

    (async () => {
      const L = await import("leaflet");
      if (cancelled || !containerRef.current) return;

      const start: [number, number] =
        latitude !== null && longitude !== null ? [latitude, longitude] : NEPAL_CENTER;

      map = L.map(containerRef.current, {
        center: start,
        zoom: latitude !== null && longitude !== null ? 12 : 7,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
        maxZoom: 18,
      }).addTo(map);

      if (latitude !== null && longitude !== null) {
        marker = L.circleMarker([latitude, longitude], {
          radius: 9,
          fillColor: "#0284c7",
          color: "#ffffff",
          weight: 2,
          fillOpacity: 0.95,
        }).addTo(map);
      }

      map.on("click", (ev: import("leaflet").LeafletMouseEvent) => {
        const { lat, lng } = ev.latlng;
        if (marker && map) {
          marker.setLatLng([lat, lng]);
        } else if (map) {
          marker = L.circleMarker([lat, lng], {
            radius: 9,
            fillColor: "#0284c7",
            color: "#ffffff",
            weight: 2,
            fillOpacity: 0.95,
          }).addTo(map);
        }
        onSelect(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
      });
    })();

    return () => {
      cancelled = true;
      if (map) map.remove();
    };
  }, [latitude, longitude, onSelect]);

  return (
    <div className="overflow-hidden rounded-lg border border-slate-300">
      <div className="border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
        Tap the map to drop an approximate pin
      </div>
      <div ref={containerRef} className="h-52 w-full bg-slate-100" />
    </div>
  );
}
