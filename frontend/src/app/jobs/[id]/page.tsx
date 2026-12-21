"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Mail,
  MapPin,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import type {
  CareerPagePreparationResult,
  CoverLetterResponse,
  JobListing,
  JobMatchItem,
} from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function JobDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [job, setJob] = useState<JobListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [preparing, setPreparing] = useState<string | null>(null);
  const [prepError, setPrepError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [matchResult, setMatchResult] = useState<JobMatchItem | null>(null);
  const [matchingBusy, setMatchingBusy] = useState(false);

  const [coverLetter, setCoverLetter] = useState<string | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);

  const [careerPrep, setCareerPrep] = useState<CareerPagePreparationResult | null>(null);

  useEffect(() => {
    if (!params?.id) return;
    apiFetch<JobListing>(`/jobs/${params.id}`)
      .then((data) => {
        setJob(data);
        if (user?.role === "candidate") {
          apiFetch(`/jobs/${params.id}/view`, { method: "POST" }).catch(() => {});
          apiFetch<JobListing[]>("/jobs/saved")
            .then((list) => setSaved(list.some((j) => j.id === params.id)))
            .catch(() => {});
        }
      })
      .catch(() => setJob(null))
      .finally(() => setLoading(false));
  }, [params?.id, user?.role]);

  const handleToggleSave = async () => {
    if (!job || user?.role !== "candidate") return;
    try {
      await apiFetch(`/jobs/${job.id}/save`, { method: saved ? "DELETE" : "POST" });
      setSaved(!saved);
    } catch {
      // ignore
    }
  };

  const handlePrepareApplication = async (channel: "email" | "career_page") => {
    if (!job) return;
    setPreparing(channel);
    setPrepError(null);
    try {
      await apiFetch("/applications", {
        method: "POST",
        body: JSON.stringify({
          job_id: job.id,
          channel,
          generate_with_ai: true,
          cover_letter_text: coverLetter || undefined,
        }),
      });
      router.push("/dashboard/applications");
    } catch (err) {
      setPrepError(err instanceof ApiError ? err.message : "Could not prepare application.");
    } finally {
      setPreparing(null);
    }
  };

  const handleInspectCareerPage = async () => {
    if (!job) return;
    setPreparing("inspect");
    setPrepError(null);
    try {
      const res = await apiFetch<CareerPagePreparationResult>("/applications/career-page/prepare", {
        method: "POST",
        body: JSON.stringify({ job_id: job.id }),
      });
      setCareerPrep(res);
    } catch (err) {
      setPrepError(err instanceof ApiError ? err.message : "Could not inspect career page.");
    } finally {
      setPreparing(null);
    }
  };

  const handleCheckMatch = async () => {
    if (!job) return;
    setMatchingBusy(true);
    setPrepError(null);
    try {
      const res = await apiFetch<JobMatchItem>("/ai/job-match", {
        method: "POST",
        body: JSON.stringify({ job_id: job.id }),
      });
      setMatchResult(res);
    } catch (err) {
      setPrepError(err instanceof ApiError ? err.message : "Match check failed.");
    } finally {
      setMatchingBusy(false);
    }
  };

  const handleGenerateCoverLetter = async () => {
    if (!job) return;
    setCoverBusy(true);
    setPrepError(null);
    try {
      const res = await apiFetch<CoverLetterResponse>("/ai/cover-letter", {
        method: "POST",
        body: JSON.stringify({ job_id: job.id }),
      });
      setCoverLetter(res.cover_letter_text);
    } catch (err) {
      setPrepError(err instanceof ApiError ? err.message : "Failed to generate cover letter.");
    } finally {
      setCoverBusy(false);
    }
  };

  const handleDownloadCoverLetter = () => {
    if (!coverLetter || !job) return;
    const blob = new Blob([coverLetter], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cover-letter-${job.company_name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-slate-500">
        Loading job details...
      </div>
    );
  }

  if (!job) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-slate-500">
        Job listing not found.{" "}
        <Link href="/jobs" className="text-blue-600 underline">
          Back to jobs
        </Link>
      </div>
    );
  }

  return (
    <div className={user ? "w-full space-y-6" : "mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8"}>
      <Link href="/jobs" className="inline-block text-sm font-medium text-blue-600 hover:underline">
        &larr; Back to all jobs
      </Link>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <CardTitle className="text-2xl">{job.title}</CardTitle>
              <p className="mt-1 text-base font-medium text-slate-700">{job.company_name}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-4 w-4" />
                  {job.location || job.country || "Location unspecified"}
                </span>
                <Badge variant="secondary" className="capitalize">
                  {job.workplace_type.replace("_", "-")}
                </Badge>
                <Badge variant="outline" className="capitalize">
                  {job.employment_type.replace("_", " ")}
                </Badge>
                <Badge variant="outline" className="capitalize">
                  {job.source_name.replace("_", " ")}
                </Badge>
                {job.visa_sponsorship && <Badge variant="success">Visa Sponsorship</Badge>}
              </div>
              {job.salary_min && (
                <p className="mt-2 text-sm font-medium text-slate-800">
                  Compensation: {job.salary_currency || "USD"} {job.salary_min.toLocaleString()}
                  {job.salary_max ? ` – ${job.salary_max.toLocaleString()}` : "+"}
                  {job.experience_min_years !== null ? ` • ${job.experience_min_years}+ yrs exp` : ""}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {user?.role === "candidate" && (
                <>
                  <Button variant={saved ? "default" : "outline"} size="sm" onClick={() => void handleToggleSave()}>
                    <Bookmark className="mr-1.5 h-4 w-4" />
                    {saved ? "Saved" : "Save"}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => void handlePrepareApplication("email")}
                    disabled={preparing !== null}
                  >
                    <Mail className="mr-1.5 h-4 w-4" />
                    {preparing === "email" ? "Preparing..." : "Prepare Email App"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handlePrepareApplication("career_page")}
                    disabled={preparing !== null}
                  >
                    <Globe className="mr-1.5 h-4 w-4" />
                    {preparing === "career_page" ? "Preparing..." : "Prepare Career-Page App"}
                  </Button>
                </>
              )}
              <a href={job.application_url} target="_blank" rel="noreferrer">
                <Button variant="outline" size="sm">
                  Official Page
                  <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              </a>
            </div>
          </div>

          {user?.role === "candidate" && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              <Button size="sm" variant="ghost" onClick={() => void handleCheckMatch()} disabled={matchingBusy}>
                <Sparkles className="mr-1.5 h-4 w-4 text-indigo-600" />
                {matchingBusy ? "Calculating..." : "Analyze My Match Score"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void handleGenerateCoverLetter()} disabled={coverBusy}>
                <FileText className="mr-1.5 h-4 w-4 text-blue-600" />
                {coverBusy ? "Drafting..." : "Generate Cover Letter"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void handleInspectCareerPage()} disabled={preparing !== null}>
                <Globe className="mr-1.5 h-4 w-4 text-emerald-600" />
                {preparing === "inspect" ? "Inspecting..." : "Preview Career-Page Form Fields"}
              </Button>
            </div>
          )}

          {prepError && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
              {prepError}
            </div>
          )}
        </CardHeader>

        <CardContent className="space-y-6">
          {job.required_skills.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Required Skills
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {job.required_skills.map((s) => (
                  <Badge key={s} variant="secondary">
                    {s}
                  </Badge>
                ))}
              </div>
            </div>
          )}
          {job.preferred_skills.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Preferred Skills
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {job.preferred_skills.map((s) => (
                  <Badge key={s} variant="outline">
                    {s}
                  </Badge>
                ))}
              </div>
            </div>
          )}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Job Description
            </h3>
            <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {job.description}
            </div>
          </div>
        </CardContent>
      </Card>

      {matchResult && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">AI Relevance Breakdown</CardTitle>
            <Badge variant="default">{matchResult.overall_score}% Overall Relevance</Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-lg bg-slate-50 p-3">
                <span className="text-slate-500">Skills Match:</span>{" "}
                <strong className="text-slate-900">{matchResult.skills_score}%</strong>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <span className="text-slate-500">Experience:</span>{" "}
                <strong className="text-slate-900">{matchResult.experience_compatibility}</strong>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <span className="text-slate-500">Location:</span>{" "}
                <strong className="text-slate-900">{matchResult.location_compatibility}</strong>
              </div>
            </div>
            <p className="text-xs text-slate-500">{matchResult.disclaimer}</p>
          </CardContent>
        </Card>
      )}

      {careerPrep && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">
              Career-Page Form Assistant ({careerPrep.adapter_name.replace("_", " ")})
            </CardTitle>
            <Badge variant={careerPrep.requires_manual_action ? "outline" : "success"}>
              {careerPrep.status.replace(/_/g, " ")}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {careerPrep.requires_manual_action && careerPrep.manual_action_reason && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{careerPrep.manual_action_reason}</span>
              </div>
            )}
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {careerPrep.detected_fields.map((field) => (
                <div key={field.field_name} className="flex items-center justify-between px-3 py-2 text-xs">
                  <div>
                    <span className="font-medium text-slate-900">{field.field_name}</span>
                    <span className="ml-2 text-slate-400">({field.field_type})</span>
                  </div>
                  {field.requires_manual_input ? (
                    <Badge variant="outline">Manual input required</Badge>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {field.mapped_value}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {coverLetter !== null && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Tailored Cover Letter Draft</CardTitle>
            <Button size="sm" variant="outline" onClick={handleDownloadCoverLetter}>
              <Download className="mr-1.5 h-4 w-4" />
              Download .txt
            </Button>
          </CardHeader>
          <CardContent>
            <textarea
              rows={9}
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-slate-900 focus:outline-none"
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
