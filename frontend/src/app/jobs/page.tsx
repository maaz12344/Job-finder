"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Clock,
  Download,
  ExternalLink,
  MapPin,
  PlusCircle,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { API_BASE_URL, ApiError, apiFetch } from "@/lib/api";
import type {
  ApplicationItem,
  JobListing,
  JobListResponse,
  SupportedCountry,
  SyncResultItem,
} from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

  const [syncCountry, setSyncCountry] = useState("in");
  const [syncingFeeds, setSyncingFeeds] = useState(false);
  const [showClipperPanel, setShowClipperPanel] = useState(false);
  const [actionBanner, setActionBanner] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const [impTitle, setImpTitle] = useState("");
  const [impCompany, setImpCompany] = useState("");
  const [impLocation, setImpLocation] = useState("");
  const [impCountry, setImpCountry] = useState("India");
  const [impWorkplace, setImpWorkplace] = useState("hybrid");
  const [impPortal, setImpPortal] = useState("naukri");
  const [impUrl, setImpUrl] = useState("");
  const [impSkills, setImpSkills] = useState("");
  const [impDesc, setImpDesc] = useState("");
  const [importingJob, setImportingJob] = useState(false);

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

  const handleSyncLiveFeeds = async () => {
    if (!user) return;
    setSyncingFeeds(true);
    setActionBanner(null);
    try {
      const results = await apiFetch<SyncResultItem[]>(
        `/jobs/sync-feeds?country=${encodeURIComponent(syncCountry)}`,
        { method: "POST" }
      );
      const totals = results.reduce(
        (acc, r) => ({
          fetched: acc.fetched + r.fetched_count,
          created: acc.created + r.created_count,
          updated: acc.updated + r.updated_count,
        }),
        { fetched: 0, created: 0, updated: 0 }
      );
      const errCount = results.filter((r) => r.errors.length > 0).length;
      setActionBanner({
        type: totals.fetched === 0 && errCount > 0 ? "err" : "ok",
        msg:
          totals.fetched > 0
            ? `Live feeds synced (${results.length} connectors): ${totals.fetched} roles fetched, ${totals.created} new added, ${totals.updated} refreshed.`
            : "Live market feeds checked; no external roles reachable from this network right now.",
      });
      setTab("all");
      setPage(1);
      await fetchJobs();
    } catch (err) {
      setActionBanner({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Could not sync live market feeds.",
      });
    } finally {
      setSyncingFeeds(false);
    }
  };

  const handleQuickImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportingJob(true);
    setActionBanner(null);
    try {
      const created = await apiFetch<JobListing>("/jobs/import", {
        method: "POST",
        body: JSON.stringify({
          title: impTitle,
          company_name: impCompany,
          location: impLocation || impCountry || "Remote",
          country: impCountry || null,
          workplace_type: impWorkplace,
          source_name: impPortal,
          application_url: impUrl,
          original_job_url: impUrl,
          required_skills: impSkills
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          description: impDesc,
        }),
      });
      setImpTitle("");
      setImpCompany("");
      setImpLocation("");
      setImpUrl("");
      setImpSkills("");
      setImpDesc("");
      setActionBanner({
        type: "ok",
        msg: `Imported "${created.title}" at ${created.company_name} into GlobalHire AI.`,
      });
      setTab("all");
      setPage(1);
      await fetchJobs();
    } catch (err) {
      setActionBanner({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Failed to import job.",
      });
    } finally {
      setImportingJob(false);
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
            Normalized roles from Greenhouse, Lever, Ashby, Remotive, Arbeitnow, Himalayas, Adzuna, and clipped portals.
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
          {user && (
            <>
              <div className="flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white">
                <select
                  aria-label="Market region for live job feeds"
                  value={syncCountry}
                  onChange={(e) => setSyncCountry(e.target.value)}
                  className="h-8 bg-transparent px-2 text-xs font-medium text-slate-700 focus:outline-none"
                >
                  <option value="in">India + Global</option>
                  <option value="us">US + Global</option>
                  <option value="gb">UK + Global</option>
                  <option value="de">Germany + Global</option>
                  <option value="ca">Canada + Global</option>
                  <option value="sg">Singapore + Global</option>
                </select>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 rounded-none border-l border-slate-200 px-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                  disabled={syncingFeeds}
                  onClick={() => void handleSyncLiveFeeds()}
                >
                  <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${syncingFeeds ? "animate-spin" : ""}`} />
                  {syncingFeeds ? "Pulling..." : "Pull Live Jobs"}
                </Button>
              </div>
              <Button
                size="sm"
                variant={showClipperPanel ? "default" : "outline"}
                onClick={() => setShowClipperPanel((prev) => !prev)}
              >
                {showClipperPanel ? (
                  <>
                    <X className="mr-1.5 h-3.5 w-3.5" />
                    Close Clipper
                  </>
                ) : (
                  <>
                    <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                    Clipper &amp; Import
                  </>
                )}
              </Button>
            </>
          )}
        </div>
      </div>

      {actionBanner && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            actionBanner.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {actionBanner.msg}
        </div>
      )}

      {showClipperPanel && user && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="border-blue-200 bg-blue-50/40">
            <CardHeader>
              <CardTitle className="text-base text-slate-900">
                GlobalHire Job Clipper (Chrome Extension)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-700">
              <p>
                Extract open jobs directly from{" "}
                <strong className="text-slate-900">LinkedIn, Naukri, Indeed,</strong> and company
                career websites inside your browser session—supporting both single job tabs and
                visible search result cards.
              </p>
              <ol className="list-decimal space-y-1.5 pl-5 text-xs text-slate-600">
                <li>Download and extract the Chrome extension archive below.</li>
                <li>
                  Open <code className="rounded bg-white px-1.5 py-0.5 text-slate-900">chrome://extensions</code>,
                  enable <strong>Developer mode</strong>, and click <strong>Load unpacked</strong>.
                </li>
                <li>
                  Sign in inside the extension popup and click <strong>Extract Current Job</strong>{" "}
                  or <strong>Scan Search Cards</strong> on any job portal tab.
                </li>
              </ol>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={`${API_BASE_URL}/extension/download`}
                  download="globalhire-job-clipper.zip"
                >
                  <Button size="sm">
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    Download Job Clipper (.zip)
                  </Button>
                </a>
                <span className="text-xs text-slate-500">
                  Tip: Adzuna India feeds can also be enabled via <code className="rounded bg-white px-1 py-0.5">ADZUNA_APP_ID</code> in <code className="rounded bg-white px-1 py-0.5">.env</code>.
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base text-slate-900">
                Quick Import from LinkedIn / Naukri / Indeed / Company Site
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleQuickImport} className="space-y-3 text-sm">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    required
                    placeholder="Job Title (e.g. Senior React Engineer)"
                    value={impTitle}
                    onChange={(e) => setImpTitle(e.target.value)}
                  />
                  <Input
                    required
                    placeholder="Company Name"
                    value={impCompany}
                    onChange={(e) => setImpCompany(e.target.value)}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-4">
                  <select
                    value={impPortal}
                    onChange={(e) => setImpPortal(e.target.value)}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="naukri">Naukri</option>
                    <option value="linkedin">LinkedIn</option>
                    <option value="indeed">Indeed</option>
                    <option value="career_page">Company Website</option>
                    <option value="chrome_clipper">Other Portal</option>
                  </select>
                  <Input
                    placeholder="City / Location (e.g. Bengaluru)"
                    value={impLocation}
                    onChange={(e) => setImpLocation(e.target.value)}
                  />
                  <Input
                    placeholder="Country (e.g. India)"
                    value={impCountry}
                    onChange={(e) => setImpCountry(e.target.value)}
                  />
                  <select
                    value={impWorkplace}
                    onChange={(e) => setImpWorkplace(e.target.value)}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="hybrid">Hybrid</option>
                    <option value="remote">Remote</option>
                    <option value="on_site">On-site</option>
                  </select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    required
                    type="url"
                    placeholder="Job / Apply URL (https://...)"
                    value={impUrl}
                    onChange={(e) => setImpUrl(e.target.value)}
                  />
                  <Input
                    placeholder="Skills (comma-separated, optional)"
                    value={impSkills}
                    onChange={(e) => setImpSkills(e.target.value)}
                  />
                </div>
                <textarea
                  required
                  minLength={10}
                  rows={3}
                  placeholder="Paste the job description or key requirements..."
                  value={impDesc}
                  onChange={(e) => setImpDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />
                <Button type="submit" size="sm" disabled={importingJob}>
                  {importingJob ? "Importing..." : "Save Imported Job"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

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
