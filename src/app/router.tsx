import {
  Activity,
  BarChart3,
  BookOpenCheck,
  Calculator,
  ClipboardCheck,
  GraduationCap,
  Layers,
  LayoutGrid,
  Settings,
  Trophy,
  UserCog,
  Users,
} from "lucide-react";
import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom";
import { RequireAuth } from "@/app/guards/RequireAuth";
import { RequireRole } from "@/app/guards/RequireRole";
import { RoleHomeRedirect } from "@/app/guards/RoleHomeRedirect";
import { AdminShell } from "@/components/layout/AdminShell";
import { TeacherShell } from "@/components/layout/TeacherShell";
import {
  AdminOverviewPage,
  AdminPlaceholderPage,
} from "@/features/admin/AdminPages";
import { LoginPage } from "@/features/auth/LoginPage";
import { ResetPasswordPage } from "@/features/auth/ResetPasswordPage";
import {
  TeacherAccountPage,
  TeacherHistoryPage,
  TeacherPlaceholderPage,
  TeacherStudentDetailPage,
  TeacherTodayPage,
} from "@/features/teacher/TeacherPages";

export const appRoutes: RouteObject[] = [
  {
    path: "/",
    element: <RoleHomeRedirect />,
  },
  {
    path: "/login",
    element: <LoginPage />,
  },
  {
    path: "/reset-password",
    element: <ResetPasswordPage />,
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <RequireRole allowedRoles={["teacher", "admin"]} />,
        children: [
          {
            path: "/teacher",
            element: <TeacherShell />,
            children: [
              { index: true, element: <TeacherTodayPage /> },
              {
                path: "attendance",
                element: (
                  <TeacherPlaceholderPage
                    title="Daily Attendance"
                    description="Mark active students Present or Absent for today."
                    icon={<ClipboardCheck className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "board",
                element: (
                  <TeacherPlaceholderPage
                    title="Daily Student Board"
                    description="Tap any present student to record Cashir, Cashir Dambeed, or Subac."
                    icon={<LayoutGrid className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "students",
                element: (
                  <TeacherPlaceholderPage
                    title="Students"
                    description="Browse active students and check progress."
                    icon={<Users className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "students/:id",
                element: <TeacherStudentDetailPage />,
              },
              {
                path: "rankings",
                element: (
                  <TeacherPlaceholderPage
                    title="Rankings"
                    description="Daily, weekly, and monthly student rankings."
                    icon={<Trophy className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "history/:date",
                element: <TeacherHistoryPage />,
              },
              {
                path: "account",
                element: <TeacherAccountPage />,
              },
            ],
          },
        ],
      },
      {
        element: <RequireRole allowedRoles={["admin"]} />,
        children: [
          {
            path: "/admin",
            element: <AdminShell />,
            children: [
              { index: true, element: <AdminOverviewPage /> },
              {
                path: "students",
                element: (
                  <AdminPlaceholderPage
                    title="Students"
                    description="Register, edit, filter, and manage Madrasah students."
                    icon={<Users className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "levels",
                element: (
                  <AdminPlaceholderPage
                    title="Memorization Levels"
                    description="Manage Quran memorization levels and chapter ranges."
                    icon={<Layers className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "promotions",
                element: (
                  <AdminPlaceholderPage
                    title="Promotions"
                    description="Review student promotions and historical level transitions."
                    icon={<GraduationCap className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "lesson-config",
                element: (
                  <AdminPlaceholderPage
                    title="Lesson Configuration"
                    description="Configure Cashir, Cashir Dambeed, and Subac requirements per level."
                    icon={<BookOpenCheck className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "scoring",
                element: (
                  <AdminPlaceholderPage
                    title="Scoring Rules"
                    description="Configure versioned max scores, Subac deductions, floors, and strong thresholds."
                    icon={<Calculator className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "rankings",
                element: (
                  <AdminPlaceholderPage
                    title="Rankings"
                    description="Institutional rankings across daily, weekly, and monthly periods."
                    icon={<Trophy className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "reports",
                element: (
                  <AdminPlaceholderPage
                    title="Reports & Analytics"
                    description="Attendance trends, lesson completion rates, and institutional performance."
                    icon={<BarChart3 className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "teacher-activity",
                element: (
                  <AdminPlaceholderPage
                    title="Teacher Activity"
                    description="Monitor daily and weekly lesson recording completeness."
                    icon={<Activity className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "users",
                element: (
                  <AdminPlaceholderPage
                    title="Staff Accounts"
                    description="Create, update, deactivate, and reset passwords for teachers and admins."
                    icon={<UserCog className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "settings",
                element: (
                  <AdminPlaceholderPage
                    title="Institution Settings"
                    description="Timezone, teaching days, week start day, and teacher edit window."
                    icon={<Settings className="h-5 w-5" />}
                  />
                ),
              },
            ],
          },
        ],
      },
    ],
  },
  {
    path: "*",
    element: <Navigate to="/" replace />,
  },
];

export const router = createBrowserRouter(appRoutes);
