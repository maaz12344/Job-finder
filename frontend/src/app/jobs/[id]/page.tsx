"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ExternalLink, MapPin } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import type { JobListing } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function JobDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [job, setJob] = useState<JobListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [preparing, setPreparing] = useState(false);
  const [prepError, setPrepError] = useState<string | null>(null);

  const handlePrepareApplication = async () => {
    if (!job) return;
    setPreparing(true);
    setPrepError(null);
    try {
      await apiFetch("/applications", {
        method: "POST",
        body: JSON.stringify({
          job_id: job.id,
          channel: "email",
          generate_with_ai: false,
        }),
      });
      router.push("/dashboard/applications");
    } catch (err) {
      setPrepError(err instanceof ApiError ? err.message : "Could not prepare application.");
    } finally {
      setPreparing(false);
    }
  };

  useEffect(() => {
    if (!params?.id) return;
    apiFetch<JobListing>(`/jobs/${params.id}`)
      .then(setJob)
      .catch(() => setJob(null))
      .finally(() => setLoading(false));
  }, [params?.id]);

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
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <Link href="/jobs" className="text-sm text-blue-600 hover:underline">
        &larr; Back to all jobs
      </Link>
      <Card className="mt-4">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <CardTitle className="text-2xl">{job.title}</CardTitle>
              <p className="mt-1 text-base font-medium text-slate-700">{job.company_name}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-500">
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
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {user?.role === "candidate" && (
                <Button onClick={() => void handlePrepareApplication()} disabled={preparing}>
                  {preparing ? "Preparing..." : "Prepare Application"}
                </Button>
              )}
              <a href={job.application_url} target="_blank" rel="noreferrer">
                <Button variant="outline">
                  Apply on Official Page
                  <ExternalLink className="ml-2 h-4 w-4" />
                </Button>
              </a>
            </div>
          </div>
          {prepError && <p className="mt-2 text-xs text-red-600">{prepError}</p>}
        </CardHeader>
        <CardContent className="space-y-6">
          {job.required_skills.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold uppercase text-slate-500">Extracted Skills</h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {job.required_skills.map((s) => (
                  <Badge key={s} variant="secondary">
                    {s}
                  </Badge>
                ))}
              </div>
            </div>
          )}
          <div>
            <h3 className="text-sm font-semibold uppercase text-slate-500">Job Description</h3>
            <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {job.description}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
