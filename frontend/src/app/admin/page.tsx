"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Globe2,
  RefreshCw,
  Shield,
  Users,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import type {
  AdminOverview,
  AuditLogItem,
  CompanyBoardItem,
  JobSourceItem,
  SupportedCountry,
  SyncResultItem,
  User,
} from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type AdminTab = "sources" | "users" | "countries" | "logs";

export default function AdminConsolePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [tab, setTab] = useState<AdminTab>("sources");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [sources, setSources] = useState<JobSourceItem[]>([]);
  const [boards, setBoards] = useState<CompanyBoardItem[]>([]);
  const [countries, setCountries] = useState<SupportedCountry[]>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  // Add source form
  const [srcName, setSrcName] = useState("");
  const [srcType, setSrcType] = useState("greenhouse");
  const [srcBaseUrl, setSrcBaseUrl] = useState("");

  // Register company board form
  const [boardCompany, setBoardCompany] = useState("");
  const [boardProvider, setBoardProvider] = useState("greenhouse");
  const [boardIdentifier, setBoardIdentifier] = useState("");
  const [boardCareerUrl, setBoardCareerUrl] = useState("");
  const [boardCountry, setBoardCountry] = useState("United States");
  const [syncingAll, setSyncingAll] = useState(false);
  const [feedCountry, setFeedCountry] = useState("in");
  const [syncingFeeds, setSyncingFeeds] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [ov, usr, src, brd, cnt, aud] = await Promise.all([
        apiFetch<AdminOverview>("/admin/overview"),
        apiFetch<User[]>("/admin/users"),
        apiFetch<JobSourceItem[]>("/admin/job-sources"),
        apiFetch<CompanyBoardItem[]>("/admin/company-boards"),
        apiFetch<SupportedCountry[]>("/admin/countries"),
        apiFetch<AuditLogItem[]>("/admin/audit-logs"),
      ]);
      setOverview(ov);
      setUsers(usr);
      setSources(src);
      setBoards(brd);
      setCountries(cnt);
      setLogs(aud);
    } catch {
      // handled by auth redirect
    }
  }, []);

  useEffect(() => {
    if (!loading && (!user || user.role !== "admin")) {
      router.push("/login");
      return;
    }
    if (user && user.role === "admin") {
      void loadAll();
    }
  }, [user, loading, router, loadAll]);

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const created = await apiFetch<JobSourceItem>("/admin/job-sources", {
        method: "POST",
        body: JSON.stringify({
          name: srcName,
          source_type: srcType,
          base_url: srcBaseUrl || null,
        }),
      });
      setSources((prev) => [...prev, created]);
      setSrcName("");
      setSrcBaseUrl("");
      setFeedback({ type: "ok", msg: `Added job source "${created.name}".` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Failed to add source." });
    }
  };

  const handleToggleSource = async (id: string) => {
    const updated = await apiFetch<JobSourceItem>(`/admin/job-sources/${id}/toggle`, {
      method: "POST",
    });
    setSources((prev) => prev.map((s) => (s.id === id ? updated : s)));
  };

  const handleRegisterBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const created = await apiFetch<CompanyBoardItem>("/admin/company-boards", {
        method: "POST",
        body: JSON.stringify({
          company_name: boardCompany,
          ats_provider: boardProvider,
          ats_identifier: boardIdentifier || boardCareerUrl,
          career_page_url: boardCareerUrl || null,
          country: boardCountry,
        }),
      });
      setBoards((prev) => [...prev, created]);
      setBoardCompany("");
      setBoardIdentifier("");
      setBoardCareerUrl("");
      setFeedback({ type: "ok", msg: `Registered ATS board for ${created.company_name}.` });
      void loadAll();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Registration failed." });
    }
  };

  const handleSyncBoard = async (id: string) => {
    setSyncingId(id);
    setFeedback(null);
    try {
      const res = await apiFetch<SyncResultItem>(`/admin/company-boards/${id}/sync`, {
        method: "POST",
      });
      if (res.errors.length > 0) {
        setFeedback({ type: "err", msg: res.errors.join("; ") });
      } else {
        setFeedback({
          type: "ok",
          msg: `Synced board: ${res.fetched_count} fetched (${res.created_count} created, ${res.updated_count} updated, ${res.deduplicated_count} deduped).`,
        });
      }
      void loadAll();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Sync failed." });
    } finally {
      setSyncingId(null);
    }
  };

  const handleSyncAllBoards = async () => {
    setSyncingAll(true);
    setFeedback(null);
    try {
      const results = await apiFetch<SyncResultItem[]>("/admin/company-boards/sync-all", {
        method: "POST",
      });
      const totals = results.reduce(
        (acc, r) => ({
          fetched: acc.fetched + r.fetched_count,
          created: acc.created + r.created_count,
          updated: acc.updated + r.updated_count,
        }),
        { fetched: 0, created: 0, updated: 0 }
      );
      setFeedback({
        type: "ok",
        msg: `Synced ${results.length} active boards: ${totals.fetched} fetched (${totals.created} created, ${totals.updated} updated).`,
      });
      void loadAll();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Bulk sync failed." });
    } finally {
      setSyncingAll(false);
    }
  };

  const handleSyncMarketFeeds = async () => {
    setSyncingFeeds(true);
    setFeedback(null);
    try {
      const results = await apiFetch<SyncResultItem[]>(
        `/admin/job-sources/sync-feeds?country=${encodeURIComponent(feedCountry)}`,
        { method: "POST" }
      );
      const totals = results.reduce(
        (acc, r) => ({
          fetched: acc.fetched + r.fetched_count,
          created: acc.created + r.created_count,
          updated: acc.updated + r.updated_count,
        }),
        { fetched: 0, created: 0, updated: 0 }
      );
      setFeedback({
        type: "ok",
        msg: `Synced ${results.length} market aggregators (${feedCountry.toUpperCase()}): ${totals.fetched} fetched (${totals.created} created, ${totals.updated} updated).`,
      });
      void loadAll();
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Market feed sync failed.",
      });
    } finally {
      setSyncingFeeds(false);
    }
  };

  const handleToggleBoard = async (id: string) => {
    const updated = await apiFetch<CompanyBoardItem>(`/admin/company-boards/${id}/toggle`, {
      method: "POST",
    });
    setBoards((prev) => prev.map((b) => (b.id === id ? updated : b)));
  };

  const handleToggleUser = async (id: string) => {
    setFeedback(null);
    try {
      const updated = await apiFetch<User>(`/admin/users/${id}/toggle`, { method: "POST" });
      setUsers((prev) => prev.map((u) => (u.id === id ? updated : u)));
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Action failed." });
    }
  };

  const handleToggleCountry = async (code: string) => {
    const updated = await apiFetch<SupportedCountry>(`/admin/countries/${code}/toggle`, {
      method: "POST",
    });
    setCountries((prev) => prev.map((c) => (c.code === code ? updated : c)));
  };

  if (loading || !user) return null;

  return (
    <div className="w-full space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
          <Shield className="h-6 w-6 text-blue-600" />
          Administrator Console
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Govern users, ATS connectors, supported global markets, and security audit logs.
        </p>
      </div>

      {overview && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Total Users", value: overview.total_users },
            { label: "Active Jobs", value: overview.active_jobs },
            { label: "Applications", value: overview.total_applications },
            { label: "Active ATS Boards", value: overview.active_boards },
            { label: "Active Markets", value: overview.active_countries },
          ].map((stat) => (
            <Card key={stat.label}>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-slate-500">{stat.label}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{stat.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "sources", label: "Sources & ATS Boards" },
            { id: "users", label: "User Management" },
            { id: "countries", label: "Supported Countries" },
            { id: "logs", label: "Audit Logs" },
          ] as const
        ).map((t) => (
          <Button
            key={t.id}
            size="sm"
            variant={tab === t.id ? "default" : "outline"}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </Button>
        ))}
      </div>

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

      {tab === "sources" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Register Company ATS Board</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleRegisterBoard} className="space-y-3 text-sm">
                  <Input
                    required
                    placeholder="Company Name (e.g. Stripe)"
                    value={boardCompany}
                    onChange={(e) => setBoardCompany(e.target.value)}
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <select
                      value={boardProvider}
                      onChange={(e) => setBoardProvider(e.target.value)}
                      className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="greenhouse">Greenhouse</option>
                      <option value="lever">Lever</option>
                      <option value="ashby">Ashby</option>
                      <option value="career_page">Company Website (JSON-LD)</option>
                    </select>
                    <Input
                      required
                      placeholder={
                        boardProvider === "career_page"
                          ? "Slug or Company ID (e.g. stripe)"
                          : "Board Identifier (e.g. stripe, vercel)"
                      }
                      value={boardIdentifier}
                      onChange={(e) => setBoardIdentifier(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      required={boardProvider === "career_page"}
                      placeholder="Career Page URL (optional for ATS, required for website)"
                      value={boardCareerUrl}
                      onChange={(e) => setBoardCareerUrl(e.target.value)}
                    />
                    <Input
                      placeholder="Primary Country"
                      value={boardCountry}
                      onChange={(e) => setBoardCountry(e.target.value)}
                    />
                  </div>
                  <Button type="submit" size="sm">
                    Register Board
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Add Job Source Connector</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddSource} className="space-y-3 text-sm">
                  <Input
                    required
                    placeholder="Source Name"
                    value={srcName}
                    onChange={(e) => setSrcName(e.target.value)}
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <select
                      value={srcType}
                      onChange={(e) => setSrcType(e.target.value)}
                      className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="greenhouse">Greenhouse</option>
                      <option value="lever">Lever</option>
                      <option value="ashby">Ashby</option>
                      <option value="career_page">Permitted Career Page</option>
                      <option value="remotive">Remotive API</option>
                      <option value="arbeitnow">Arbeitnow API</option>
                      <option value="himalayas">Himalayas API</option>
                      <option value="adzuna">Adzuna API (India/Global)</option>
                    </select>
                    <Input
                      placeholder="Base API URL"
                      value={srcBaseUrl}
                      onChange={(e) => setSrcBaseUrl(e.target.value)}
                    />
                  </div>
                  <Button type="submit" size="sm">
                    Add Source
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">Registered Company Boards</CardTitle>
              <Button
                size="sm"
                variant="outline"
                disabled={syncingAll || boards.length === 0}
                onClick={() => void handleSyncAllBoards()}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                {syncingAll ? "Syncing All..." : "Sync All Active Boards"}
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {boards.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{b.company_name}</span>
                      <Badge variant="outline" className="capitalize">
                        {b.ats_provider}
                      </Badge>
                      <Badge variant={b.integration_status === "active" ? "success" : "secondary"}>
                        {b.integration_status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Identifier: {b.ats_identifier} • Market: {b.country || "Global"}
                      {b.last_successful_collection_at
                        ? ` • Last synced: ${new Date(b.last_successful_collection_at).toLocaleString()}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={syncingId === b.id || b.integration_status !== "active"}
                      onClick={() => void handleSyncBoard(b.id)}
                    >
                      <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                      {syncingId === b.id ? "Syncing..." : "Sync Jobs"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void handleToggleBoard(b.id)}>
                      {b.integration_status === "active" ? "Disable" : "Enable"}
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">Configured Job Sources</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Target Adzuna country"
                  value={feedCountry}
                  onChange={(e) => setFeedCountry(e.target.value)}
                  className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700"
                >
                  <option value="in">India (in) + Global</option>
                  <option value="us">United States (us) + Global</option>
                  <option value="gb">United Kingdom (gb) + Global</option>
                  <option value="de">Germany (de) + Global</option>
                  <option value="ca">Canada (ca) + Global</option>
                  <option value="au">Australia (au) + Global</option>
                  <option value="sg">Singapore (sg) + Global</option>
                </select>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={syncingFeeds}
                  onClick={() => void handleSyncMarketFeeds()}
                >
                  <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${syncingFeeds ? "animate-spin" : ""}`} />
                  {syncingFeeds ? "Syncing Feeds..." : "Sync Live Market Feeds"}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {sources.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
                >
                  <div>
                    <p className="font-medium text-slate-900">{s.name}</p>
                    <p className="text-xs text-slate-500">
                      Type: {s.source_type} • Rate limit: {s.rate_limit_per_minute}/min
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={s.is_active ? "success" : "secondary"}>
                      {s.is_active ? "Active" : "Disabled"}
                    </Badge>
                    <Button size="sm" variant="outline" onClick={() => void handleToggleSource(s.id)}>
                      {s.is_active ? "Disable" : "Enable"}
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "users" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4" />
              Platform Users ({users.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"
              >
                <div>
                  <p className="font-medium text-slate-900">
                    {u.full_name} <span className="text-xs text-slate-500">({u.email})</span>
                  </p>
                  <div className="mt-1 flex gap-2">
                    <Badge variant="outline" className="capitalize">
                      {u.role}
                    </Badge>
                    <Badge variant={u.is_active ? "success" : "secondary"}>
                      {u.is_active ? "Active" : "Suspended"}
                    </Badge>
                  </div>
                </div>
                {u.id !== user.id && (
                  <Button size="sm" variant="outline" onClick={() => void handleToggleUser(u.id)}>
                    {u.is_active ? "Suspend" : "Activate"}
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === "countries" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Globe2 className="h-4 w-4" />
              Supported Markets
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {countries.map((c) => (
              <div
                key={c.code}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900">
                    {c.name} ({c.code})
                  </p>
                  <p className="text-xs text-slate-500">Currency: {c.default_currency}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => void handleToggleCountry(c.code)}>
                  {c.is_active ? "Enabled" : "Disabled"}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === "logs" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4" />
              Security &amp; Activity Audit Logs
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {logs.length === 0 ? (
              <p className="text-sm text-slate-500">No audit events recorded yet.</p>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{log.action}</span>
                    <span className="ml-2 text-slate-600">
                      {log.user_email || "system"} • {log.resource_type}
                    </span>
                  </div>
                  <span className="text-slate-400">
                    {new Date(log.created_at).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
