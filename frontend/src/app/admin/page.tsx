"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function AdminConsolePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && (!user || user.role !== "admin")) {
      router.push("/login");
    }
  }, [user, loading, router]);

  if (loading || !user) return null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-slate-900">Administrator Console</h1>
      <p className="mt-1 text-sm text-slate-600">Signed in as {user.full_name}</p>
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Platform Governance (Upcoming Phases)</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-slate-600">
          User management, job source connectors, Celery task monitoring, and audit log inspection
          will be expanded in Phase 7.
        </CardContent>
      </Card>
    </div>
  );
}
