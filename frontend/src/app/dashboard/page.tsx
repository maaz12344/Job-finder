"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Bookmark,
  Briefcase,
  FileText,
  Globe,
  MessageSquare,
  Send,
  Settings,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/api";
import type {
  ApplicationItem,
  CandidatePreferences,
  CandidateProfile,
  JobListing,
  JobMatchItem,
  NotificationItem,
  ResumeItem,
} from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function CandidateDashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [prefs, setPrefs] = useState<CandidatePreferences | null>(null);
  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [saved, setSaved] = useState<JobListing[]>([]);
  const [topMatches, setTopMatches] = useState<JobMatchItem[]>([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
      return;
    }
    if (user && user.role !== "candidate") {
      router.push(user.role === "recruiter" ? "/recruiter" : "/admin");
      return;
    }
    if (user) {
      Promise.all([
        apiFetch<CandidateProfile>("/candidates/me"),
        apiFetch<CandidatePreferences>("/candidates/me/preferences"),
        apiFetch<ResumeItem[]>("/resumes"),
        apiFetch<ApplicationItem[]>("/applications"),
        apiFetch<JobListing[]>("/jobs/saved"),
        apiFetch<JobMatchItem[]>("/jobs/recommended?limit=3"),
        apiFetch<NotificationItem[]>("/notifications"),
      ])
        .then(([p, pr, resList, appList, savedList, matchList, notifList]) => {
          setProfile(p);
          setPrefs(pr);
          setResumes(resList);
          setApps(appList);
          setSaved(savedList);
          setTopMatches(matchList);
          setUnreadNotifs(notifList.filter((n) => !n.is_read).length);
        })
        .catch(() => {})
        .finally(() => setFetching(false));
    }
  }, [user, loading, router]);

  if (loading || fetching || !user) {
    return (
      <div className="w-full py-12 text-sm text-slate-500">
        Loading your candidate workspace...
      </div>
    );
  }

  const awaitingApproval = apps.filter((a) => a.status === "awaiting_approval" || a.status === "draft").length;
  const submittedApps = apps.filter((a) => a.status === "applied" || a.status === "under_review" || a.status === "interview_scheduled" || a.status === "offer_received").length;

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Welcome back, {user.full_name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {profile?.headline || "Complete your profile and preferences to start matching."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/resumes">
            <Button variant="outline" size="sm">
              <FileText className="mr-2 h-4 w-4" />
              Resumes ({resumes.length})
            </Button>
          </Link>
          <Link href="/dashboard/profile">
            <Button variant="primary" size="sm">
              <Settings className="mr-2 h-4 w-4" />
              Edit Profile &amp; Preferences
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/dashboard/recommended">
          <Card className="transition-colors hover:border-slate-300">
            <CardContent className="p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                Top Match Score
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                {topMatches[0] ? `${topMatches[0].overall_score}%` : "—"}
              </p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/dashboard/applications">
          <Card className="transition-shadow hover:shadow-md">
            <CardContent className="p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Send className="h-3.5 w-3.5 text-blue-600" />
                Applications
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {submittedApps} submitted{" "}
                <span className="text-sm font-normal text-slate-500">
                  ({awaitingApproval} awaiting)
                </span>
              </p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/jobs">
          <Card className="transition-shadow hover:shadow-md">
            <CardContent className="p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Bookmark className="h-3.5 w-3.5 text-emerald-600" />
                Saved Jobs
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{saved.length}</p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/dashboard/notifications">
          <Card className="transition-shadow hover:shadow-md">
            <CardContent className="p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Bell className="h-3.5 w-3.5 text-amber-600" />
                Unread Alerts
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{unreadNotifs}</p>
            </CardContent>
          </Card>
        </Link>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Briefcase className="h-4 w-4 text-blue-600" />
              Skills &amp; Experience
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-slate-600">
              Experience:{" "}
              <span className="font-medium text-slate-900">
                {profile?.total_experience_years ?? 0} years
              </span>
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {profile?.technical_skills?.length ? (
                profile.technical_skills.map((skill) => (
                  <Badge key={skill} variant="secondary">
                    {skill}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-slate-400">No skills added yet.</span>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Globe className="h-4 w-4 text-emerald-600" />
              Target Markets
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1.5">
              {prefs?.preferred_countries?.length ? (
                prefs.preferred_countries.map((code) => (
                  <Badge key={code} variant="success">
                    {code}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-slate-400">No target countries selected.</span>
              )}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Workplace: {prefs?.workplace_types?.join(", ") || "Not set"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Relocation: {prefs?.open_to_relocation ? "Open" : "Not set"} • Visa sponsorship:{" "}
              {prefs?.requires_visa_sponsorship ? "Required" : "Not required"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageSquare className="h-4 w-4 text-indigo-600" />
              Quick Workflows
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Link href="/dashboard/recommended" className="block text-blue-600 hover:underline">
              &rarr; View AI-Ranked Job Recommendations
            </Link>
            <Link href="/dashboard/applications" className="block text-blue-600 hover:underline">
              &rarr; Approve &amp; Track Applications
            </Link>
            <Link href="/dashboard/interview" className="block text-blue-600 hover:underline">
              &rarr; Practice Role-Specific Interviews
            </Link>
            <Link href="/dashboard/email" className="block text-blue-600 hover:underline">
              &rarr; Configure OAuth Email Sending
            </Link>
          </CardContent>
        </Card>
      </div>

      {topMatches.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Top Recommended Opportunities</CardTitle>
            <Link href="/dashboard/recommended" className="text-xs font-medium text-blue-600 hover:underline">
              View all matches &rarr;
            </Link>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3">
            {topMatches.map((m) => (
              <Link
                key={m.id}
                href={`/jobs/${m.job.id}`}
                className="rounded-xl border border-slate-200 p-4 transition-colors hover:border-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="default">{m.overall_score}% match</Badge>
                  <span className="text-xs capitalize text-slate-500">
                    {m.job.workplace_type.replace("_", "-")}
                  </span>
                </div>
                <p className="mt-2 font-semibold text-slate-900">{m.job.title}</p>
                <p className="text-xs text-slate-600">
                  {m.job.company_name} • {m.job.country}
                </p>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
