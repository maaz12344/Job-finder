"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import type { EmailConnectionItem } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function EmailSettingsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [connections, setConnections] = useState<EmailConnectionItem[]>([]);
  const [provider, setProvider] = useState<"gmail" | "microsoft">("gmail");
  const [emailAddress, setEmailAddress] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const loadConnections = async () => {
    try {
      const list = await apiFetch<EmailConnectionItem[]>("/email-connections");
      setConnections(list);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
      return;
    }
    if (user && user.role === "candidate") {
      void loadConnections();
    }
  }, [user, loading, router]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const created = await apiFetch<EmailConnectionItem>("/email-connections/connect", {
        method: "POST",
        body: JSON.stringify({
          provider,
          email_address: emailAddress,
          access_token: accessToken,
        }),
      });
      setConnections((prev) => [
        ...prev.filter((c) => c.provider !== created.provider),
        created,
      ]);
      setAccessToken("");
      setFeedback({
        type: "ok",
        msg: `Connected ${created.provider === "gmail" ? "Gmail API" : "Microsoft Graph"} (${created.email_address}).`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Failed to connect email.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async (id: string) => {
    setFeedback(null);
    try {
      await apiFetch(`/email-connections/${id}`, { method: "DELETE" });
      setConnections((prev) => prev.filter((c) => c.id !== id));
      setFeedback({ type: "ok", msg: "Email connection revoked and removed." });
    } catch {
      setFeedback({ type: "err", msg: "Failed to disconnect email provider." });
    }
  };

  const handleFillSandbox = () => {
    setEmailAddress(user?.email || "candidate@globalhire.ai");
    setAccessToken("oauth_sandbox_token_for_local_preview");
    setFeedback(null);
  };

  if (loading || !user) return null;

  const totalSentToday = connections.reduce((acc, c) => acc + c.daily_sent_count, 0);
  const totalDailyQuota = Math.max(20, connections.length * 20);

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Email Integration &amp; Outbound Guardrails
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Authorize Gmail or Microsoft Graph to send candidate-approved application emails with
            encrypted token storage and daily rate protection.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleFillSandbox}>
          <KeyRound className="mr-1.5 h-3.5 w-3.5" />
          Prefill Local Preview Token
        </Button>
      </div>

      {/* Operational KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Connected Mailboxes</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
              {connections.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {connections.length > 0 ? "Ready for approved outreach" : "No provider authorized yet"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Daily Outbound Usage</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
              {totalSentToday} <span className="text-sm font-normal text-slate-400">/ {totalDailyQuota}</span>
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-blue-600 transition-all"
                style={{ width: `${Math.min(100, (totalSentToday / totalDailyQuota) * 100)}%` }}
              />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Approval &amp; Token Policy</p>
            <p className="mt-1 flex items-center gap-1.5 text-base font-semibold text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
              Human-Gated · Encrypted
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Emails never send without explicit click approval.
            </p>
          </CardContent>
        </Card>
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
        {/* Left: Connected Mailboxes & Security Breakdown */}
        <div className="space-y-6 xl:col-span-7">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Connected Email Accounts</CardTitle>
              <span className="text-xs text-slate-500 tabular-nums">
                {connections.length} active
              </span>
            </CardHeader>
            <CardContent className="space-y-3">
              {connections.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
                  <Mail className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-3 text-sm font-medium text-slate-900">
                    No email provider connected
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Connect Gmail or Microsoft Graph on the right to dispatch tailored application
                    emails directly from your own mailbox.
                  </p>
                </div>
              ) : (
                connections.map((c) => {
                  const pct = Math.min(100, (c.daily_sent_count / 20) * 100);
                  return (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-4"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                            <Mail className="h-4 w-4" />
                          </span>
                          <div>
                            <p className="text-sm font-semibold capitalize text-slate-900">
                              {c.provider === "gmail" ? "Gmail API" : "Microsoft Graph"}
                            </p>
                            <p className="text-xs text-slate-600">{c.email_address}</p>
                          </div>
                          <Badge variant="success" className="ml-2">
                            Active
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-500">
                          <span className="tabular-nums">
                            Sent today: <strong className="text-slate-800">{c.daily_sent_count} / 20</strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Scopes: {c.scopes.join(", ")}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Connected {new Date(c.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        <div className="h-1.5 max-w-xs overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleDisconnect(c.id)}
                        className="text-red-600 hover:border-red-300 hover:bg-red-50"
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                        Disconnect
                      </Button>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>OAuth Permissions &amp; Delivery Safeguards</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 text-xs text-slate-600">
              <div className="space-y-1.5 rounded-lg bg-slate-50 p-3.5">
                <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                  <Lock className="h-3.5 w-3.5 text-blue-600" />
                  Encrypted Token Storage
                </p>
                <p>
                  Access tokens are encrypted at rest with Fernet symmetric encryption before
                  persistence and can be revoked immediately.
                </p>
              </div>
              <div className="space-y-1.5 rounded-lg bg-slate-50 p-3.5">
                <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Explicit Candidate Approval
                </p>
                <p>
                  Every generated outreach email stays in review until you edit and click Approve
                  &amp; Submit in Applications.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Connect Provider Form */}
        <div className="xl:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle>Authorize Email Provider</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleConnect} className="space-y-5">
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Select Provider
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setProvider("gmail")}
                      className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                        provider === "gmail"
                          ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <p className="text-sm font-semibold text-slate-900">Gmail API</p>
                      <p className="mt-0.5 text-xs text-slate-500">Google Workspace / Gmail</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setProvider("microsoft")}
                      className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                        provider === "microsoft"
                          ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <p className="text-sm font-semibold text-slate-900">Microsoft Graph</p>
                      <p className="mt-0.5 text-xs text-slate-500">Outlook / M365</p>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-800">
                    Sender Email Address
                  </label>
                  <Input
                    type="email"
                    required
                    value={emailAddress}
                    onChange={(e) => setEmailAddress(e.target.value)}
                    placeholder={provider === "gmail" ? "you@gmail.com" : "you@outlook.com"}
                    autoComplete="email"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-800">
                    OAuth Access Token
                  </label>
                  <div className="relative">
                    <Input
                      type={showToken ? "text" : "password"}
                      required
                      value={accessToken}
                      onChange={(e) => setAccessToken(e.target.value)}
                      placeholder="Paste authorized OAuth bearer token"
                      autoComplete="off"
                      className="pr-10 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowToken((s) => !s)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showToken ? "Hide token" : "Show token"}
                    >
                      {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Scope limited to outbound send authorization. Use &ldquo;Prefill Local Preview
                    Token&rdquo; above if testing locally.
                  </p>
                </div>

                <Button type="submit" variant="primary" className="w-full" disabled={saving}>
                  <ShieldCheck className="mr-1.5 h-4 w-4" />
                  {saving ? "Encrypting & Saving..." : "Save Encrypted Connection"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
