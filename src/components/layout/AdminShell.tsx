import * as React from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  BookOpenCheck,
  Calculator,
  GraduationCap,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Settings,
  Smartphone,
  Trophy,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/cn";
import { useAuthStore } from "@/stores/authStore";

const adminNavItems = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/admin/students", label: "Students", icon: Users, end: false },
  { to: "/admin/levels", label: "Levels", icon: Layers, end: false },
  { to: "/admin/promotions", label: "Promotions", icon: GraduationCap, end: false },
  { to: "/admin/lesson-config", label: "Lesson config", icon: BookOpenCheck, end: false },
  { to: "/admin/scoring", label: "Scoring", icon: Calculator, end: false },
  { to: "/admin/rankings", label: "Rankings", icon: Trophy, end: false },
  { to: "/admin/reports", label: "Reports", icon: BarChart3, end: false },
  { to: "/admin/teacher-activity", label: "Teacher activity", icon: Activity, end: false },
  { to: "/admin/users", label: "Users", icon: UserCog, end: false },
  { to: "/admin/settings", label: "Settings", icon: Settings, end: false },
] as const;

export function AdminShell() {
  const { profile, signOut } = useAuthStore();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  async function handleSignOut() {
    await signOut();
    toast.success("Signed out");
    navigate("/login", { replace: true });
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-surface">
      {/* Brand */}
      <div className="flex h-16 items-center justify-between gap-2 border-b border-border px-4">
        <Link
          to="/admin"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5"
        >
          <img
            src="/rajo-logo.png"
            alt="RAJO Madrasah"
            className="h-9 w-9 rounded-lg object-contain"
          />
          <div className="leading-tight">
            <span className="font-display block text-base font-semibold text-primary">
              RAJO Madrasah
            </span>
            <span className="block text-[11px] font-medium text-muted-foreground">
              Administration
            </span>
          </div>
        </Link>
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileOpen(false)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-surface-muted lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav
        aria-label="Administrator navigation"
        className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
      >
        {adminNavItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              cn(
                "flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary text-white shadow-xs"
                  : "text-foreground/85 hover:bg-surface-muted hover:text-foreground",
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Footer */}
      <div className="border-t border-border p-3 space-y-2.5">
        <Link
          to="/teacher"
          onClick={() => setMobileOpen(false)}
          className="flex min-h-10 items-center justify-between rounded-xl border border-secondary/25 bg-secondary-soft/70 px-3 py-2 text-xs font-medium text-secondary hover:bg-secondary-soft"
        >
          <span className="flex items-center gap-2">
            <Smartphone className="h-4 w-4" />
            Open Teacher View
          </span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>

        <Separator />

        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {profile?.full_name ?? "Administrator"}
            </p>
            <Badge variant="accent" className="mt-0.5 capitalize">
              {profile?.role ?? "admin"}
            </Badge>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Sign out"
            onClick={() => void handleSignOut()}
            className="text-muted-foreground hover:text-destructive"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Sidebar */}
      {/* The aside stretches to the full page height (background never stops
          partway down long pages); the inner panel stays pinned while scrolling. */}
      <aside className="hidden w-64 shrink-0 self-stretch border-r border-border bg-surface lg:block">
        <div className="lg:sticky lg:top-0 lg:h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-foreground/40 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-r border-border shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-surface/95 px-4 backdrop-blur-sm lg:hidden">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border text-foreground hover:bg-surface-muted"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-display text-base font-semibold text-primary">
            RAJO Madrasah
          </span>
          <div className="w-10" />
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
