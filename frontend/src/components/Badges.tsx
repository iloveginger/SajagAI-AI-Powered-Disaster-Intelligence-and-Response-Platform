import React from "react";
import { Bot, CheckCircle2, Clock, ShieldCheck, XCircle } from "lucide-react";

const SEVERITY_STYLES: Record<string, string> = {
  critical: "bg-red-500/15 text-red-500 border-red-500/40",
  high: "bg-orange-500/15 text-orange-500 border-orange-500/40",
  medium: "bg-amber-500/15 text-amber-500 border-amber-500/40",
  low: "bg-emerald-500/15 text-emerald-500 border-emerald-500/40",
};

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-400 border-amber-500/35",
  verified: "bg-sky-500/15 text-sky-400 border-sky-500/35",
  assigned: "bg-indigo-500/15 text-indigo-400 border-indigo-500/35",
  resolved: "bg-emerald-500/15 text-emerald-400 border-emerald-500/35",
  rejected: "bg-slate-500/20 text-slate-400 border-slate-500/35",
};

export function SeverityBadge({
  severity,
  source = "ai",
}: {
  severity?: string | null;
  source?: "ai" | "human";
}) {
  const key = (severity || "medium").toLowerCase();
  const style = SEVERITY_STYLES[key] || SEVERITY_STYLES.medium;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${style}`}
    >
      {source === "ai" ? <Bot className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
      <span>{key}</span>
      <span className="opacity-75">{source === "ai" ? "(AI)" : "(Confirmed)"}</span>
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const key = (status || "pending").toLowerCase();
  const style = STATUS_STYLES[key] || STATUS_STYLES.pending;
  const Icon =
    key === "resolved"
      ? CheckCircle2
      : key === "rejected"
        ? XCircle
        : key === "verified" || key === "assigned"
          ? ShieldCheck
          : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${style}`}
    >
      <Icon className="h-3 w-3" />
      <span>{key}</span>
    </span>
  );
}
