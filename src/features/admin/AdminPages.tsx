import * as React from "react";
import {
  BookOpenCheck,
  CheckCircle2,
  Trophy,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  DataTableShell,
  type DataTableColumn,
} from "@/components/common/DataTableShell";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatInstitutionDate } from "@/lib/dates";

interface LevelPreviewRow {
  id: string;
  order: number;
  name: string;
  chapters: string;
  subacDefault: string;
}

const defaultLevelsPreview: LevelPreviewRow[] = [
  { id: "1", order: 1, name: "Alifley", chapters: "0 – 1 Juz", subacDefault: "Not required (configurable)" },
  { id: "2", order: 2, name: "Hoose", chapters: "2 – 5 Juz", subacDefault: "Not required (configurable)" },
  { id: "3", order: 3, name: "Dhex Hoose", chapters: "6 – 14 Juz", subacDefault: "Not required (configurable)" },
  { id: "4", order: 4, name: "Dhex Kore", chapters: "15 – 22 Juz", subacDefault: "Not required (configurable)" },
  { id: "5", order: 5, name: "Kore", chapters: "23 – 30 Juz", subacDefault: "Not required (configurable)" },
];

const levelColumns: DataTableColumn<LevelPreviewRow>[] = [
  {
    key: "order",
    header: "#",
    className: "w-12 text-muted-foreground",
    render: (row) => row.order,
  },
  {
    key: "name",
    header: "Memorization Level",
    render: (row) => <span className="font-medium text-foreground">{row.name}</span>,
  },
  {
    key: "chapters",
    header: "Chapter Range",
    render: (row) => <Badge variant="primary">{row.chapters}</Badge>,
  },
  {
    key: "subacDefault",
    header: "Subac Schedule",
    render: (row) => <span className="text-muted-foreground">{row.subacDefault}</span>,
  },
];

export function AdminOverviewPage() {
  const todayLabel = formatInstitutionDate();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Madrasah Overview"
        description={todayLabel}
        badge={<Badge variant="accent">Phase 3 Foundation</Badge>}
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/admin/teacher-activity">Teacher Activity</Link>
            </Button>
            <Button asChild>
              <Link to="/admin/students">Manage Students</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active Students"
          value="—"
          helper="Capacity ~35 students"
          tone="primary"
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          label="Attendance Today"
          value="—"
          helper="Present / Absent (10 pts)"
          tone="strong"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          label="Required Completion"
          value="—"
          helper="Cashir · Cashir Dambeed · Subac"
          tone="secondary"
          icon={<BookOpenCheck className="h-5 w-5" />}
        />
        <StatCard
          label="Top Daily Score"
          value="—"
          helper="Rankings updated by Postgres"
          tone="accent"
          icon={<Trophy className="h-5 w-5" />}
        />
      </div>

      <DataTableShell
        columns={levelColumns}
        rows={defaultLevelsPreview}
        getRowKey={(row) => row.id}
        toolbar={
          <div>
            <h2 className="font-display text-base font-semibold text-foreground">
              Configured Quran Memorization Levels
            </h2>
            <p className="text-xs text-muted-foreground">
              Seeded from Phase 2 migrations — live CRUD and institutional analytics connect in Phase 5.
            </p>
          </div>
        }
        footer={
          <span>
            Scoring defaults: Attendance 10 pts · Cashir /15 · Cashir Dambeed /20 · Subac 55 (−5/Ayah, floor 0) · 100 per day
          </span>
        }
      />
    </div>
  );
}

export function AdminPlaceholderPage({
  title,
  description,
  icon,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />
      <EmptyState
        title={`${title} ready for Phase 5`}
        description="Schema, RLS policies, and Postgres RPCs are in place from Phase 2. Full administrative workflows land in Phase 5."
        icon={icon}
      />
    </div>
  );
}
