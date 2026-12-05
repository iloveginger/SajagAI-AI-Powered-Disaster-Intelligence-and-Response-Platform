"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, LayoutDashboard, ShieldAlert, Users } from "lucide-react";

interface NavbarProps {
  variant?: "light" | "dark";
}

export function Navbar({ variant = "light" }: NavbarProps) {
  const pathname = usePathname();
  const isDark = variant === "dark";

  const navItems = [
    { href: "/", label: "Overview", icon: ShieldAlert },
    { href: "/report", label: "Report Emergency", icon: AlertTriangle },
    { href: "/dashboard", label: "Responder Dashboard", icon: LayoutDashboard },
    { href: "/teams", label: "Response Teams", icon: Users },
  ];

  return (
    <header
      className={
        isDark
          ? "sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 text-slate-100 backdrop-blur"
          : "sticky top-0 z-30 border-b border-slate-200 bg-white/95 text-slate-900 backdrop-blur"
      }
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-600 text-white shadow-sm">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight">SAJAG AI</span>
            <span
              className={`block text-[11px] leading-none ${
                isDark ? "text-slate-400" : "text-slate-500"
              }`}
            >
              Nepal Disaster Intelligence
            </span>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);

            let classes = "";
            if (isDark) {
              classes = active
                ? "bg-slate-800 text-white border-slate-700"
                : "text-slate-300 hover:bg-slate-900 hover:text-white border-transparent";
            } else {
              classes = active
                ? "bg-slate-900 text-white border-slate-900"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 border-transparent";
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${classes}`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
