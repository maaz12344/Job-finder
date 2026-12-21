"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Briefcase,
  Building2,
  ChevronRight,
  FileText,
  Layers,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Send,
  Shield,
  Sparkles,
  UserCog,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  matchExact?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const ROUTE_TITLES: Record<string, string> = {
  "/": "Home",
  "/features": "Platform Capabilities",
  "/jobs": "Global Job Discovery",
  "/dashboard": "Workspace Overview",
  "/dashboard/recommended": "AI Job Recommendations",
  "/dashboard/resumes": "Resumes & AI Profiling",
  "/dashboard/applications": "Applications & Approval",
  "/dashboard/interview": "Interview Preparation",
  "/dashboard/email": "Email Integration",
  "/dashboard/notifications": "Notifications & Alerts",
  "/dashboard/profile": "Profile & Preferences",
  "/recruiter": "Recruiter Portal",
  "/admin": "Admin Governance Console",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, logout, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");

  const handleLogout = async () => {
    setMobileOpen(false);
    await logout();
    router.push("/login");
  };

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    router.push(q ? `/jobs?query=${encodeURIComponent(q)}` : "/jobs");
  };

  const getGroups = (): NavGroup[] => {
    if (!user) return [];
    if (user.role === "candidate") {
      return [
        {
          title: "Discovery",
          items: [
            { href: "/jobs", label: "Job Board", icon: Briefcase },
            { href: "/dashboard/recommended", label: "AI Matches", icon: Sparkles },
          ],
        },
        {
          title: "Career Workspace",
          items: [
            { href: "/dashboard", label: "Overview", icon: LayoutDashboard, matchExact: true },
            { href: "/dashboard/resumes", label: "Resumes", icon: FileText },
            { href: "/dashboard/applications", label: "Applications", icon: Send },
            { href: "/dashboard/interview", label: "Interview Prep", icon: MessageSquare },
          ],
        },
        {
          title: "Integrations & Account",
          items: [
            { href: "/dashboard/email", label: "Email OAuth", icon: Mail },
            { href: "/dashboard/notifications", label: "Notifications", icon: Bell },
            { href: "/dashboard/profile", label: "Profile & Markets", icon: UserCog },
            { href: "/features", label: "Platform Guide", icon: Layers },
          ],
        },
      ];
    }
    if (user.role === "recruiter") {
      return [
        {
          title: "Recruiting",
          items: [
            { href: "/recruiter", label: "Recruiter Portal", icon: Building2 },
            { href: "/jobs", label: "Public Job Board", icon: Briefcase },
            { href: "/features", label: "Platform Guide", icon: Layers },
          ],
        },
      ];
    }
    return [
      {
        title: "Governance",
        items: [
          { href: "/admin", label: "Admin Console", icon: Shield },
          { href: "/recruiter", label: "Recruiter Portal", icon: Building2 },
          { href: "/jobs", label: "Public Job Board", icon: Briefcase },
          { href: "/features", label: "Platform Guide", icon: Layers },
        ],
      },
    ];
  };

  const isActive = (item: NavItem) => {
    if (item.matchExact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  // Unauthenticated Public Shell (3-zone Top Bar Contract)
  if (!loading && !user) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
            <Link
              href="/"
              className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
                <Briefcase className="h-4 w-4" />
              </span>
              <span>GlobalHire AI</span>
            </Link>

            <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
              <Link href="/features" className="whitespace-nowrap shrink-0 hover:text-slate-900 transition-colors">
                Features
              </Link>
              <Link href="/jobs" className="whitespace-nowrap shrink-0 hover:text-slate-900 transition-colors">
                Jobs
              </Link>
              <Link href="/privacy" className="whitespace-nowrap shrink-0 hover:text-slate-900 transition-colors">
                Privacy
              </Link>
              <Link href="/login" className="whitespace-nowrap shrink-0 hover:text-slate-900 transition-colors">
                Sign in
              </Link>
            </nav>

            <div className="flex items-center gap-3 shrink-0">
              <Link href="/register">
                <Button size="sm">Get Started</Button>
              </Link>
              <button
                type="button"
                className="inline-flex rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden cursor-pointer"
                onClick={() => setMobileOpen((p) => !p)}
                aria-label="Toggle navigation menu"
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {mobileOpen && (
            <nav className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
              <div className="flex flex-col gap-1 text-sm font-medium text-slate-700">
                <Link href="/features" onClick={() => setMobileOpen(false)} className="rounded-lg px-3 py-2 hover:bg-slate-100">
                  Features
                </Link>
                <Link href="/jobs" onClick={() => setMobileOpen(false)} className="rounded-lg px-3 py-2 hover:bg-slate-100">
                  Jobs
                </Link>
                <Link href="/privacy" onClick={() => setMobileOpen(false)} className="rounded-lg px-3 py-2 hover:bg-slate-100">
                  Privacy
                </Link>
                <Link href="/login" onClick={() => setMobileOpen(false)} className="rounded-lg px-3 py-2 hover:bg-slate-100">
                  Sign in
                </Link>
              </div>
            </nav>
          )}
        </header>
        <main className="flex-1">{children}</main>
      </div>
    );
  }

  const groups = getGroups();
  const initials = (user?.full_name || "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const pageLabel =
    ROUTE_TITLES[pathname] ||
    (pathname.startsWith("/jobs/") ? "Opportunity Details" : "Workspace");

  const SidebarContent = ({ isMobile = false }: { isMobile?: boolean }) => (
    <div className="flex h-full flex-col bg-slate-950 text-slate-200">
      <div className="flex h-14 items-center justify-between border-b border-slate-800/80 px-4">
        <Link
          href={user?.role === "recruiter" ? "/recruiter" : user?.role === "admin" ? "/admin" : "/dashboard"}
          onClick={() => isMobile && setMobileOpen(false)}
          className="flex items-center gap-2.5 font-semibold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Briefcase className="h-4 w-4" />
          </span>
          {(!collapsed || isMobile) && <span className="text-[15px]">GlobalHire AI</span>}
        </Link>
        {!isMobile ? (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:inline-flex cursor-pointer"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label="Close navigation drawer"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-5">
        {groups.map((group) => (
          <div key={group.title}>
            {(!collapsed || isMobile) && (
              <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {group.title}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => isMobile && setMobileOpen(false)}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? "bg-blue-600 text-white"
                        : "text-slate-300 hover:bg-slate-900 hover:text-white"
                    } ${collapsed && !isMobile ? "justify-center px-2" : ""}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {user && (
        <div className="border-t border-slate-800/80 p-3">
          <div
            className={`flex items-center gap-3 rounded-lg bg-slate-900/80 p-2.5 ${
              collapsed && !isMobile ? "justify-center" : ""
            }`}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-800 text-xs font-semibold text-white">
              {initials}
            </div>
            {(!collapsed || isMobile) && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">{user.full_name}</p>
                <p className="truncate text-[11px] capitalize text-slate-400">{user.role}</p>
              </div>
            )}
            {(!collapsed || isMobile) && (
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
          {collapsed && !isMobile && (
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="mt-2 flex w-full items-center justify-center rounded-lg p-2 text-slate-400 hover:bg-slate-900 hover:text-white cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );

  // Authenticated Enterprise Sidebar Workspace
  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Fixed Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-slate-800 lg:sticky lg:top-0 lg:block lg:h-screen transition-all duration-150 ${
          collapsed ? "lg:w-[72px]" : "lg:w-64"
        }`}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw]">
            <SidebarContent isMobile />
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="hidden text-slate-400 sm:inline">GlobalHire</span>
              <ChevronRight className="hidden h-3.5 w-3.5 text-slate-400 sm:inline" />
              <span className="truncate font-semibold text-slate-900">{pageLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <form onSubmit={handleQuickSearch} className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search roles or skills..."
                className="h-9 w-64 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </form>

            {user?.role === "candidate" && (
              <Link href="/dashboard/recommended">
                <Button variant="primary" size="sm">
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  Top Matches
                </Button>
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 w-full px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
