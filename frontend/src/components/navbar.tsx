"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Briefcase, LogOut, User as UserIcon } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";

export function Navbar() {
  const { user, logout, loading } = useAuth();
  const router = useRouter();

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
            <Briefcase className="h-5 w-5 text-blue-600" />
            <span>GlobalHire AI</span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <Link href="/features" className="hover:text-slate-900">
              Features
            </Link>
            <Link href="/jobs" className="hover:text-slate-900">
              Jobs
            </Link>
            {user?.role === "candidate" && (
              <>
                <Link href="/dashboard" className="hover:text-slate-900">
                  Dashboard
                </Link>
                <Link href="/dashboard/recommended" className="hover:text-slate-900">
                  Recommended
                </Link>
                <Link href="/dashboard/resumes" className="hover:text-slate-900">
                  Resumes
                </Link>
                <Link href="/dashboard/applications" className="hover:text-slate-900">
                  Applications
                </Link>
                <Link href="/dashboard/interview" className="hover:text-slate-900">
                  Interview Prep
                </Link>
                <Link href="/dashboard/notifications" className="hover:text-slate-900">
                  Notifications
                </Link>
                <Link href="/dashboard/email" className="hover:text-slate-900">
                  Email
                </Link>
                <Link href="/dashboard/profile" className="hover:text-slate-900">
                  Profile & Preferences
                </Link>
              </>
            )}
            {user?.role === "recruiter" && (
              <Link href="/recruiter" className="hover:text-slate-900">
                Recruiter Portal
              </Link>
            )}
            {user?.role === "admin" && (
              <Link href="/admin" className="hover:text-slate-900">
                Admin Console
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {loading ? null : user ? (
            <>
              <span className="hidden items-center gap-1.5 text-sm text-slate-600 sm:flex">
                <UserIcon className="h-4 w-4" />
                {user.full_name} ({user.role})
              </span>
              <Button variant="outline" size="sm" onClick={handleLogout}>
                <LogOut className="mr-1.5 h-4 w-4" />
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  Log in
                </Button>
              </Link>
              <Link href="/register">
                <Button size="sm">Get Started</Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
