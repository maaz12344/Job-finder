"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Briefcase, Building2, PlusCircle, Users } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import type {
  CompanyProfile,
  JobListing,
  RecruiterApplicationItem,
} from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function RecruiterPortalPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [applications, setApplications] = useState<RecruiterApplicationItem[]>([]);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Company form
  const [compName, setCompName] = useState("");
  const [compWebsite, setCompWebsite] = useState("");
  const [compCareerUrl, setCompCareerUrl] = useState("");
  const [compCountry, setCompCountry] = useState("United States");
  const [compIndustry, setCompIndustry] = useState("");
  const [compDesc, setCompDesc] = useState("");

  // New job form
  const [title, setTitle] = useState("");
  const [country, setCountry] = useState("United States");
  const [city, setCity] = useState("");
  const [workplaceType, setWorkplaceType] = useState("hybrid");
  const [employmentType, setEmploymentType] = useState("full_time");
  const [salaryMin, setSalaryMin] = useState("");
  const [salaryMax, setSalaryMax] = useState("");
  const [salaryCurrency, setSalaryCurrency] = useState("USD");
  const [expMin, setExpMin] = useState("");
  const [skillsCsv, setSkillsCsv] = useState("");
  const [visaSponsorship, setVisaSponsorship] = useState(false);
  const [description, setDescription] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [comp, jobList, appList] = await Promise.all([
        apiFetch<CompanyProfile>("/recruiter/company"),
        apiFetch<JobListing[]>("/recruiter/jobs"),
        apiFetch<RecruiterApplicationItem[]>("/recruiter/applications"),
      ]);
      setCompany(comp);
      setCompName(comp.name || "");
      setCompWebsite(comp.website || "");
      setCompCareerUrl(comp.career_page_url || "");
      setCompCountry(comp.country || "United States");
      setCompIndustry(comp.industry || "");
      setCompDesc(comp.description || "");
      setJobs(jobList);
      setApplications(appList);
    } catch {
      // handled by auth redirect
    }
  }, []);

  useEffect(() => {
    if (!loading && (!user || (user.role !== "recruiter" && user.role !== "admin"))) {
      router.push("/login");
      return;
    }
    if (user && (user.role === "recruiter" || user.role === "admin")) {
      void loadData();
    }
  }, [user, loading, router, loadData]);

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await apiFetch<CompanyProfile>("/recruiter/company", {
        method: "PUT",
        body: JSON.stringify({
          name: compName,
          website: compWebsite || null,
          career_page_url: compCareerUrl || null,
          country: compCountry || null,
          industry: compIndustry || null,
          description: compDesc || null,
        }),
      });
      setCompany(updated);
      setFeedback({ type: "ok", msg: "Company profile updated." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Update failed." });
    } finally {
      setBusy(false);
    }
  };

  const handlePublishJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const created = await apiFetch<JobListing>("/recruiter/jobs", {
        method: "POST",
        body: JSON.stringify({
          title,
          country,
          city: city || null,
          workplace_type: workplaceType,
          employment_type: employmentType,
          salary_min: salaryMin ? Number(salaryMin) : null,
          salary_max: salaryMax ? Number(salaryMax) : null,
          salary_currency: salaryCurrency || "USD",
          experience_min_years: expMin ? Number(expMin) : null,
          required_skills: skillsCsv
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          visa_sponsorship: visaSponsorship,
          description,
        }),
      });
      setJobs((prev) => [created, ...prev]);
      setTitle("");
      setCity("");
      setSalaryMin("");
      setSalaryMax("");
      setExpMin("");
      setSkillsCsv("");
      setDescription("");
      setFeedback({ type: "ok", msg: `Published "${created.title}" to job discovery.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Publish failed." });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleJob = async (jobId: string) => {
    try {
      const updated = await apiFetch<JobListing>(`/recruiter/jobs/${jobId}/toggle`, {
        method: "POST",
      });
      setJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
    } catch {
      // ignore
    }
  };

  const handleUpdateAppStatus = async (appId: string, status: string) => {
    try {
      await apiFetch(`/recruiter/applications/${appId}/status`, {
        method: "PUT",
        body: JSON.stringify({ status }),
      });
      setApplications((prev) =>
        prev.map((a) => (a.id === appId ? { ...a, status } : a))
      );
      setFeedback({ type: "ok", msg: `Updated candidate application status to ${status.replace("_", " ")}.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Status update failed." });
    }
  };

  if (loading || !user) return null;

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Recruiter Portal</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage {company?.name || "your company"}, publish verified job listings, and review
            candidate applications.
          </p>
        </div>
        <div className="flex gap-3 text-sm">
          <Badge variant="secondary" className="tabular-nums">{jobs.filter((j) => j.status === "active").length} Active Jobs</Badge>
          <Badge variant="outline" className="tabular-nums">{applications.length} Candidate Applications</Badge>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border p-3 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.msg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4 text-blue-600" />
              Company Profile
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveCompany} className="space-y-3 text-sm">
              <div>
                <label className="mb-1 block font-medium">Company Name</label>
                <Input required value={compName} onChange={(e) => setCompName(e.target.value)} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium">Website</label>
                  <Input value={compWebsite} onChange={(e) => setCompWebsite(e.target.value)} placeholder="https://company.com" />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Country</label>
                  <Input value={compCountry} onChange={(e) => setCompCountry(e.target.value)} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium">Career Page URL</label>
                  <Input value={compCareerUrl} onChange={(e) => setCompCareerUrl(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Industry</label>
                  <Input value={compIndustry} onChange={(e) => setCompIndustry(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium">Description</label>
                <textarea
                  rows={2}
                  value={compDesc}
                  onChange={(e) => setCompDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                />
              </div>
              <Button type="submit" size="sm" disabled={busy}>
                Save Company Profile
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PlusCircle className="h-4 w-4 text-emerald-600" />
              Publish Job Listing
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePublishJob} className="space-y-3 text-sm">
              <div>
                <label className="mb-1 block font-medium">Job Title</label>
                <Input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Senior Backend Engineer"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium">Country</label>
                  <Input value={country} onChange={(e) => setCountry(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block font-medium">City</label>
                  <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="London" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium">Workplace</label>
                  <select
                    value={workplaceType}
                    onChange={(e) => setWorkplaceType(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="remote">Remote</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="on_site">On-site</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium">Employment Type</label>
                  <select
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="full_time">Full-time</option>
                    <option value="part_time">Part-time</option>
                    <option value="contract">Contract</option>
                    <option value="internship">Internship</option>
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <Input
                  type="number"
                  placeholder="Min Salary"
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)}
                />
                <Input
                  type="number"
                  placeholder="Max Salary"
                  value={salaryMax}
                  onChange={(e) => setSalaryMax(e.target.value)}
                />
                <Input
                  placeholder="Currency"
                  value={salaryCurrency}
                  onChange={(e) => setSalaryCurrency(e.target.value.toUpperCase())}
                />
                <Input
                  type="number"
                  placeholder="Min Yrs"
                  value={expMin}
                  onChange={(e) => setExpMin(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Required Skills (comma-separated)</label>
                <Input
                  value={skillsCsv}
                  onChange={(e) => setSkillsCsv(e.target.value)}
                  placeholder="Python, FastAPI, PostgreSQL, Docker"
                />
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={visaSponsorship}
                  onChange={(e) => setVisaSponsorship(e.target.checked)}
                />
                Visa sponsorship available
              </label>
              <div>
                <label className="mb-1 block font-medium">Job Description</label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe responsibilities, stack, and qualifications..."
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                />
              </div>
              <Button type="submit" size="sm" disabled={busy}>
                Publish Listing
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Briefcase className="h-4 w-4 text-slate-700" />
            Published Company Listings ({jobs.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {jobs.length === 0 ? (
            <p className="text-sm text-slate-500">No job listings published yet.</p>
          ) : (
            jobs.map((job) => (
              <div
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-slate-900">{job.title}</p>
                    <Badge variant={job.status === "active" ? "success" : "outline"}>
                      {job.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {job.location || job.country} • {job.workplace_type.replace("_", "-")} •{" "}
                    {job.required_skills.join(", ")}
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => void handleToggleJob(job.id)}>
                  {job.status === "active" ? "Close Listing" : "Reopen Listing"}
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-indigo-600" />
            Candidate Applications ({applications.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {applications.length === 0 ? (
            <p className="text-sm text-slate-500">
              No submitted candidate applications yet. When candidates approve applications to your
              listings, they appear here.
            </p>
          ) : (
            applications.map((app) => (
              <div
                key={app.id}
                className="space-y-2 rounded-lg border border-slate-200 p-4 text-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {app.candidate_name}{" "}
                      <span className="font-normal text-slate-500">({app.candidate_email})</span>
                    </p>
                    <p className="text-xs text-slate-600">
                      Applied for <strong>{app.job_title}</strong> •{" "}
                      {app.candidate_headline || "Candidate"}
                      {app.candidate_experience_years !== null
                        ? ` • ${app.candidate_experience_years} yrs exp`
                        : ""}
                    </p>
                    {app.candidate_skills.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {app.candidate_skills.slice(0, 6).map((s) => (
                          <Badge key={s} variant="secondary">
                            {s}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={app.status}
                      onChange={(e) => void handleUpdateAppStatus(app.id, e.target.value)}
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium"
                    >
                      <option value="applied">Applied</option>
                      <option value="under_review">Under Review</option>
                      <option value="interview_scheduled">Interview Scheduled</option>
                      <option value="offer_received">Offer Received</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
                {app.cover_letter_text && (
                  <p className="rounded bg-slate-50 p-2.5 text-xs text-slate-600 line-clamp-3">
                    {app.cover_letter_text}
                  </p>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
