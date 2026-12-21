"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, Clock, ExternalLink, MapPin, Search } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/api";
import type { ApplicationItem, JobListing, JobListResponse, SupportedCountry } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type JobViewTab = "all" | "saved" | "recent";

export default function JobsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<JobViewTab>("all");
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [savedJobs, setSavedJobs] = useState<JobListing[]>([]);
  const [recentJobs, setRecentJobs] = useState<JobListing[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(24);
  const [loading, setLoading] = useState(true);
  const [countries, setCountries] = useState<SupportedCountry[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [appliedStatusByJob, setAppliedStatusByJob] = useState<Map<string, string>>(new Map());
  const [hideApplied, setHideApplied] = useState(false);

  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  const [skill, setSkill] = useState("");
  const [salaryMin, setSalaryMin] = useState("");
  const [workplaceType, setWorkplaceType] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [visaOnly, setVisaOnly] = useState(false);
  const [sortBy, setSortBy] = useState("published_at");

  useEffect(() => {
    apiFetch<SupportedCountry[]>("/countries")
      .then(setCountries)
      .catch(() => {});
  }, []);

  const loadCandidateLists = useCallback(async () => {
    if (user?.role !== "candidate") return;
    try {
      const [sList, rList, appList] = await Promise.all([
        apiFetch<JobListing[]>("/jobs/saved"),
        apiFetch<JobListing[]>("/jobs/recently-viewed"),
        apiFetch<ApplicationItem[]>("/applications"),
      ]);
      setSavedJobs(sList);
      setSavedIds(new Set(sList.map((j) => j.id)));
      setRecentJobs(rList);
      setAppliedStatusByJob(new Map(appList.map((a) => [a.job_id, a.status])));
    } catch {
      // ignore
    }
  }, [user?.role]);

  useEffect(() => {
    void loadCandidateLists();
  }, [loadCandidateLists]);

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    try {
      const effectivePageSize = hideApplied ? 100 : pageSize;
      const params = new URLSearchParams({
        page: String(hideApplied ? 1 : page),
        page_size: String(effectivePageSize),
        sort_by: sortBy,
      });
      if (query.trim()) params.set("query", query.trim());
      if (country) params.set("country", country);
      if (city.trim()) params.set("city", city.trim());
      if (skill.trim()) params.set("skill", skill.trim());
      if (salaryMin.trim()) params.set("salary_min", salaryMin.trim());
      if (workplaceType) params.set("workplace_type", workplaceType);
      if (employmentType) params.set("employment_type", employmentType);
      if (visaOnly) params.set("visa_sponsorship", "true");

      const data = await apiFetch<JobListResponse>(`/jobs?${params.toString()}`);
      setJobs(data.items);
      setTotal(data.total);
    } catch {
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, hideApplied, query, country, city, skill, salaryMin, workplaceType, employmentType, visaOnly, sortBy]);

  useEffect(() => {
    if (tab === "all") {
      void fetchJobs();
    }
  }, [tab, fetchJobs]);

  const toggleSave = async (jobId: string) => {
    if (!user || user.role !== "candidate") return;
    const isSaved = savedIds.has(jobId);
    try {
      await apiFetch(`/jobs/${jobId}/save`, { method: isSaved ? "DELETE" : "POST" });
      await loadCandidateLists();
    } catch {
      // ignore
    }
  };

  const rawDisplayed = tab === "saved" ? savedJobs : tab === "recent" ? recentJobs : jobs;
  const displayedJobs = hideApplied
    ? rawDisplayed.filter((j) => !appliedStatusByJob.has(j.id))
    : rawDisplayed;

  return (
    <div className={user ? "w-full space-y-6" : "mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8"}>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Global Job Discovery</h1>
          <p className="mt-1 text-sm text-slate-600">
            Normalized opportunities collected from Greenhouse, Lever, Ashby, and verified employers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={tab === "all" ? "default" : "outline"}
            onClick={() => setTab("all")}
          >
            All Active ({total})
          </Button>
          {user?.role === "candidate" && (
            <>
              <Button
                size="sm"
                variant={tab === "saved" ? "default" : "outline"}
                onClick={() => setTab("saved")}
              >
                <Bookmark className="mr-1.5 h-3.5 w-3.5" />
                Saved ({savedJobs.length})
              </Button>
              <Button
                size="sm"
                variant={tab === "recent" ? "default" : "outline"}
                onClick={() => setTab("recent")}
              >
                <Clock className="mr-1.5 h-3.5 w-3.5" />
                Recently Viewed ({recentJobs.length})
              </Button>
            </>
          )}
        </div>
      </div>

      {tab === "all" && (
        <Card className="mt-6">
          <CardContent className="space-y-3 p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative lg:col-span-2">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input
                  className="pl-9"
                  placeholder="Search title, company, or description..."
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
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Input
                placeholder="City (e.g. London)"
                value={city}
                onChange={(e) => {
                  setPage(1);
                  setCity(e.target.value);
                }}
              />
              <Input
                placeholder="Skill (e.g. Python)"
                value={skill}
                onChange={(e) => {
                  setPage(1);
                  setSkill(e.target.value);
                }}
              />
              <Input
                type="number"
                placeholder="Min Salary"
                value={salaryMin}
                onChange={(e) => {
                  setPage(1);
                  setSalaryMin(e.target.value);
                }}
              />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="published_at">Sort: Most Recent</option>
                <option value="salary_desc">Sort: Highest Salary</option>
              </select>
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={visaOnly}
                  onChange={(e) => {
                    setPage(1);
                    setVisaOnly(e.target.checked);
                  }}
                />
                Visa Sponsorship
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-2 text-xs text-slate-600">
              <span>
                Showing <strong className="tabular-nums text-slate-900">{displayedJobs.length}</strong>{" "}
                of <strong className="tabular-nums text-slate-900">{total}</strong> active jobs
              </span>
              <div className="flex flex-wrap items-center gap-4">
                {user?.role === "candidate" && (
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={hideApplied}
                      onChange={(e) => {
                        setPage(1);
                        setHideApplied(e.target.checked);
                      }}
                    />
                    Hide Already Applied ({appliedStatusByJob.size})
                  </label>
                )}
                <div className="flex items-center gap-1.5">
                  <span>Per page:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPage(1);
                      setPageSize(Number(e.target.value));
                    }}
                    className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-900"
                  >
                    <option value={12}>12</option>
                    <option value={24}>24</option>
                    <option value={50}>50</option>
                  </select>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="mt-6 space-y-4">
        {loading && tab === "all" ? (
          <p className="text-sm text-slate-500">Loading job listings...</p>
        ) : displayedJobs.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              {tab === "saved"
                ? "No saved jobs yet. Click Save on any job listing to bookmark it here."
                : tab === "recent"
                  ? "No recently viewed jobs yet."
                  : "No matching job listings found. Try adjusting your filters."}
            </CardContent>
          </Card>
        ) : (
          displayedJobs.map((job) => (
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
                      {job.source_name.replace("_", " ")}
                    </Badge>
                    {job.visa_sponsorship && <Badge variant="success">Visa Sponsorship</Badge>}
                    {appliedStatusByJob.has(job.id) && (
                      <Badge variant="warning" className="capitalize">
                        {(appliedStatusByJob.get(job.id) || "applied").replace("_", " ")}
                      </Badge>
                    )}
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
                      {job.required_skills.slice(0, 8).map((sk) => (
                        <Badge key={sk} variant="secondary">
                          {sk}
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
                  <Link href={`/jobs/${job.id}`}>
                    <Button size="sm">View &amp; Apply</Button>
                  </Link>
                  <a href={job.application_url} target="_blank" rel="noreferrer">
                    <Button variant="outline" size="sm" title="Open Official Page">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </a>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {tab === "all" && !hideApplied && total > pageSize && (
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <span className="text-sm tabular-nums text-slate-600">
            Page {page} of {Math.max(1, Math.ceil(total / pageSize))}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page * pageSize >= total}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
