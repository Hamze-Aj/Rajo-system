import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom";
import { RequireAuth } from "@/app/guards/RequireAuth";
import { RequireRole } from "@/app/guards/RequireRole";
import { RoleHomeRedirect } from "@/app/guards/RoleHomeRedirect";
import { AdminShell } from "@/components/layout/AdminShell";
import { TeacherShell } from "@/components/layout/TeacherShell";
import { AdminLessonConfigPage } from "@/features/admin/AdminLessonConfigPage";
import { AdminLevelsPage } from "@/features/admin/AdminLevelsPage";
import { AdminOverviewPage } from "@/features/admin/AdminOverviewPage";
import { AdminPromotionsPage } from "@/features/admin/AdminPromotionsPage";
import { AdminRankingsPage } from "@/features/admin/AdminRankingsPage";
import { AdminReportsPage } from "@/features/admin/AdminReportsPage";
import { AdminScoringPage } from "@/features/admin/AdminScoringPage";
import { AdminSettingsPage } from "@/features/admin/AdminSettingsPage";
import { AdminStudentsPage } from "@/features/admin/AdminStudentsPage";
import { AdminTeacherActivityPage } from "@/features/admin/AdminTeacherActivityPage";
import { AdminUsersPage } from "@/features/admin/AdminUsersPage";
import { LoginPage } from "@/features/auth/LoginPage";
import { ResetPasswordPage } from "@/features/auth/ResetPasswordPage";
import { TeacherAttendancePage } from "@/features/teacher/TeacherAttendancePage";
import { TeacherBoardPage } from "@/features/teacher/TeacherBoardPage";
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
        path: "/teacher",
        element: <RequireRole allowedRoles={["teacher", "admin"]} />,
        children: [
          {
            element: <TeacherShell />,
            children: [
              { index: true, element: <TeacherTodayPage /> },
              { path: "attendance", element: <TeacherAttendancePage /> },
              { path: "board", element: <TeacherBoardPage /> },
              { path: "students", element: <TeacherStudentsPage /> },
              {
                path: "students/:studentId",
                element: <TeacherStudentProfilePage />,
              },
              { path: "rankings", element: <TeacherRankingsPage /> },
            ],
          },
        ],
      },
      {
        path: "/admin",
        element: <RequireRole allowedRoles={["admin"]} />,
        children: [
          {
            element: <AdminShell />,
            children: [
              { index: true, element: <AdminOverviewPage /> },
              { path: "students", element: <AdminStudentsPage /> },
              { path: "levels", element: <AdminLevelsPage /> },
              { path: "promotions", element: <AdminPromotionsPage /> },
              { path: "lesson-config", element: <AdminLessonConfigPage /> },
              { path: "scoring", element: <AdminScoringPage /> },
              { path: "rankings", element: <AdminRankingsPage /> },
              { path: "reports", element: <AdminReportsPage /> },
              {
                path: "teacher-activity",
                element: <AdminTeacherActivityPage />,
              },
              { path: "users", element: <AdminUsersPage /> },
              { path: "settings", element: <AdminSettingsPage /> },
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
