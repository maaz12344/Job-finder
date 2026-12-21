"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ExternalLink, Mail, MapPin, RefreshCw, Sparkles } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import type { ApplicationItem, JobMatchItem } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export default function RecommendedJobsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [matches, setMatches] = useState<JobMatchItem[]>([]);
  const [appliedStatusByJob, setAppliedStatusByJob] = useState<Map<string, string>>(new Map());
  const [hideApplied, setHideApplied] = useState(false);
  const [minScore, setMinScore] = useState(0);
  const [fetching, setFetching] = useState(true);
  const [preparingId, setPreparingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadRecommendations = async () => {
    setFetching(true);
    try {
      const [data, apps] = await Promise.all([
        apiFetch<JobMatchItem[]>("/jobs/recommended?limit=50"),
        apiFetch<ApplicationItem[]>("/applications"),
      ]);
      setMatches(data);
      setAppliedStatusByJob(new Map(apps.map((a) => [a.job_id, a.status])));
    } catch {
      setMatches([]);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
      return;
    }
    if (user && user.role === "candidate") {
      void loadRecommendations();
    }
  }, [user, loading, router]);

  const handleQuickDraft = async (jobId: string) => {
    setPreparingId(jobId);
    setFeedback(null);
    try {
      await apiFetch("/applications", {
        method: "POST",
        body: JSON.stringify({ job_id: jobId, channel: "email", generate_with_ai: true }),
      });
      router.push("/dashboard/applications");
    } catch (err) {
      setFeedback(
        err instanceof ApiError
          ? err.message
          : "Could not prepare application (you may already have a draft for this role)."
      );
    } finally {
      setPreparingId(null);
    }
  };

  if (loading || !user) return null;

  const filtered = matches.filter(
    (m) => m.overall_score >= minScore && (!hideApplied || !appliedStatusByJob.has(m.job.id))
  );

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            AI Job Recommendations
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Hybrid ranking combining skills, experience, role similarity, location, and work
            authorization compatibility.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={hideApplied}
              onChange={(e) => setHideApplied(e.target.checked)}
            />
            Hide Applied ({appliedStatusByJob.size})
          </label>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs">
            <span className="font-medium text-slate-600">Min Relevance:</span>
            <select
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              className="bg-transparent font-semibold text-slate-900 focus:outline-none"
            >
              <option value={0}>All ({matches.length})</option>
              <option value={60}>60%+</option>
              <option value={75}>75%+</option>
              <option value={85}>85%+</option>
            </select>
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadRecommendations()}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh Scores
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs text-blue-900">
        Match scores measure profile-to-listing relevance only and do not indicate hiring
        probability.
      </div>

      {feedback && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {feedback}{" "}
          <Link href="/dashboard/applications" className="font-medium underline">
            Open Applications
          </Link>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {fetching ? (
          <Card className="lg:col-span-2">
            <CardContent className="py-12 text-center text-sm text-slate-500">
              Calculating hybrid match scores...
            </CardContent>
          </Card>
        ) : filtered.length === 0 ? (
          <Card className="lg:col-span-2">
            <CardContent className="py-12 text-center text-sm text-slate-500">
              No active jobs match this threshold yet. Lower the minimum score or explore{" "}
              <Link href="/jobs" className="text-blue-600 underline">
                all active jobs
              </Link>
              .
            </CardContent>
          </Card>
        ) : (
          filtered.map((m) => (
            <Card key={m.id} className="flex flex-col justify-between">
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div className="min-w-0">
                  <Link
                    href={`/jobs/${m.job.id}`}
                    className="text-base font-semibold text-slate-900 hover:text-blue-600"
                  >
                    {m.job.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {m.job.company_name} ·{" "}
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {m.job.location || m.job.country || "Remote"}
                    </span>
                  </p>
                </div>
                <div className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-center text-white">
                  <div className="text-lg font-bold tabular-nums leading-none">
                    {m.overall_score}%
                  </div>
                  <div className="mt-0.5 text-[10px] uppercase tracking-wider text-slate-300">
                    Match
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <span className="block text-slate-500">Skills</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {m.skills_score}%
                    </span>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <span className="block text-slate-500">Experience</span>
                    <span className="font-semibold text-slate-900">{m.experience_compatibility}</span>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <span className="block text-slate-500">Location</span>
                    <span className="font-semibold text-slate-900">{m.location_compatibility}</span>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-700">Matched:</span>
                    {m.matching_skills.length ? (
                      m.matching_skills.map((s) => (
                        <Badge key={s} variant="success">
                          {s}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-slate-400">None listed</span>
                    )}
                  </div>
                  {m.missing_skills.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-700">Gaps:</span>
                      {m.missing_skills.map((s) => (
                        <Badge key={s} variant="outline">
                          {s}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex gap-2">
                    {appliedStatusByJob.has(m.job.id) ? (
                      <Link href="/dashboard/applications">
                        <Button size="sm" variant="outline">
                          In Pipeline ({(appliedStatusByJob.get(m.job.id) || "").replace("_", " ")})
                        </Button>
                      </Link>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => void handleQuickDraft(m.job.id)}
                        disabled={preparingId === m.job.id}
                      >
                        <Mail className="mr-1.5 h-3.5 w-3.5" />
                        {preparingId === m.job.id ? "Drafting..." : "Draft Tailored Email"}
                      </Button>
                    )}
                    <Link href={`/jobs/${m.job.id}`}>
                      <Button size="sm" variant="outline">
                        Details
                        <ArrowRight className="ml-1 h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                  <a href={m.job.application_url} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="ghost">
                      External URL
                      <ExternalLink className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </a>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
