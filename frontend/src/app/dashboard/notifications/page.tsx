"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/api";
import type { NotificationItem, NotificationPreference } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function NotificationsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [prefs, setPrefs] = useState<NotificationPreference | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
      return;
    }
    if (user) {
      Promise.all([
        apiFetch<NotificationItem[]>("/notifications"),
        apiFetch<NotificationPreference>("/notifications/preferences"),
      ])
        .then(([list, p]) => {
          setItems(list);
          setPrefs(p);
        })
        .catch(() => {});
    }
  }, [user, loading, router]);

  const markRead = async (id: string) => {
    const updated = await apiFetch<NotificationItem>(`/notifications/${id}/read`, {
      method: "POST",
    });
    setItems((prev) => prev.map((n) => (n.id === id ? updated : n)));
  };

  const markAllRead = async () => {
    await apiFetch("/notifications/read-all", { method: "POST" });
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const savePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prefs) return;
    setSavedMsg(null);
    const updated = await apiFetch<NotificationPreference>("/notifications/preferences", {
      method: "PUT",
      body: JSON.stringify({
        in_app_enabled: prefs.in_app_enabled,
        email_enabled: prefs.email_enabled,
        frequency: prefs.frequency,
        min_match_score: prefs.min_match_score,
      }),
    });
    setPrefs(updated);
    setSavedMsg("Notification preferences saved.");
  };

  if (loading || !user) return null;

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Bell className="h-5 w-5 text-blue-600" />
            Notifications &amp; Alerts
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage match alerts, application updates, and delivery thresholds.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void markAllRead()}>
          <Check className="mr-1.5 h-4 w-4" />
          Mark all read
        </Button>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {items.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-slate-500">
                No notifications yet.
              </CardContent>
            </Card>
          ) : (
            items.map((n) => (
              <Card key={n.id} className={n.is_read ? "opacity-75" : "border-blue-300"}>
                <CardContent className="flex items-start justify-between gap-3 p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-slate-900">{n.title}</p>
                      <Badge variant="secondary">{n.category}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{n.message}</p>
                  </div>
                  {!n.is_read && (
                    <Button size="sm" variant="ghost" onClick={() => void markRead(n.id)}>
                      Mark read
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Alert Preferences</CardTitle>
          </CardHeader>
          <CardContent>
            {prefs && (
              <form onSubmit={savePrefs} className="space-y-4 text-sm">
                {savedMsg && (
                  <div className="rounded bg-emerald-50 p-2 text-xs text-emerald-700">
                    {savedMsg}
                  </div>
                )}
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={prefs.in_app_enabled}
                    onChange={(e) => setPrefs({ ...prefs, in_app_enabled: e.target.checked })}
                  />
                  In-app notifications
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={prefs.email_enabled}
                    onChange={(e) => setPrefs({ ...prefs, email_enabled: e.target.checked })}
                  />
                  Email notifications
                </label>
                <div>
                  <label className="mb-1 block font-medium">Frequency</label>
                  <select
                    value={prefs.frequency}
                    onChange={(e) =>
                      setPrefs({
                        ...prefs,
                        frequency: e.target.value as "instant" | "daily" | "weekly",
                      })
                    }
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="instant">Instant</option>
                    <option value="daily">Daily Digest</option>
                    <option value="weekly">Weekly Summary</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium">
                    Min Match Score ({prefs.min_match_score}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={prefs.min_match_score}
                    onChange={(e) =>
                      setPrefs({ ...prefs, min_match_score: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
                <Button type="submit" className="w-full" size="sm">
                  Save Preferences
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
