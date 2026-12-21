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
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <section className="mx-auto max-w-3xl text-center">
        <span className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3.5 py-1 text-xs font-semibold text-blue-700">
          <Sparkles className="h-3.5 w-3.5" />
          Local-AI Powered with Ollama & pgvector
        </span>
        <h1 className="mt-6 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
          Global Job Discovery &amp; Application Automation
        </h1>
        <p className="mt-4 text-lg text-slate-600">
          Discover verified opportunities across 10+ global markets, match your resume
          semantically using local LLMs, and submit candidate-approved applications with full
          transparency.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <Link href="/register">
            <Button size="lg">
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

      <section className="mt-16 grid gap-6 md:grid-cols-3">
        <Card>
          <CardContent>
            <Globe2 className="h-8 w-8 text-blue-600" />
            <h3 className="mt-4 text-lg font-semibold">Multi-Market Discovery</h3>
            <p className="mt-2 text-sm text-slate-600">
              Collects normalized listings from Greenhouse, Lever, Ashby, and permitted company
              career pages across major global hubs.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Sparkles className="h-8 w-8 text-indigo-600" />
            <h3 className="mt-4 text-lg font-semibold">Hybrid AI Matching</h3>
            <p className="mt-2 text-sm text-slate-600">
              Combines Ollama embeddings, pgvector similarity, skill overlap, experience, salary,
              and work authorization compatibility.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <ShieldCheck className="h-8 w-8 text-emerald-600" />
            <h3 className="mt-4 text-lg font-semibold">Human-in-the-Loop Control</h3>
            <p className="mt-2 text-sm text-slate-600">
              Every generated email and career-page application requires your explicit approval
              before submission. No fabricated details.
            </p>
          </CardContent>
        </Card>
      </section>

      <section className="mt-16 rounded-2xl border border-slate-200 bg-white p-8">
        <h2 className="text-xl font-semibold text-slate-900">Supported Job Markets</h2>
        <div className="mt-4 flex flex-wrap gap-2.5">
          {MARKETS.map((market) => (
            <span
              key={market}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {market}
            </span>
          ))}
        </div>
      </section>

      <footer className="mt-20 flex flex-wrap items-center justify-between border-t border-slate-200 pt-8 text-sm text-slate-500">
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
