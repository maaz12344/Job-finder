"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, ExternalLink, MapPin, Search } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/api";
import type { JobListing, JobListResponse, SupportedCountry } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function JobsPage() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [countries, setCountries] = useState<SupportedCountry[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("");
  const [workplaceType, setWorkplaceType] = useState("");
  const [employmentType, setEmploymentType] = useState("");

  useEffect(() => {
    apiFetch<SupportedCountry[]>("/countries")
      .then(setCountries)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user?.role === "candidate") {
      apiFetch<JobListing[]>("/jobs/saved")
        .then((list) => setSavedIds(new Set(list.map((j) => j.id))))
        .catch(() => {});
    }
  }, [user]);

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), page_size: "12" });
      if (query.trim()) params.set("query", query.trim());
      if (country) params.set("country", country);
      if (workplaceType) params.set("workplace_type", workplaceType);
      if (employmentType) params.set("employment_type", employmentType);

      const data = await apiFetch<JobListResponse>(`/jobs?${params.toString()}`);
      setJobs(data.items);
      setTotal(data.total);
    } catch {
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, [page, query, country, workplaceType, employmentType]);

  useEffect(() => {
    void fetchJobs();
  }, [fetchJobs]);

  const toggleSave = async (jobId: string) => {
    if (!user || user.role !== "candidate") return;
    const isSaved = savedIds.has(jobId);
    try {
      await apiFetch(`/jobs/${jobId}/save`, { method: isSaved ? "DELETE" : "POST" });
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (isSaved) next.delete(jobId);
        else next.add(jobId);
        return next;
      });
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Global Job Discovery</h1>
          <p className="text-sm text-slate-600">
            Normalized opportunities collected from Greenhouse, Lever, Ashby, and verified boards.
          </p>
        </div>
        <span className="text-sm text-slate-500">{total} active listings</span>
      </div>

      <Card className="mt-6">
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              className="pl-9"
              placeholder="Search title, company, or skill..."
              value={query}
              onChange={(e) => {
                setPage(1);
                setQuery(e.target.value);
              }}
            />
          </div>
          <select
            value={country}
            onChange={(e) => {
              setPage(1);
              setCountry(e.target.value);
            }}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="">All Countries</option>
            {countries.map((c) => (
              <option key={c.code} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={workplaceType}
            onChange={(e) => {
              setPage(1);
              setWorkplaceType(e.target.value);
            }}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="">Any Workplace</option>
            <option value="remote">Remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="on_site">On-site</option>
          </select>
          <select
            value={employmentType}
            onChange={(e) => {
              setPage(1);
              setEmploymentType(e.target.value);
            }}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="">Any Employment</option>
            <option value="full_time">Full-time</option>
            <option value="part_time">Part-time</option>
            <option value="contract">Contract</option>
            <option value="internship">Internship</option>
          </select>
        </CardContent>
      </Card>

      <div className="mt-6 space-y-4">
        {loading ? (
          <p className="text-sm text-slate-500">Loading job listings...</p>
        ) : jobs.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              No matching job listings found. Try adjusting filters or syncing company boards from
              the Admin Console.
            </CardContent>
          </Card>
        ) : (
          jobs.map((job) => (
            <Card key={job.id} className="transition-shadow hover:shadow-md">
              <CardContent className="flex flex-wrap items-start justify-between gap-4 p-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/jobs/${job.id}`}
                      className="text-lg font-semibold text-slate-900 hover:text-blue-600"
                    >
                      {job.title}
                    </Link>
                    <Badge variant="secondary" className="capitalize">
                      {job.workplace_type.replace("_", "-")}
                    </Badge>
                    <Badge variant="outline" className="capitalize">
                      {job.source_name}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-700">{job.company_name}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {job.location || job.country || "Location unspecified"}
                    </span>
                    {job.salary_min && (
                      <span>
                        {job.salary_currency || "USD"} {job.salary_min.toLocaleString()}
                        {job.salary_max ? ` - ${job.salary_max.toLocaleString()}` : "+"}
                      </span>
                    )}
                  </div>
                  {job.required_skills.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {job.required_skills.slice(0, 8).map((skill) => (
                        <Badge key={skill} variant="secondary">
                          {skill}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {user?.role === "candidate" && (
                    <Button
                      variant={savedIds.has(job.id) ? "default" : "outline"}
                      size="sm"
                      onClick={() => void toggleSave(job.id)}
                    >
                      <Bookmark className="mr-1 h-4 w-4" />
                      {savedIds.has(job.id) ? "Saved" : "Save"}
                    </Button>
                  )}
                  <a href={job.application_url} target="_blank" rel="noreferrer">
                    <Button variant="outline" size="sm">
                      Apply
                      <ExternalLink className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </a>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {total > 12 && (
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <span className="text-sm text-slate-600">Page {page}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={page * 12 >= total}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
