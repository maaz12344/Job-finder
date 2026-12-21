"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, FileText, Sparkles, Trash2, Upload } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import type { ResumeItem } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function ResumesPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [selected, setSelected] = useState<ResumeItem | null>(null);
  const [uploading, setUploading] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  // Editable confirmation fields
  const [editSummary, setEditSummary] = useState("");
  const [editTechSkills, setEditTechSkills] = useState("");
  const [editSoftSkills, setEditSoftSkills] = useState("");
  const [editRoles, setEditRoles] = useState("");
  const [editYears, setEditYears] = useState("");

  const populateEditFields = (item: ResumeItem) => {
    const sd = item.extraction?.structured_data;
    setEditSummary(sd?.professional_summary || "");
    setEditTechSkills((sd?.technical_skills || []).join(", "));
    setEditSoftSkills((sd?.soft_skills || []).join(", "));
    setEditRoles((sd?.preferred_job_roles || item.extraction?.ai_profile?.suitable_job_titles || []).join(", "));
    setEditYears(
      sd?.total_experience_years !== null && sd?.total_experience_years !== undefined
        ? String(sd.total_experience_years)
        : ""
    );
  };

  const loadResumes = useCallback(async () => {
    try {
      const list = await apiFetch<ResumeItem[]>("/resumes");
      setResumes(list);
      if (list.length > 0 && !selected) {
        setSelected(list[0]);
        populateEditFields(list[0]);
      }
    } catch {
      // handled by auth/empty state
    }
  }, [selected]);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
      return;
    }
    if (user && user.role === "candidate") {
      void loadResumes();
    }
  }, [user, loading, router, loadResumes]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const created = await apiFetch<ResumeItem>("/resumes/upload", {
        method: "POST",
        body: formData,
      });
      setResumes((prev) => [created, ...prev]);
      setSelected(created);
      populateEditFields(created);
      setFeedback({ type: "ok", msg: `Uploaded "${created.original_filename}" successfully.` });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Failed to upload resume.",
      });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleAnalyze = async (resumeId: string) => {
    setAnalyzingId(resumeId);
    setFeedback(null);
    try {
      await apiFetch(`/resumes/${resumeId}/analyze`, { method: "POST" });
      const updated = await apiFetch<ResumeItem>(`/resumes/${resumeId}`);
      setResumes((prev) => prev.map((r) => (r.id === resumeId ? updated : r)));
      setSelected(updated);
      populateEditFields(updated);
      setFeedback({ type: "ok", msg: "AI analysis completed via Ollama." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "AI analysis failed.",
      });
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleConfirmProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setConfirming(true);
    setFeedback(null);
    const splitCsv = (s: string) =>
      s
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);

    try {
      await apiFetch(`/resumes/${selected.id}/profile`, {
        method: "PUT",
        body: JSON.stringify({
          summary: editSummary || null,
          total_experience_years: editYears ? Number(editYears) : null,
          technical_skills: splitCsv(editTechSkills),
          soft_skills: splitCsv(editSoftSkills),
          preferred_roles: splitCsv(editRoles),
          education: selected.extraction?.structured_data?.education || [],
          experience: selected.extraction?.structured_data?.experience || [],
          certifications: selected.extraction?.structured_data?.certifications || [],
          projects: selected.extraction?.structured_data?.projects || [],
        }),
      });
      const updated = await apiFetch<ResumeItem>(`/resumes/${selected.id}`);
      setResumes((prev) => prev.map((r) => (r.id === selected.id ? updated : r)));
      setSelected(updated);
      setFeedback({ type: "ok", msg: "Profile confirmed and synced to your candidate profile." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Failed to save confirmed profile.",
      });
    } finally {
      setConfirming(false);
    }
  };

  const handleDelete = async (resumeId: string) => {
    setFeedback(null);
    try {
      await apiFetch(`/resumes/${resumeId}`, { method: "DELETE" });
      const remaining = resumes.filter((r) => r.id !== resumeId);
      setResumes(remaining);
      if (selected?.id === resumeId) {
        const next = remaining[0] || null;
        setSelected(next);
        if (next) populateEditFields(next);
      }
      setFeedback({ type: "ok", msg: "Resume deleted." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Delete failed.",
      });
    }
  };

  if (loading || !user) return null;

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Resume Management &amp; AI Profiling
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload PDF or DOCX resumes, extract text, analyze with local Ollama models, and confirm
            your structured profile.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800">
          <Upload className="h-4 w-4" />
          <span>{uploading ? "Uploading..." : "Upload Resume (PDF/DOCX)"}</span>
          <input
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            disabled={uploading}
            onChange={handleUpload}
          />
        </label>
      </div>

      {feedback && (
        <div
          className={`mt-4 rounded-lg border p-3 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.msg}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Uploaded Resumes ({resumes.length})
          </h2>
          {resumes.length === 0 ? (
            <Card>
              <CardContent className="text-sm text-slate-500">
                No resumes uploaded yet. Upload a PDF or DOCX to get started.
              </CardContent>
            </Card>
          ) : (
            resumes.map((r) => (
              <Card
                key={r.id}
                className={`cursor-pointer transition-colors ${
                  selected?.id === r.id ? "border-slate-900 ring-1 ring-slate-900" : ""
                }`}
                onClick={() => {
                  setSelected(r);
                  populateEditFields(r);
                }}
              >
                <CardContent className="flex items-start justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                      <p className="truncate text-sm font-medium text-slate-900">
                        {r.original_filename}
                      </p>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {(r.file_size_bytes / 1024).toFixed(1)} KB • {r.extraction_method || "extracted"}
                    </p>
                    <div className="mt-2 flex gap-1.5">
                      {r.extraction?.is_confirmed_by_candidate && (
                        <Badge variant="success">Confirmed</Badge>
                      )}
                      {r.extraction && !r.extraction.is_confirmed_by_candidate && (
                        <Badge variant="secondary">AI Analyzed</Badge>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDelete(r.id);
                    }}
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    title="Delete resume"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        <div className="space-y-6 lg:col-span-2">
          {selected ? (
            <>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="text-base">{selected.original_filename}</CardTitle>
                  <Button
                    size="sm"
                    onClick={() => void handleAnalyze(selected.id)}
                    disabled={analyzingId === selected.id}
                  >
                    <Sparkles className="mr-1.5 h-4 w-4" />
                    {analyzingId === selected.id ? "Analyzing with Ollama..." : "Analyze with AI"}
                  </Button>
                </CardHeader>
                <CardContent>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                    Extracted Text Preview
                  </label>
                  <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                    {selected.extracted_text || "No text extracted."}
                  </pre>
                </CardContent>
              </Card>

              {selected.extraction?.ai_profile && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">
                      AI Career Profile ({selected.extraction.model_used})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
                    <div>
                      <p className="font-medium text-slate-700">Experience Level</p>
                      <p className="mt-1 capitalize text-slate-900">
                        {selected.extraction.ai_profile.experience_level || "Not specified"}
                      </p>
                    </div>
                    <div>
                      <p className="font-medium text-slate-700">Suitable Job Titles</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {(selected.extraction.ai_profile.suitable_job_titles || []).map((t) => (
                          <Badge key={t} variant="secondary">
                            {t}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="font-medium text-slate-700">Suggested Missing Skills</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {(selected.extraction.ai_profile.missing_skills || []).map((s) => (
                          <Badge key={s} variant="outline">
                            {s}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="font-medium text-slate-700">Potential Career Paths</p>
                      <ul className="mt-1 list-disc pl-4 text-xs text-slate-600">
                        {(selected.extraction.ai_profile.potential_career_paths || []).map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Review &amp; Confirm Extracted Profile</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleConfirmProfile} className="space-y-4">
                    <div>
                      <label className="mb-1 block text-sm font-medium">Professional Summary</label>
                      <textarea
                        rows={3}
                        value={editSummary}
                        onChange={(e) => setEditSummary(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium">
                          Technical Skills (comma-separated)
                        </label>
                        <Input
                          value={editTechSkills}
                          onChange={(e) => setEditTechSkills(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium">
                          Soft Skills (comma-separated)
                        </label>
                        <Input
                          value={editSoftSkills}
                          onChange={(e) => setEditSoftSkills(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium">
                          Preferred Job Roles (comma-separated)
                        </label>
                        <Input value={editRoles} onChange={(e) => setEditRoles(e.target.value)} />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium">
                          Total Experience (Years)
                        </label>
                        <Input
                          type="number"
                          step="0.5"
                          min="0"
                          value={editYears}
                          onChange={(e) => setEditYears(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <Button type="submit" disabled={confirming}>
                        <Check className="mr-1.5 h-4 w-4" />
                        {confirming ? "Saving..." : "Confirm & Sync to Profile"}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </>
          ) : (
            <Card>
              <CardContent className="py-12 text-center text-sm text-slate-500">
                Select or upload a resume to view extracted text and run AI analysis.
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
