"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, ShieldAlert } from "lucide-react";

interface PublicHeaderProps {
  mode?: "reporter" | "responder";
  userEmail?: string | null;
  onLogout?: () => void;
}

export function PublicHeader({
  mode = "reporter",
  userEmail,
  onLogout,
}: PublicHeaderProps) {
  const pathname = usePathname();

  if (mode === "reporter") {
    return (
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600 text-white">
              <ShieldAlert className="h-4 w-4" />
            </span>
            <span className="text-base font-bold tracking-tight text-slate-900">
              Sajag AI
            </span>
          </Link>

          <Link
            href="/dashboard"
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            Responder Portal
          </Link>
        </div>
      </header>
    );
  }

  const links = [
    { href: "/", label: "Report Emergency" },
    { href: "/dashboard", label: "Dashboard" },
    { href: "/authorities", label: "Authorities" },
  ];

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600 text-white">
            <ShieldAlert className="h-4 w-4" />
          </span>
          <div>
            <span className="block text-sm font-bold text-slate-900">Sajag AI</span>
            <span className="block text-[11px] text-slate-500">Responder Coordination</span>
          </div>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <nav className="flex items-center gap-1">
            {links.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {userEmail && onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              title={`Signed in as ${userEmail}`}
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
