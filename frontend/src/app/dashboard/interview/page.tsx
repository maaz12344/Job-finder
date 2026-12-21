"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquare, Sparkles } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import type {
  InterviewFeedbackOutput,
  InterviewPrepOutput,
  JobListing,
  JobListResponse,
} from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function InterviewPrepPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [selectedJobId, setSelectedJobId] = useState("");
  const [prep, setPrep] = useState<InterviewPrepOutput | null>(null);
  const [activeQuestion, setActiveQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [feedbackOut, setFeedbackOut] = useState<InterviewFeedbackOutput | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
      return;
    }
    if (user) {
      apiFetch<JobListResponse>("/jobs?page_size=25")
        .then((res) => {
          setJobs(res.items);
          if (res.items.length > 0) setSelectedJobId(res.items[0].id);
        })
        .catch(() => {});
    }
  }, [user, loading, router]);

  const handleGenerate = async () => {
    if (!selectedJobId) return;
    setBusy(true);
    setError(null);
    try {
      const data = await apiFetch<InterviewPrepOutput>("/ai/interview-preparation", {
        method: "POST",
        body: JSON.stringify({ job_id: selectedJobId }),
      });
      setPrep(data);
      const firstQ = data.technical_questions[0]?.question || data.hr_questions[0]?.question || "";
      setActiveQuestion(firstQ);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to generate questions.");
    } finally {
      setBusy(false);
    }
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuestion || !answer.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const out = await apiFetch<InterviewFeedbackOutput>("/ai/interview-feedback", {
        method: "POST",
        body: JSON.stringify({
          job_id: selectedJobId || null,
          question: activeQuestion,
          answer,
        }),
      });
      setFeedbackOut(out);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to evaluate answer.");
    } finally {
      setBusy(false);
    }
  };

  if (loading || !user) return null;

  return (
    <div className="w-full space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
          <MessageSquare className="h-5 w-5 text-blue-600" />
          AI Interview Preparation
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Generate role-specific technical, HR, and scenario questions using Ollama and receive
          structured feedback on your practice answers.
        </p>
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <Card className="mt-6">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <select
            value={selectedJobId}
            onChange={(e) => setSelectedJobId(e.target.value)}
            className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="">Select a job listing...</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} — {j.company_name}
              </option>
            ))}
          </select>
          <Button onClick={() => void handleGenerate()} disabled={busy || !selectedJobId}>
            <Sparkles className="mr-1.5 h-4 w-4" />
            {busy ? "Generating..." : "Generate Questions"}
          </Button>
        </CardContent>
      </Card>

      {prep && (
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {[
            { title: "Technical Questions", items: prep.technical_questions },
            { title: "Role-Specific Questions", items: prep.role_specific_questions },
            { title: "Scenario Questions", items: prep.scenario_questions },
            { title: "HR Questions", items: prep.hr_questions },
          ].map((group) => (
            <Card key={group.title}>
              <CardHeader>
                <CardTitle className="text-base">{group.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {group.items.map((q, idx) => (
                  <div
                    key={idx}
                    onClick={() => setActiveQuestion(q.question)}
                    className="cursor-pointer rounded-lg border border-slate-200 p-3 hover:border-slate-900"
                  >
                    <p className="font-medium text-slate-900">{q.question}</p>
                    <Badge variant="secondary" className="mt-1.5">
                      {q.focus_area}
                    </Badge>
                    <p className="mt-1.5 text-xs text-slate-600">{q.suggested_structure}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-base">Practice Answer &amp; AI Feedback</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleEvaluate} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium">Question</label>
              <input
                value={activeQuestion}
                onChange={(e) => setActiveQuestion(e.target.value)}
                placeholder="Click a generated question above or type your own..."
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Your Practice Answer</label>
              <textarea
                rows={4}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Write your answer here..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm"
              />
            </div>
            <Button type="submit" disabled={busy || !activeQuestion || !answer.trim()}>
              Get AI Feedback
            </Button>
          </form>

          {feedbackOut && (
            <div className="mt-6 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
              <p className="font-semibold text-slate-900">
                Score: {feedbackOut.score_out_of_10} / 10
              </p>
              <div>
                <p className="font-medium text-emerald-700">Strengths</p>
                <ul className="list-disc pl-5 text-xs text-slate-700">
                  {feedbackOut.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-medium text-amber-700">Improvements</p>
                <ul className="list-disc pl-5 text-xs text-slate-700">
                  {feedbackOut.improvements.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
              <p className="text-xs text-slate-600">
                <strong>Suggested Outline:</strong> {feedbackOut.improved_sample_outline}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
