"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Trash2 } from "lucide-react";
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
      setFeedback({ type: "ok", msg: `Connected ${created.provider} (${created.email_address}).` });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Failed to connect email.",
      });
    }
  };

  const handleDisconnect = async (id: string) => {
    try {
      await apiFetch(`/email-connections/${id}`, { method: "DELETE" });
      setConnections((prev) => prev.filter((c) => c.id !== id));
    } catch {
      // ignore
    }
  };

  if (loading || !user) return null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-slate-900">Email Integration Settings</h1>
      <p className="mt-1 text-sm text-slate-600">
        Connect your authorized Gmail or Microsoft Graph account. OAuth tokens are encrypted at rest
        and can be disconnected at any time.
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

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Connected Accounts</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {connections.length === 0 ? (
              <p className="text-sm text-slate-500">No email accounts connected.</p>
            ) : (
              connections.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
                >
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-medium capitalize">
                      <Mail className="h-4 w-4 text-blue-600" />
                      {c.provider}
                    </p>
                    <p className="text-xs text-slate-600">{c.email_address}</p>
                    <Badge variant="success" className="mt-1">
                      Sent today: {c.daily_sent_count} / 20
                    </Badge>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleDisconnect(c.id)}
                    title="Disconnect"
                  >
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Connect OAuth Email Provider</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleConnect} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium">Provider</label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as "gmail" | "microsoft")}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="gmail">Gmail API</option>
                  <option value="microsoft">Microsoft Graph</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Email Address</label>
                <Input
                  type="email"
                  required
                  value={emailAddress}
                  onChange={(e) => setEmailAddress(e.target.value)}
                  placeholder="you@gmail.com"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">OAuth Access Token</label>
                <Input
                  type="password"
                  required
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder="Paste authorized OAuth token"
                />
              </div>
              <Button type="submit" className="w-full">
                Save Encrypted Connection
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
