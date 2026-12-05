import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Languages,
  LayoutDashboard,
  MapPin,
  Mic,
  ShieldAlert,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar variant="light" />

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-900 text-white">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-red-500/40 bg-red-500/10 px-3 py-1 text-xs font-semibold text-red-300">
                <ShieldAlert className="h-3.5 w-3.5" />
                Nepal Flood &amp; Landslide Intelligence Platform
              </div>
              <h1 className="mt-5 text-4xl font-extrabold tracking-tight sm:text-5xl">
                SAJAG AI
              </h1>
              <p className="mt-3 text-xl font-medium text-sky-300 sm:text-2xl">
                See the danger. Understand the emergency. Coordinate the response.
              </p>
              <p className="mt-5 text-base leading-relaxed text-slate-300 sm:text-lg">
                Sajag AI connects citizens in flood- and landslide-prone regions of Nepal with
                emergency responders. Submit reports in Nepali or English by text or voice with
                photos and GPS coordinates—Gemini AI extracts structured triage intelligence so
                human operators can verify faster and coordinate rescue teams.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  href="/report"
                  className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-red-600/25 transition hover:bg-red-700"
                >
                  <AlertTriangle className="h-4 w-4" />
                  Report Emergency
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-800/80 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-slate-800"
                >
                  <LayoutDashboard className="h-4 w-4 text-sky-400" />
                  Emergency Dashboard
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Disclaimer Banner */}
        <section className="border-b border-amber-200 bg-amber-50">
          <div className="mx-auto flex max-w-7xl items-start gap-3 px-4 py-4 text-sm text-amber-950 sm:px-6">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <p>
              <strong>Assistance Tool Disclaimer:</strong> Sajag AI is an AI-assisted disaster
              reporting and decision-support tool, <strong>not</strong> an official government
              emergency authority. All AI assessments require human operator verification before
              action. In a life-threatening emergency in Nepal, always contact official emergency
              services directly (Nepal Police: <strong>100</strong>, Armed Police Force:{" "}
              <strong>1114</strong>, National Emergency Operation Center: <strong>1149</strong>).
            </p>
          </div>
        </section>

        {/* How It Works */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              How Sajag AI Works
            </h2>
            <p className="mt-2 text-slate-600">
              End-to-end citizen-to-responder coordination built for real-world Nepali terrain and
              multilingual reporting.
            </p>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: "01",
                title: "Citizen Submits Report",
                desc: "Describe a flood or landslide in Nepali or English—typed or spoken—along with an optional photo and GPS coordinates.",
              },
              {
                step: "02",
                title: "Gemini Multimodal Triage",
                desc: "Gemini analyzes the text and image together to extract trapped counts, road blockages, needed aid, and missing details.",
              },
              {
                step: "03",
                title: "Human Verification",
                desc: "Responders inspect AI insights alongside the original report and photograph, verify accuracy, and confirm severity.",
              },
              {
                step: "04",
                title: "Team Dispatch & Briefings",
                desc: "Operators assign rescue teams to verified incidents and generate AI-assisted situation reports from live database records.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <span className="inline-block rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
                  Step {item.step}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section className="border-t border-slate-200 bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Core Capabilities
            </h2>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {[
                {
                  icon: Languages,
                  title: "Nepali & English Support",
                  desc: "Understands Devanagari Nepali, Romanized Nepali, English, and mixed Nepali-English while preserving original citizen text.",
                },
                {
                  icon: Mic,
                  title: "Voice Reporting & Review",
                  desc: "Optional microphone recording with Gemini speech-to-text, English translation, and citizen transcript confirmation.",
                },
                {
                  icon: Bot,
                  title: "Safety-First Gemini AI",
                  desc: "Never fabricates casualties or coordinates, separates observations from reported facts, and always requires human review.",
                },
                {
                  icon: MapPin,
                  title: "Interactive Nepal Map",
                  desc: "Live severity-coded incident pins centered on Nepal with Google Maps JS API and automatic OpenStreetMap fallback.",
                },
                {
                  icon: CheckCircle2,
                  title: "Distinct AI vs. Human Review",
                  desc: "Operators can verify, reject, override severity, update incident status, and track missing information clearly.",
                },
                {
                  icon: Users,
                  title: "Rescue Team Coordination",
                  desc: "Manage search & rescue, medical, flood boat, and road-clearance units with live deployment tracking.",
                },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-slate-900">{feat.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">{feat.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-100 py-8 text-center text-xs text-slate-600">
        SAJAG AI — Google DevFest MVP &bull; Decision-support assistance tool, not an official
        emergency authority.
      </footer>
    </div>
  );
}
