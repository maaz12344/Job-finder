import Link from "next/link";
import { ArrowRight, CheckCircle2, Globe2, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const MARKETS = [
  "India",
  "United States",
  "United Kingdom",
  "Canada",
  "Germany",
  "Netherlands",
  "Australia",
  "Singapore",
  "UAE",
  "Worldwide Remote",
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <section className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-600">
          Local-AI Powered · Ollama &amp; pgvector
        </p>
        <h1 className="mt-4 text-balance text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
          Enterprise Job Discovery &amp; Application Automation
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
          Discover verified roles across 10 global markets, rank fit using hybrid semantic matching,
          and dispatch candidate-approved applications with full control.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/register">
            <Button variant="primary" size="lg">
              Create Candidate Account
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
          <Link href="/features">
            <Button variant="outline" size="lg">
              Explore Platform
            </Button>
          </Link>
        </div>
      </section>

      <section className="mt-14 grid gap-6 md:grid-cols-3">
        <Card>
          <CardContent>
            <Globe2 className="h-7 w-7 text-blue-600" />
            <h3 className="mt-4 text-lg font-semibold text-slate-900">Multi-Market Discovery</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Collects normalized listings from Greenhouse, Lever, Ashby, and permitted company
              career pages across major global hubs.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Sparkles className="h-7 w-7 text-blue-600" />
            <h3 className="mt-4 text-lg font-semibold text-slate-900">Hybrid AI Matching</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Combines Ollama embeddings, pgvector similarity, skill overlap, experience, salary,
              and work authorization compatibility.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <ShieldCheck className="h-7 w-7 text-emerald-600" />
            <h3 className="mt-4 text-lg font-semibold text-slate-900">Human-in-the-Loop Control</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Every tailored outreach email and career-page mapping requires your explicit approval
              before submission. No fabricated details.
            </p>
          </CardContent>
        </Card>
      </section>

      <section className="mt-12 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <h2 className="text-lg font-semibold text-slate-900">Supported Global Markets</h2>
          <span className="text-xs text-slate-500">10 active regions · configurable by Admin</span>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 md:grid-cols-5">
          {MARKETS.map((market) => (
            <div
              key={market}
              className="flex items-center gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span className="truncate">{market}</span>
            </div>
          ))}
        </div>
      </section>

      <footer className="mt-16 flex flex-wrap items-center justify-between border-t border-slate-200 pt-6 text-sm text-slate-500">
        <p>GlobalHire AI Platform</p>
        <div className="flex gap-6">
          <Link href="/privacy" className="hover:text-slate-900">
            Privacy Policy
          </Link>
          <Link href="/terms" className="hover:text-slate-900">
            Terms &amp; Conditions
          </Link>
        </div>
      </footer>
    </div>
  );
}
