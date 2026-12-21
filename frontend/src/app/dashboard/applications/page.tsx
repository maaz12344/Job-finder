"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Send, XCircle } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import type { ApplicationItem } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function ApplicationsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [selected, setSelected] = useState<ApplicationItem | null>(null);
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [coverLetter, setCoverLetter] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const selectApp = (a: ApplicationItem) => {
    setSelected(a);
    setRecipient(a.email_recipient || "");
    setSubject(a.email_subject || "");
    setBody(a.email_body || "");
    setCoverLetter(a.cover_letter_text || "");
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
        }),
      });
      setApps((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      selectApp(updated);
      setFeedback({ type: "ok", msg: "Draft saved." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Save failed." });
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async () => {
    if (!selected) return;
    setBusy(true);
    setFeedback(null);
    try {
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
      setFeedback({ type: "ok", msg: `Application marked as ${updated.status}.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Action failed." });
    } finally {
      setBusy(false);
    }
  };

  if (loading || !user) return null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-slate-900">Application Tracking &amp; Approval</h1>
      <p className="mt-1 text-sm text-slate-600">
        Review generated emails and cover letters. Nothing is sent without your explicit approval.
      </p>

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
          {apps.length === 0 ? (
            <Card>
              <CardContent className="text-sm text-slate-500">
                No applications yet. Open any job listing and click &ldquo;Prepare Application&rdquo;.
              </CardContent>
            </Card>
          ) : (
            apps.map((a) => (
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
                  <div className="mt-2 flex items-center gap-2">
                    <Badge variant={a.status === "applied" ? "success" : "secondary"}>
                      {a.status.replace("_", " ")}
                    </Badge>
                    <Badge variant="outline">{a.channel}</Badge>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        <div className="lg:col-span-2">
          {selected ? (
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
              <CardContent className="space-y-4">
                {selected.channel === "email" && (
                  <>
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
                  <label className="mb-1 block text-sm font-medium">Cover Letter</label>
                  <textarea
                    rows={6}
                    value={coverLetter}
                    onChange={(e) => setCoverLetter(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end">
                  <Button variant="outline" onClick={() => void handleSaveDraft()} disabled={busy}>
                    <Check className="mr-1.5 h-4 w-4" />
                    Save Edits
                  </Button>
                </div>
              </CardContent>
            </Card>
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
