import React from "react";

const SEVERITY_CLASSES: Record<string, string> = {
  critical: "border-red-200 bg-red-50 text-red-700",
  high: "border-orange-200 bg-orange-50 text-orange-700",
  medium: "border-amber-200 bg-amber-50 text-amber-800",
  low: "border-teal-200 bg-teal-50 text-teal-700",
};

const STATUS_CLASSES: Record<string, string> = {
  new: "border-orange-200 bg-orange-50 text-orange-700",
  pending_review: "border-amber-200 bg-amber-50 text-amber-800",
  acknowledged: "border-sky-200 bg-sky-50 text-sky-700",
  investigating: "border-sky-200 bg-sky-50 text-sky-700",
  responding: "border-teal-200 bg-teal-50 text-teal-700",
  resolved: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

const DELIVERY_CLASSES: Record<string, string> = {
  sent: "border-sky-200 bg-sky-50 text-sky-700",
  delivered: "border-emerald-200 bg-emerald-50 text-emerald-700",
  acknowledged: "border-emerald-200 bg-emerald-50 text-emerald-700",
  simulated_sent: "border-teal-200 bg-teal-50 text-teal-800",
  failed: "border-red-200 bg-red-50 text-red-700",
  pending: "border-slate-200 bg-slate-100 text-slate-600",
};

export function SeverityBadge({
  severity,
  source = "ai",
}: {
  severity?: string | null;
  source?: "ai" | "human";
}) {
  const key = (severity || "medium").toLowerCase();
  const cls = SEVERITY_CLASSES[key] || SEVERITY_CLASSES.medium;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold capitalize ${cls}`}
    >
      <span>{key}</span>
      <span className="font-normal opacity-75">
        {source === "ai" ? "(AI)" : "(Confirmed)"}
      </span>
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const key = (status || "new").toLowerCase();
  const cls = STATUS_CLASSES[key] || STATUS_CLASSES.new;
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold capitalize ${cls}`}
    >
      {key.replaceAll("_", " ")}
    </span>
  );
}

export function DeliveryBadge({
  status,
  isSimulated,
}: {
  status: string;
  isSimulated?: boolean;
}) {
  const key = (status || "pending").toLowerCase();
  const cls = DELIVERY_CLASSES[key] || DELIVERY_CLASSES.pending;
  const label =
    key === "simulated_sent"
      ? "Simulated sent (Demo)"
      : isSimulated && key === "acknowledged"
        ? "Acknowledged (Demo)"
        : key.replaceAll("_", " ");
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium capitalize ${cls}`}
    >
      {label}
    </span>
  );
}
