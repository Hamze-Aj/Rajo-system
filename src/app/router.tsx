import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Layers,
  Settings,
  SlidersHorizontal,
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
import { TeacherAttendancePage } from "@/features/teacher/TeacherAttendancePage";
import { TeacherBoardPage } from "@/features/teacher/TeacherBoardPage";
import { TeacherAccountPage } from "@/features/teacher/TeacherPages";
import { TeacherRankingsPage } from "@/features/teacher/TeacherRankingsPage";
import { TeacherStudentProfilePage } from "@/features/teacher/TeacherStudentProfilePage";
import { TeacherStudentsPage } from "@/features/teacher/TeacherStudentsPage";
import { TeacherTodayPage } from "@/features/teacher/TeacherTodayPage";

export const appRoutes: RouteObject[] = [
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
        path: "/",
        element: <RoleHomeRedirect />,
      },
      {
        element: <RequireRole allowedRoles={["teacher", "admin"]} />,
        children: [
          {
            path: "/teacher",
            element: <TeacherShell />,
            children: [
              { index: true, element: <TeacherTodayPage /> },
              { path: "attendance", element: <TeacherAttendancePage /> },
              { path: "board", element: <TeacherBoardPage /> },
              { path: "students", element: <TeacherStudentsPage /> },
              { path: "students/:id", element: <TeacherStudentProfilePage /> },
              { path: "rankings", element: <TeacherRankingsPage /> },
              { path: "account", element: <TeacherAccountPage /> },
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
                    title="Student Management"
                    description="Register, edit, graduate, deactivate, or safely delete students."
                    icon={<Users className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "levels",
                element: (
                  <AdminPlaceholderPage
                    title="Memorization Levels"
                    description="Configure Quran memorization levels and chapter ranges."
                    icon={<Layers className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "promotions",
                element: (
                  <AdminPlaceholderPage
                    title="Promotions & Level History"
                    description="Review student promotions and historical level transitions."
                    icon={<Award className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "lesson-config",
                element: (
                  <AdminPlaceholderPage
                    title="Lesson Requirements"
                    description="Configure Cashir, Cashir Dambeed, and per-level Subac schedules."
                    icon={<BookOpen className="h-5 w-5" />}
                  />
                ),
              },
              {
                path: "scoring",
                element: (
                  <AdminPlaceholderPage
                    title="Scoring Rules"
                    description="Versioned score ranges, strong/weak thresholds, and Subac deduction settings."
                    icon={<SlidersHorizontal className="h-5 w-5" />}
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
