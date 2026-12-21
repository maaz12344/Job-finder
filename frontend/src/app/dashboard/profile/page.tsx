"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import type {
  CandidatePreferences,
  CandidateProfile,
  SupportedCountry,
} from "@/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const WORKPLACE_OPTIONS = ["remote", "hybrid", "on_site"];
const EMPLOYMENT_OPTIONS = ["full_time", "part_time", "contract", "internship"];

export default function CandidateProfilePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [countries, setCountries] = useState<SupportedCountry[]>([]);
  const [headline, setHeadline] = useState("");
  const [summary, setSummary] = useState("");
  const [currentCountry, setCurrentCountry] = useState("");
  const [currentCity, setCurrentCity] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const [rolesText, setRolesText] = useState("");

  const [preferredCountries, setPreferredCountries] = useState<string[]>([]);
  const [preferredCitiesText, setPreferredCitiesText] = useState("");
  const [workplaceTypes, setWorkplaceTypes] = useState<string[]>(["remote", "hybrid"]);
  const [employmentTypes, setEmploymentTypes] = useState<string[]>(["full_time"]);
  const [salaryMin, setSalaryMin] = useState("");
  const [salaryMax, setSalaryMax] = useState("");
  const [salaryCurrency, setSalaryCurrency] = useState("USD");
  const [openToRelocation, setOpenToRelocation] = useState(false);
  const [requiresVisa, setRequiresVisa] = useState(false);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
      return;
    }
    if (user && user.role === "candidate") {
      Promise.all([
        apiFetch<CandidateProfile>("/candidates/me"),
        apiFetch<CandidatePreferences>("/candidates/me/preferences"),
        apiFetch<SupportedCountry[]>("/countries"),
      ])
        .then(([profile, prefs, countryList]) => {
          setCountries(countryList);
          setHeadline(profile.headline || "");
          setSummary(profile.summary || "");
          setCurrentCountry(profile.current_country || "");
          setCurrentCity(profile.current_city || "");
          setExperienceYears(
            profile.total_experience_years !== null ? String(profile.total_experience_years) : ""
          );
          setSkillsText(profile.technical_skills.join(", "));
          setRolesText(profile.preferred_roles.join(", "));

          setPreferredCountries(prefs.preferred_countries);
          setPreferredCitiesText(prefs.preferred_cities.join(", "));
          setWorkplaceTypes(prefs.workplace_types);
          setEmploymentTypes(prefs.employment_types);
          setSalaryMin(prefs.expected_salary_min !== null ? String(prefs.expected_salary_min) : "");
          setSalaryMax(prefs.expected_salary_max !== null ? String(prefs.expected_salary_max) : "");
          setSalaryCurrency(prefs.salary_currency || "USD");
          setOpenToRelocation(prefs.open_to_relocation);
          setRequiresVisa(prefs.requires_visa_sponsorship);
        })
        .catch(() => {});
    }
  }, [user, loading, router]);

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const splitCsv = (val: string) =>
    val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch("/candidates/me", {
        method: "PUT",
        body: JSON.stringify({
          headline: headline || null,
          summary: summary || null,
          current_country: currentCountry || null,
          current_city: currentCity || null,
          total_experience_years: experienceYears ? Number(experienceYears) : null,
          technical_skills: splitCsv(skillsText),
          preferred_roles: splitCsv(rolesText),
        }),
      });
      await apiFetch("/candidates/me/preferences", {
        method: "PUT",
        body: JSON.stringify({
          preferred_countries: preferredCountries,
          preferred_cities: splitCsv(preferredCitiesText),
          workplace_types: workplaceTypes,
          employment_types: employmentTypes,
          expected_salary_min: salaryMin ? Number(salaryMin) : null,
          expected_salary_max: salaryMax ? Number(salaryMax) : null,
          salary_currency: salaryCurrency,
          open_to_relocation: openToRelocation,
          requires_visa_sponsorship: requiresVisa,
        }),
      });
      setFeedback({ type: "ok", msg: "Profile and preferences saved." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Failed to save changes.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading || !user) return null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-slate-900">Candidate Profile &amp; Preferences</h1>
      <p className="mt-1 text-sm text-slate-600">
        Configure your professional background, target markets, salary expectations, and work
        authorization.
      </p>

      <form onSubmit={handleSave} className="mt-6 space-y-6">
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

        <Card>
          <CardHeader>
            <CardTitle>Professional Profile</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-medium">Headline</label>
              <Input
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Senior Full-Stack Engineer"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-medium">Professional Summary</label>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-slate-900 focus:outline-none"
                placeholder="Brief summary of your experience and goals..."
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Current Country</label>
              <Input value={currentCountry} onChange={(e) => setCurrentCountry(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Current City</label>
              <Input value={currentCity} onChange={(e) => setCurrentCity(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Total Experience (Years)</label>
              <Input
                type="number"
                step="0.5"
                min="0"
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">
                Preferred Roles (comma-separated)
              </label>
              <Input
                value={rolesText}
                onChange={(e) => setRolesText(e.target.value)}
                placeholder="Backend Engineer, AI Engineer"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-medium">
                Technical Skills (comma-separated)
              </label>
              <Input
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="Python, FastAPI, TypeScript, Next.js, PostgreSQL"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Job Search &amp; Relocation Preferences</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-medium">Preferred Countries / Markets</label>
              <div className="flex flex-wrap gap-2">
                {countries.map((c) => {
                  const active = preferredCountries.includes(c.code);
                  return (
                    <button
                      type="button"
                      key={c.code}
                      onClick={() => toggleItem(preferredCountries, setPreferredCountries, c.code)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {c.name} ({c.code})
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">
                Preferred Cities (comma-separated)
              </label>
              <Input
                value={preferredCitiesText}
                onChange={(e) => setPreferredCitiesText(e.target.value)}
                placeholder="Bengaluru, London, Berlin, Singapore"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium">Workplace Types</label>
                <div className="flex flex-wrap gap-2">
                  {WORKPLACE_OPTIONS.map((w) => (
                    <button
                      type="button"
                      key={w}
                      onClick={() => toggleItem(workplaceTypes, setWorkplaceTypes, w)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                        workplaceTypes.includes(w)
                          ? "border-blue-600 bg-blue-50 text-blue-700"
                          : "border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      {w.replace("_", "-")}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium">Employment Types</label>
                <div className="flex flex-wrap gap-2">
                  {EMPLOYMENT_OPTIONS.map((emp) => (
                    <button
                      type="button"
                      key={emp}
                      onClick={() => toggleItem(employmentTypes, setEmploymentTypes, emp)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                        employmentTypes.includes(emp)
                          ? "border-blue-600 bg-blue-50 text-blue-700"
                          : "border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      {emp.replace("_", " ")}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-sm font-medium">Min Salary</label>
                <Input
                  type="number"
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Max Salary</label>
                <Input
                  type="number"
                  value={salaryMax}
                  onChange={(e) => setSalaryMax(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Currency</label>
                <Input
                  value={salaryCurrency}
                  onChange={(e) => setSalaryCurrency(e.target.value.toUpperCase())}
                  maxLength={10}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-6 pt-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={openToRelocation}
                  onChange={(e) => setOpenToRelocation(e.target.checked)}
                />
                Open to relocation
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={requiresVisa}
                  onChange={(e) => setRequiresVisa(e.target.checked)}
                />
                Requires visa sponsorship
              </label>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" size="lg" disabled={saving}>
            {saving ? "Saving..." : "Save Profile & Preferences"}
          </Button>
        </div>
      </form>
    </div>
  );
}
