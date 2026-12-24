import {
  CalendarCheck2,
  ClipboardCheck,
  LayoutGrid,
  Shield,
  Trophy,
  UserCircle2,
  Users,
} from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { cn } from "@/lib/cn";
import { useAuthStore } from "@/stores/authStore";

const teacherNavItems = [
  { to: "/teacher", label: "Today", icon: CalendarCheck2, end: true },
  { to: "/teacher/attendance", label: "Attendance", icon: ClipboardCheck, end: false },
  { to: "/teacher/board", label: "Board", icon: LayoutGrid, end: false },
  { to: "/teacher/students", label: "Students", icon: Users, end: false },
  { to: "/teacher/rankings", label: "Rankings", icon: Trophy, end: false },
] as const;

export function TeacherShell() {
  const { profile } = useAuthStore();

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4">
          <Link to="/teacher" className="flex items-center gap-2.5">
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
                Teacher Workspace
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            {profile?.role === "admin" ? (
              <Link
                to="/admin"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-secondary/30 bg-secondary-soft px-3 text-xs font-medium text-secondary hover:bg-secondary/15"
              >
                <Shield className="h-3.5 w-3.5" />
                Admin
              </Link>
            ) : null}

            <Link
              to="/teacher/account"
              aria-label="Account and sign out"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-border bg-surface-muted/60 px-2.5 text-xs font-medium text-foreground hover:bg-surface-muted"
            >
              <UserCircle2 className="h-5 w-5 text-primary" />
              <span className="hidden sm:inline">
                {profile?.full_name ?? "Account"}
              </span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-28 pt-5">
        <Outlet />
      </main>

      {/* Mobile-First Bottom Navigation */}
      <nav
        aria-label="Teacher navigation"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface shadow-[var(--shadow-nav)]"
      >
        <div className="mx-auto grid max-w-3xl grid-cols-5 px-1 pt-1.5">
          {teacherNavItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-medium transition-colors",
                  isActive
                    ? "bg-primary-soft text-primary"
                    : "text-muted-foreground hover:bg-surface-muted/60 hover:text-foreground",
                )
              }
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
