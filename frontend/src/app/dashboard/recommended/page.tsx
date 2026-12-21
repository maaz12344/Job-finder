"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, MapPin, Sparkles } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/api";
import type { JobMatchItem } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function RecommendedJobsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [matches, setMatches] = useState<JobMatchItem[]>([]);
  const [fetching, setFetching] = useState(true);

  const loadRecommendations = async () => {
    setFetching(true);
    try {
      const data = await apiFetch<JobMatchItem[]>("/jobs/recommended");
      setMatches(data);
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

  if (loading || !user) return null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Sparkles className="h-5 w-5 text-indigo-600" />
            AI Job Recommendations
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Hybrid ranking combining skills, experience, role/semantic similarity, location, and
            work preferences.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadRecommendations()}>
          Refresh Scores
        </Button>
      </div>

      <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-800">
        Match scores indicate profile-to-listing relevance only and do not represent a hiring
        probability.
      </div>

      <div className="mt-6 space-y-4">
        {fetching ? (
          <p className="text-sm text-slate-500">Calculating hybrid match scores...</p>
        ) : matches.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              No active jobs available to match yet. Visit{" "}
              <Link href="/jobs" className="text-blue-600 underline">
                Jobs
              </Link>{" "}
              or sync company boards first.
            </CardContent>
          </Card>
        ) : (
          matches.map((m) => (
            <Card key={m.id}>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
                <div>
                  <Link
                    href={`/jobs/${m.job.id}`}
                    className="text-lg font-semibold text-slate-900 hover:text-blue-600"
                  >
                    {m.job.title}
                  </Link>
                  <p className="text-sm font-medium text-slate-700">{m.job.company_name}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5" />
                    {m.job.location || m.job.country || "Location unspecified"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-slate-900 px-3.5 py-2 text-center text-white">
                    <div className="text-xl font-bold leading-none">{m.overall_score}%</div>
                    <div className="mt-0.5 text-[10px] uppercase tracking-wider text-slate-300">
                      Relevance
                    </div>
                  </div>
                  <a href={m.job.application_url} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="outline">
                      Apply
                      <ExternalLink className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </a>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <span className="font-medium text-slate-500">Skills:</span>{" "}
                    <span className="font-semibold text-slate-900">{m.skills_score}%</span>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <span className="font-medium text-slate-500">Experience:</span>{" "}
                    <span className="font-semibold text-slate-900">{m.experience_compatibility}</span>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <span className="font-medium text-slate-500">Location:</span>{" "}
                    <span className="font-semibold text-slate-900">{m.location_compatibility}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4">
                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase text-slate-500">
                      Matching Skills
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {m.matching_skills.length ? (
                        m.matching_skills.map((s) => (
                          <Badge key={s} variant="success">
                            {s}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-slate-400">None listed</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase text-slate-500">
                      Missing Skills
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {m.missing_skills.length ? (
                        m.missing_skills.map((s) => (
                          <Badge key={s} variant="outline">
                            {s}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-slate-400">No gaps detected</span>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
