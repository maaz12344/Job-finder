"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Briefcase, LogOut, Menu, User as UserIcon, X } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";

export function Navbar() {
  const { user, logout, loading } = useAuth();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    setMobileOpen(false);
    await logout();
    router.push("/login");
  };

  const navLinks = [
    { href: "/features", label: "Features", show: true },
    { href: "/jobs", label: "Jobs", show: true },
    { href: "/dashboard", label: "Dashboard", show: user?.role === "candidate" },
    { href: "/dashboard/recommended", label: "Recommended", show: user?.role === "candidate" },
    { href: "/dashboard/resumes", label: "Resumes", show: user?.role === "candidate" },
    { href: "/dashboard/applications", label: "Applications", show: user?.role === "candidate" },
    { href: "/dashboard/interview", label: "Interview Prep", show: user?.role === "candidate" },
    { href: "/dashboard/notifications", label: "Notifications", show: user?.role === "candidate" },
    { href: "/dashboard/email", label: "Email", show: user?.role === "candidate" },
    { href: "/dashboard/profile", label: "Profile & Preferences", show: user?.role === "candidate" },
    { href: "/recruiter", label: "Recruiter Portal", show: user?.role === "recruiter" },
    { href: "/admin", label: "Admin Console", show: user?.role === "admin" },
  ].filter((l) => l.show);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
            <Briefcase className="h-5 w-5 text-blue-600" />
            <span>GlobalHire AI</span>
          </Link>
          <nav className="hidden items-center gap-4 text-sm font-medium text-slate-600 lg:flex">
            {navLinks.map((l) => (
              <Link key={l.href} href={l.href} className="whitespace-nowrap hover:text-slate-900">
                {l.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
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
          <button
            type="button"
            className="inline-flex rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-2 text-sm font-medium text-slate-700">
            {navLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 hover:bg-slate-100"
              >
                {l.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
