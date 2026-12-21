"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Mail,
  Pencil,
  Search,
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

type EmailTone = "executive" | "technical" | "concise";

export default function ApplicationsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [selected, setSelected] = useState<ApplicationItem | null>(null);

  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [coverLetter, setCoverLetter] = useState("");
  const [notes, setNotes] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");

  const [tone, setTone] = useState<EmailTone>("executive");
  const [customFocus, setCustomFocus] = useState("");
  const [emailViewMode, setEmailViewMode] = useState<"edit" | "preview">("edit");
  const [copiedEmail, setCopiedEmail] = useState(false);

  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const selectApp = useCallback((a: ApplicationItem | null) => {
    setSelected(a);
    setRecipient(a?.email_recipient || "");
    setSubject(a?.email_subject || "");
    setBody(a?.email_body || "");
    setCoverLetter(a?.cover_letter_text || "");
    setNotes(a?.notes || "");
    setFollowUpDate(a?.follow_up_date || "");
  }, []);

  const loadApps = useCallback(async () => {
    try {
      const list = await apiFetch<ApplicationItem[]>("/applications");
      setApps(list);
      setSelected((prev) => {
        if (prev) {
          const match = list.find((item) => item.id === prev.id);
          if (match) return match;
        }
        const first = list[0] || null;
        if (first) {
          setRecipient(first.email_recipient || "");
          setSubject(first.email_subject || "");
          setBody(first.email_body || "");
          setCoverLetter(first.cover_letter_text || "");
          setNotes(first.notes || "");
          setFollowUpDate(first.follow_up_date || "");
        }
        return first;
      });
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
      return;
    }
    if (user && user.role === "candidate") {
      void loadApps();
    }
  }, [user, loading, router, loadApps]);

  const filteredApps = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return apps.filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (q) {
        const hay = `${a.job.title} ${a.job.company_name} ${a.channel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [apps, statusFilter, searchTerm]);

  // Keep right-hand detail pane synchronized with active filter results
  useEffect(() => {
    if (filteredApps.length === 0) {
      if (selected !== null) selectApp(null);
      return;
    }
    if (!selected || !filteredApps.some((a) => a.id === selected.id)) {
      selectApp(filteredApps[0]);
    }
  }, [filteredApps, selected, selectApp]);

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
        body: JSON.stringify({
          job_id: selected.job_id,
          tone,
          custom_focus: customFocus.trim() || undefined,
        }),
      });
      setCoverLetter(res.cover_letter_text);
      setFeedback({
        type: "ok",
        msg: `Generated tailored cover letter (${tone} tone) from your verified profile.`,
      });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Generation failed." });
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateEmail = async (overrideTone?: EmailTone) => {
    if (!selected) return;
    const activeTone = overrideTone || tone;
    if (overrideTone) setTone(overrideTone);
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<GeneratedEmailOutput>("/ai/application-email", {
        method: "POST",
        body: JSON.stringify({
          job_id: selected.job_id,
          tone: activeTone,
          custom_focus: customFocus.trim() || undefined,
        }),
      });
      setSubject(res.subject);
      setBody(res.body);
      setFeedback({
        type: "ok",
        msg: `Tailored application email regenerated (${activeTone} style).`,
      });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Generation failed." });
    } finally {
      setBusy(false);
    }
  };

  const handleCopyEmail = async () => {
    if (!subject && !body) return;
    try {
      await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // ignore clipboard errors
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

  const countByStatus = (st: string) =>
    st === "all" ? apps.length : apps.filter((a) => a.status === st).length;

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Application Pipeline &amp; AI Outreach Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tailor role-specific emails and cover letters, verify mapped career-page fields, and
            approve submissions with full auditability.
          </p>
        </div>
        <Link href="/jobs">
          <Button variant="outline" size="sm">
            Discover More Roles
          </Button>
        </Link>
      </div>

      {/* Pipeline Metric Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Total Prepared", key: "all" },
          { label: "Awaiting Approval", key: "awaiting_approval" },
          { label: "Submitted", key: "applied" },
          { label: "Under Review", key: "under_review" },
          { label: "Interviews", key: "interview_scheduled" },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setStatusFilter(item.key)}
            className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
              statusFilter === item.key
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <p
              className={`text-xs font-medium ${
                statusFilter === item.key ? "text-slate-300" : "text-slate-500"
              }`}
            >
              {item.label}
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{countByStatus(item.key)}</p>
          </button>
        ))}
      </div>

      {/* Search + Segmented Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-lg border border-slate-200 bg-white p-1">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                statusFilter === st
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {st.replace("_", " ")} ({countByStatus(st)})
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter by role or company..."
            className="h-9 pl-8 text-xs"
          />
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.msg}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left Queue */}
        <div className="space-y-2.5 xl:col-span-4">
          {filteredApps.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center">
                <p className="text-sm font-medium text-slate-900">
                  No applications match this filter
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Clear the status filter or open any job listing to prepare an Email or Career-Page
                  application.
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  {statusFilter !== "all" && (
                    <Button size="sm" variant="outline" onClick={() => setStatusFilter("all")}>
                      Show All ({apps.length})
                    </Button>
                  )}
                  <Link href="/jobs">
                    <Button size="sm">Browse Jobs</Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : (
            filteredApps.map((a) => {
              const isSelected = selected?.id === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => selectApp(a)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "border-blue-600 bg-blue-50/40 ring-1 ring-blue-600"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-slate-900">{a.job.title}</p>
                    <Badge
                      variant={
                        a.status === "applied" || a.status === "offer_received"
                          ? "success"
                          : a.status === "awaiting_approval"
                            ? "warning"
                            : "secondary"
                      }
                    >
                      {a.status.replace("_", " ")}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {a.job.company_name} · {a.channel.replace("_", " ")} ·{" "}
                    <span className="tabular-nums">
                      {new Date(a.updated_at).toLocaleDateString()}
                    </span>
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Right Composer & Details */}
        <div className="space-y-6 xl:col-span-8">
          {selected ? (
            <>
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg">{selected.job.title}</CardTitle>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {selected.job.company_name} · {selected.job.location} ·{" "}
                      <span className="capitalize">{selected.channel.replace("_", " ")}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(selected.status === "awaiting_approval" || selected.status === "draft") && (
                      <>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => void handleApprove()}
                          disabled={busy}
                        >
                          <Send className="mr-1.5 h-3.5 w-3.5" />
                          Approve &amp; Submit
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleTransition("reject")}
                          disabled={busy}
                        >
                          <XCircle className="mr-1.5 h-3.5 w-3.5" />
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
                <CardContent className="space-y-6">
                  {selected.submission_confirmation && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                      <strong>Submission Confirmation:</strong>{" "}
                      <span className="font-mono">{selected.submission_confirmation}</span>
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

                  {/* Interactive AI Tailoring Controls */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                        AI Outreach Tailoring Controls
                      </p>
                      <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
                        {(
                          [
                            { id: "executive", label: "Balanced" },
                            { id: "technical", label: "Technical" },
                            { id: "concise", label: "Concise" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              selected.channel === "email"
                                ? void handleRegenerateEmail(opt.id)
                                : setTone(opt.id)
                            }
                            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                              tone === opt.id
                                ? "bg-slate-900 text-white"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Input
                        value={customFocus}
                        onChange={(e) => setCustomFocus(e.target.value)}
                        placeholder="Optional custom highlight (e.g., Led FastAPI migration cutting API latency 40%)"
                        className="h-9 flex-1 bg-white text-xs"
                      />
                      {selected.channel === "email" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleRegenerateEmail()}
                          disabled={busy}
                        >
                          <Sparkles className="mr-1.5 h-3.5 w-3.5 text-blue-600" />
                          Tailor Email
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleRegenerateCoverLetter()}
                        disabled={busy}
                      >
                        <Sparkles className="mr-1.5 h-3.5 w-3.5 text-blue-600" />
                        Tailor Cover Letter
                      </Button>
                    </div>
                  </div>

                  {selected.channel === "email" && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <Mail className="h-4 w-4 text-blue-600" />
                          Application Email
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                            <button
                              type="button"
                              onClick={() => setEmailViewMode("edit")}
                              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                                emailViewMode === "edit"
                                  ? "bg-white text-slate-900 shadow-xs"
                                  : "text-slate-600"
                              }`}
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setEmailViewMode("preview")}
                              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                                emailViewMode === "preview"
                                  ? "bg-white text-slate-900 shadow-xs"
                                  : "text-slate-600"
                              }`}
                            >
                              <Eye className="h-3 w-3" />
                              Preview
                            </button>
                          </div>
                          <Button size="sm" variant="ghost" onClick={() => void handleCopyEmail()}>
                            <Copy className="mr-1 h-3.5 w-3.5" />
                            {copiedEmail ? "Copied" : "Copy"}
                          </Button>
                        </div>
                      </div>

                      {emailViewMode === "preview" ? (
                        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-sm">
                          <div className="border-b border-slate-100 pb-3 text-xs space-y-1">
                            <p className="text-slate-500">
                              <span className="font-medium text-slate-700">To:</span>{" "}
                              {recipient || "hiring@company.com"}
                            </p>
                            <p className="text-slate-500">
                              <span className="font-medium text-slate-700">Subject:</span>{" "}
                              <span className="font-semibold text-slate-900">{subject}</span>
                            </p>
                          </div>
                          <div className="whitespace-pre-wrap leading-relaxed text-slate-800">
                            {body}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-xs font-medium text-slate-700">
                                Recipient Email
                              </label>
                              <Input
                                type="email"
                                value={recipient}
                                onChange={(e) => setRecipient(e.target.value)}
                                placeholder="hiring@company.com"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-medium text-slate-700">
                                Email Subject
                              </label>
                              <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
                            </div>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-700">
                              Email Body
                            </label>
                            <textarea
                              rows={9}
                              value={body}
                              onChange={(e) => setBody(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 p-3.5 text-sm leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-sm font-semibold text-slate-900">Cover Letter</label>
                      {coverLetter && (
                        <Button size="sm" variant="ghost" onClick={handleDownloadCoverLetter}>
                          <Download className="mr-1.5 h-3.5 w-3.5" />
                          Download .txt
                        </Button>
                      )}
                    </div>
                    <textarea
                      rows={8}
                      value={coverLetter}
                      onChange={(e) => setCoverLetter(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 p-3.5 text-sm leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Follow-up Date
                      </label>
                      <Input
                        type="date"
                        value={followUpDate}
                        onChange={(e) => setFollowUpDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Personal Notes
                      </label>
                      <Input
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Recruiter contact, referral info, next step..."
                      />
                    </div>
                  </div>

                  <div className="flex justify-end border-t border-slate-100 pt-4">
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
                    <div
                      key={ev.id}
                      className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-0"
                    >
                      <span>
                        <strong className="text-slate-900">{ev.event_type}</strong>
                        {ev.to_status ? ` → ${ev.to_status.replace("_", " ")}` : ""}
                      </span>
                      <span className="tabular-nums text-slate-400">
                        {new Date(ev.created_at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </>
          ) : (
            <Card>
              <CardContent className="py-16 text-center text-sm text-slate-500">
                {apps.length === 0
                  ? "No applications prepared yet. Open any job listing to draft a tailored Email or Career-Page application."
                  : "No applications match the active filter. Choose another status filter on the left."}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
