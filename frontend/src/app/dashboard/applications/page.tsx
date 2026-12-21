"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Globe,
  Send,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import type {
  ApplicationItem,
  CareerPagePreparationResult,
  CoverLetterResponse,
  GeneratedEmailOutput,
} from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const STATUS_FILTERS = [
  "all",
  "awaiting_approval",
  "applied",
  "under_review",
  "interview_scheduled",
  "offer_received",
  "rejected",
  "withdrawn",
];

export default function ApplicationsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<ApplicationItem | null>(null);
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [coverLetter, setCoverLetter] = useState("");
  const [notes, setNotes] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const selectApp = (a: ApplicationItem) => {
    setSelected(a);
    setRecipient(a.email_recipient || "");
    setSubject(a.email_subject || "");
    setBody(a.email_body || "");
    setCoverLetter(a.cover_letter_text || "");
    setNotes(a.notes || "");
    setFollowUpDate(a.follow_up_date || "");
  };

  const loadApps = useCallback(async () => {
    try {
      const list = await apiFetch<ApplicationItem[]>("/applications");
      setApps(list);
      if (list.length > 0 && !selected) {
        selectApp(list[0]);
      }
    } catch {
      // ignore
    }
  }, [selected]);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
      return;
    }
    if (user && user.role === "candidate") {
      void loadApps();
    }
  }, [user, loading, router, loadApps]);

  const handleSaveDraft = async () => {
    if (!selected) return;
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await apiFetch<ApplicationItem>(`/applications/${selected.id}`, {
        method: "PUT",
        body: JSON.stringify({
          email_recipient: recipient || null,
          email_subject: subject || null,
          email_body: body || null,
          cover_letter_text: coverLetter || null,
          notes: notes || null,
          follow_up_date: followUpDate || null,
        }),
      });
      setApps((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      selectApp(updated);
      setFeedback({ type: "ok", msg: "Application draft and tracking notes saved." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Save failed." });
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateCoverLetter = async () => {
    if (!selected) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<CoverLetterResponse>("/ai/cover-letter", {
        method: "POST",
        body: JSON.stringify({ job_id: selected.job_id }),
      });
      setCoverLetter(res.cover_letter_text);
      setFeedback({ type: "ok", msg: "Generated updated cover letter draft." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Generation failed." });
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateEmail = async () => {
    if (!selected) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<GeneratedEmailOutput>("/ai/application-email", {
        method: "POST",
        body: JSON.stringify({ job_id: selected.job_id }),
      });
      setSubject(res.subject);
      setBody(res.body);
      setFeedback({ type: "ok", msg: "Generated tailored application email." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Generation failed." });
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshCareerPrep = async () => {
    if (!selected) return;
    setBusy(true);
    setFeedback(null);
    try {
      const prep = await apiFetch<CareerPagePreparationResult>("/applications/career-page/prepare", {
        method: "POST",
        body: JSON.stringify({ job_id: selected.job_id, resume_id: selected.resume_id }),
      });
      const updated = await apiFetch<ApplicationItem>(`/applications/${selected.id}`, {
        method: "PUT",
        body: JSON.stringify({ career_page_prep: prep }),
      });
      setApps((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      selectApp(updated);
      setFeedback({ type: "ok", msg: "Career-page form fields refreshed from your profile." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Refresh failed." });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadCoverLetter = () => {
    if (!selected || !coverLetter) return;
    const blob = new Blob([coverLetter], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cover-letter-${selected.job.company_name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleApprove = async () => {
    if (!selected) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch<ApplicationItem>(`/applications/${selected.id}`, {
        method: "PUT",
        body: JSON.stringify({
          email_recipient: recipient || null,
          email_subject: subject || null,
          email_body: body || null,
          cover_letter_text: coverLetter || null,
          notes: notes || null,
          follow_up_date: followUpDate || null,
        }),
      });
      const updated = await apiFetch<ApplicationItem>(`/applications/${selected.id}/approve`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setApps((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      selectApp(updated);
      setFeedback({ type: "ok", msg: "Application approved and submitted." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Approval failed." });
    } finally {
      setBusy(false);
    }
  };

  const handleTransition = async (action: "reject" | "withdraw") => {
    if (!selected) return;
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await apiFetch<ApplicationItem>(`/applications/${selected.id}/${action}`, {
        method: "POST",
      });
      setApps((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      selectApp(updated);
      setFeedback({ type: "ok", msg: `Application marked as ${updated.status.replace("_", " ")}.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Action failed." });
    } finally {
      setBusy(false);
    }
  };

  if (loading || !user) return null;

  const filteredApps =
    statusFilter === "all" ? apps : apps.filter((a) => a.status === statusFilter);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-slate-900">Application Tracking &amp; Approval</h1>
      <p className="mt-1 text-sm text-slate-600">
        Review generated emails, cover letters, and career-page form mappings. Nothing is submitted
        without your explicit approval.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {STATUS_FILTERS.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
              statusFilter === st
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {st.replace("_", " ")}
          </button>
        ))}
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
          {filteredApps.length === 0 ? (
            <Card>
              <CardContent className="text-sm text-slate-500">
                No applications match this status. Open any job listing and prepare an Email or
                Career-Page application.
              </CardContent>
            </Card>
          ) : (
            filteredApps.map((a) => (
              <Card
                key={a.id}
                className={`cursor-pointer ${
                  selected?.id === a.id ? "border-slate-900 ring-1 ring-slate-900" : ""
                }`}
                onClick={() => selectApp(a)}
              >
                <CardContent className="p-4">
                  <p className="font-semibold text-slate-900">{a.job.title}</p>
                  <p className="text-xs text-slate-600">{a.job.company_name}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        a.status === "applied" || a.status === "offer_received"
                          ? "success"
                          : "secondary"
                      }
                    >
                      {a.status.replace("_", " ")}
                    </Badge>
                    <Badge variant="outline">{a.channel.replace("_", " ")}</Badge>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        <div className="space-y-6 lg:col-span-2">
          {selected ? (
            <>
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>{selected.job.title}</CardTitle>
                    <p className="text-sm text-slate-600">{selected.job.company_name}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(selected.status === "awaiting_approval" || selected.status === "draft") && (
                      <>
                        <Button size="sm" onClick={() => void handleApprove()} disabled={busy}>
                          <Send className="mr-1.5 h-4 w-4" />
                          Approve &amp; Submit
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleTransition("reject")}
                          disabled={busy}
                        >
                          <XCircle className="mr-1.5 h-4 w-4" />
                          Reject
                        </Button>
                      </>
                    )}
                    {selected.status === "applied" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleTransition("withdraw")}
                        disabled={busy}
                      >
                        Withdraw
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-5">
                  {selected.submission_confirmation && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                      <strong>Submission Confirmation:</strong> {selected.submission_confirmation}
                    </div>
                  )}

                  {selected.channel === "career_page" && (
                    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <Globe className="h-4 w-4 text-emerald-600" />
                          Career-Page Form Assistant (
                          {selected.career_page_prep?.adapter_name.replace("_", " ") || "adapter"})
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleRefreshCareerPrep()}
                            disabled={busy}
                          >
                            Refresh Form Mapping
                          </Button>
                          {selected.application_url && (
                            <a href={selected.application_url} target="_blank" rel="noreferrer">
                              <Button size="sm" variant="outline">
                                Open Official Form
                                <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                              </Button>
                            </a>
                          )}
                        </div>
                      </div>

                      {selected.career_page_prep?.requires_manual_action &&
                        selected.career_page_prep.manual_action_reason && (
                          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{selected.career_page_prep.manual_action_reason}</span>
                          </div>
                        )}

                      {selected.career_page_prep?.detected_fields && (
                        <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                          {selected.career_page_prep.detected_fields.map((f) => (
                            <div
                              key={f.field_name}
                              className="flex items-center justify-between px-3 py-2 text-xs"
                            >
                              <span className="font-medium text-slate-800">
                                {f.field_name}{" "}
                                <span className="text-slate-400">({f.field_type})</span>
                              </span>
                              {f.requires_manual_input ? (
                                <Badge variant="outline">Manual input required</Badge>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  {f.mapped_value}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {selected.channel === "email" && (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Email Draft
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleRegenerateEmail()}
                          disabled={busy}
                        >
                          <Sparkles className="mr-1.5 h-3.5 w-3.5 text-indigo-600" />
                          Regenerate Email
                        </Button>
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium">Recipient Email</label>
                        <Input
                          type="email"
                          value={recipient}
                          onChange={(e) => setRecipient(e.target.value)}
                          placeholder="hiring@company.com"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium">Email Subject</label>
                        <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium">Email Body</label>
                        <textarea
                          rows={5}
                          value={body}
                          onChange={(e) => setBody(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-slate-900 focus:outline-none"
                        />
                      </div>
                    </>
                  )}

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-sm font-medium">Cover Letter</label>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleRegenerateCoverLetter()}
                          disabled={busy}
                        >
                          <Sparkles className="mr-1.5 h-3.5 w-3.5 text-indigo-600" />
                          Regenerate with AI
                        </Button>
                        {coverLetter && (
                          <Button size="sm" variant="ghost" onClick={handleDownloadCoverLetter}>
                            <Download className="mr-1.5 h-3.5 w-3.5" />
                            Download .txt
                          </Button>
                        )}
                      </div>
                    </div>
                    <textarea
                      rows={6}
                      value={coverLetter}
                      onChange={(e) => setCoverLetter(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-sm font-medium">Follow-up Date</label>
                      <Input
                        type="date"
                        value={followUpDate}
                        onChange={(e) => setFollowUpDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium">Personal Notes</label>
                      <Input
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Recruiter contact, referral info, next step..."
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Button variant="outline" onClick={() => void handleSaveDraft()} disabled={busy}>
                      <Check className="mr-1.5 h-4 w-4" />
                      Save Edits
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Clock className="h-4 w-4 text-slate-500" />
                    Application Activity Timeline
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-slate-600">
                  {selected.events.map((ev) => (
                    <div key={ev.id} className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-0">
                      <span>
                        <strong className="text-slate-900">{ev.event_type}</strong>
                        {ev.to_status ? ` → ${ev.to_status.replace("_", " ")}` : ""}
                      </span>
                      <span className="text-slate-400">
                        {new Date(ev.created_at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </>
          ) : (
            <Card>
              <CardContent className="py-12 text-center text-sm text-slate-500">
                Select an application to review or approve.
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
