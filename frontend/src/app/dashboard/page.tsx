"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Briefcase, Globe, Settings, Sparkles } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/api";
import type { CandidatePreferences, CandidateProfile } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function CandidateDashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [prefs, setPrefs] = useState<CandidatePreferences | null>(null);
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
      ])
        .then(([p, pr]) => {
          setProfile(p);
          setPrefs(pr);
        })
        .catch(() => {})
        .finally(() => setFetching(false));
    }
  }, [user, loading, router]);

  if (loading || fetching || !user) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-slate-500">
        Loading your candidate workspace...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Welcome, {user.full_name}</h1>
          <p className="text-sm text-slate-600">
            {profile?.headline || "Complete your profile and preferences to start matching."}
          </p>
        </div>
        <Link href="/dashboard/profile">
          <Button>
            <Settings className="mr-2 h-4 w-4" />
            Edit Profile &amp; Preferences
          </Button>
        </Link>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-3">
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
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Next Steps (Upcoming Phases)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-slate-600">
            <p>• Phase 2: Resume upload &amp; Ollama AI parsing</p>
            <p>• Phase 3: Greenhouse / Lever / Ashby discovery</p>
            <p>• Phase 4: pgvector semantic job matching</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
