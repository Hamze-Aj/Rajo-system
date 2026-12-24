import * as React from "react";
import {
  CalendarCheck2,
  ClipboardCheck,
  LayoutGrid,
  LogOut,
  Shield,
  Users,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatInstitutionDate } from "@/lib/dates";
import { useAuthStore } from "@/stores/authStore";

export function TeacherTodayPage() {
  const { profile } = useAuthStore();
  const todayLabel = formatInstitutionDate();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Today's Teaching"
        description={todayLabel}
        badge={<Badge variant="primary">Sat–Thu Schedule</Badge>}
      />

      <Card className="border-primary/20 bg-gradient-to-br from-primary to-rajo-green text-white">
        <CardHeader className="pb-3">
          <p className="text-xs font-medium uppercase tracking-wider text-white/80">
            Assalamu Alaykum
          </p>
          <CardTitle className="text-xl text-white">
            {profile?.full_name ?? "Teacher"}
          </CardTitle>
          <CardDescription className="text-white/85">
            Mark daily attendance first, then record Cashir, Cashir Dambeed, and
            Subac lessons from the student board.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2.5 sm:flex-row">
          <Button
            asChild
            size="lg"
            className="w-full bg-white text-primary hover:bg-background sm:w-auto"
          >
            <Link to="/teacher/attendance">
              <ClipboardCheck className="h-4 w-4" />
              Take Attendance
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="w-full border-white/35 bg-white/10 text-white hover:bg-white/20 sm:w-auto"
          >
            <Link to="/teacher/board">
              <LayoutGrid className="h-4 w-4" />
              Open Daily Board
            </Link>
          </Button>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <StatCard
          label="Present"
          value="—"
          helper="Pending attendance"
          tone="strong"
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          label="Missing Lessons"
          value="—"
          helper="Required today"
          tone="accent"
          icon={<CalendarCheck2 className="h-5 w-5" />}
        />
      </div>

      <EmptyState
        title="Daily workflow ready for Phase 4"
        description="Live attendance counts, student lesson cards, and instant Cashir / Cashir Dambeed / Subac scoring connect here in Phase 4."
        icon={<LayoutGrid className="h-5 w-5" />}
      />
    </div>
  );
}

export function TeacherPlaceholderPage({
  title,
  description,
  icon,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="space-y-5">
      <PageHeader title={title} description={description} />
      <EmptyState
        title={`${title} module scheduled for Phase 4`}
        description="The database RPCs and security policies are already live. This mobile-first screen will be wired up in Phase 4."
        icon={icon}
      />
    </div>
  );
}

export function TeacherStudentDetailPage() {
  const { id } = useParams();
  return (
    <TeacherPlaceholderPage
      title="Student Profile"
      description={`Viewing student record ${id ?? ""}`}
      icon={<Users className="h-5 w-5" />}
    />
  );
}

export function TeacherHistoryPage() {
  const { date } = useParams();
  return (
    <TeacherPlaceholderPage
      title="Past Day Record"
      description={`History for ${date ?? "selected date"}`}
      icon={<CalendarCheck2 className="h-5 w-5" />}
    />
  );
}

export function TeacherAccountPage() {
  const { profile, user, signOut } = useAuthStore();
  const navigate = useNavigate();
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  async function handleSignOut() {
    await signOut();
    setConfirmOpen(false);
    toast.success("Signed out");
    navigate("/login", { replace: true });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Account"
        description="Your RAJO Madrasah staff profile and session."
      />

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle>{profile?.full_name ?? "Staff Member"}</CardTitle>
              <CardDescription>{user?.email ?? "—"}</CardDescription>
            </div>
            <Badge variant="primary" className="capitalize">
              {profile?.role ?? "teacher"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 rounded-xl bg-surface-muted/60 p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-muted-foreground">Phone</p>
              <p className="font-medium text-foreground">
                {profile?.phone ?? "Not recorded"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Account status</p>
              <p className="font-medium text-strong">Active</p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            {profile?.role === "admin" ? (
              <Button asChild variant="secondary" className="w-full sm:w-auto">
                <Link to="/admin">
                  <Shield className="h-4 w-4" />
                  Switch to Admin Dashboard
                </Link>
              </Button>
            ) : null}

            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(true)}
              className="w-full border-weak/40 text-weak hover:bg-weak-soft sm:w-auto"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Sign out of RAJO Madrasah?"
        description="You will need your email and password to sign back in."
        confirmLabel="Sign Out"
        destructive
        onConfirm={handleSignOut}
      />
    </div>
  );
}
