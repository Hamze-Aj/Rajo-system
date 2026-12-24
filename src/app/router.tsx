import * as React from "react";
import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom";
import { RequireAuth } from "@/app/guards/RequireAuth";
import { RequireRole } from "@/app/guards/RequireRole";
import { RoleHomeRedirect } from "@/app/guards/RoleHomeRedirect";
import { LoadingState } from "@/components/common/LoadingState";
import { RouteErrorBoundary } from "@/app/RouteErrorBoundary";
import { LoginPage } from "@/features/auth/LoginPage";
import { ResetPasswordPage } from "@/features/auth/ResetPasswordPage";

// Route-level code splitting: each shell and page is loaded on demand, so a
// teacher's phone never downloads the admin screens or Recharts.
const lazyPage = <K extends string>(
  loader: () => Promise<Record<K, React.ComponentType>>,
  name: K,
) =>
  React.lazy(async () => ({ default: (await loader())[name] }));

const TeacherShell = lazyPage(() => import("@/components/layout/TeacherShell"), "TeacherShell");
const AdminShell = lazyPage(() => import("@/components/layout/AdminShell"), "AdminShell");

const TeacherTodayPage = lazyPage(() => import("@/features/teacher/TeacherTodayPage"), "TeacherTodayPage");
const TeacherAttendancePage = lazyPage(() => import("@/features/teacher/TeacherAttendancePage"), "TeacherAttendancePage");
const TeacherBoardPage = lazyPage(() => import("@/features/teacher/TeacherBoardPage"), "TeacherBoardPage");
const TeacherStudentsPage = lazyPage(() => import("@/features/teacher/TeacherStudentsPage"), "TeacherStudentsPage");
const TeacherStudentProfilePage = lazyPage(() => import("@/features/teacher/TeacherStudentProfilePage"), "TeacherStudentProfilePage");
const TeacherRankingsPage = lazyPage(() => import("@/features/teacher/TeacherRankingsPage"), "TeacherRankingsPage");
const TeacherAccountPage = lazyPage(() => import("@/features/teacher/TeacherPages"), "TeacherAccountPage");

const AdminOverviewPage = lazyPage(() => import("@/features/admin/AdminOverviewPage"), "AdminOverviewPage");
const AdminStudentsPage = lazyPage(() => import("@/features/admin/AdminStudentsPage"), "AdminStudentsPage");
const AdminLevelsPage = lazyPage(() => import("@/features/admin/AdminLevelsPage"), "AdminLevelsPage");
const AdminPromotionsPage = lazyPage(() => import("@/features/admin/AdminPromotionsPage"), "AdminPromotionsPage");
const AdminLessonConfigPage = lazyPage(() => import("@/features/admin/AdminLessonConfigPage"), "AdminLessonConfigPage");
const AdminScoringPage = lazyPage(() => import("@/features/admin/AdminScoringPage"), "AdminScoringPage");
const AdminRankingsPage = lazyPage(() => import("@/features/admin/AdminRankingsPage"), "AdminRankingsPage");
const AdminReportsPage = lazyPage(() => import("@/features/admin/AdminReportsPage"), "AdminReportsPage");
const AdminTeacherActivityPage = lazyPage(() => import("@/features/admin/AdminTeacherActivityPage"), "AdminTeacherActivityPage");
const AdminUsersPage = lazyPage(() => import("@/features/admin/AdminUsersPage"), "AdminUsersPage");
const AdminSettingsPage = lazyPage(() => import("@/features/admin/AdminSettingsPage"), "AdminSettingsPage");

const shellFallback = (
  <div className="flex min-h-screen items-center justify-center bg-background">
    <LoadingState label="Loading…" />
  </div>
);

function withSuspense(node: React.ReactNode, fallback?: React.ReactNode) {
  return (
    <React.Suspense fallback={fallback ?? <LoadingState label="Loading…" />}>
      {node}
    </React.Suspense>
  );
}

const routes: RouteObject[] = [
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
            element: withSuspense(<TeacherShell />, shellFallback),
            children: [
              { index: true, element: withSuspense(<TeacherTodayPage />) },
              { path: "attendance", element: withSuspense(<TeacherAttendancePage />) },
              { path: "board", element: withSuspense(<TeacherBoardPage />) },
              { path: "students", element: withSuspense(<TeacherStudentsPage />) },
              {
                path: "students/:studentId",
                element: withSuspense(<TeacherStudentProfilePage />),
              },
              { path: "rankings", element: withSuspense(<TeacherRankingsPage />) },
              { path: "account", element: withSuspense(<TeacherAccountPage />) },
            ],
          },
        ],
      },
      {
        path: "/admin",
        element: <RequireRole allowedRoles={["admin"]} />,
        children: [
          {
            element: withSuspense(<AdminShell />, shellFallback),
            children: [
              { index: true, element: withSuspense(<AdminOverviewPage />) },
              { path: "students", element: withSuspense(<AdminStudentsPage />) },
              { path: "levels", element: withSuspense(<AdminLevelsPage />) },
              { path: "promotions", element: withSuspense(<AdminPromotionsPage />) },
              { path: "lesson-config", element: withSuspense(<AdminLessonConfigPage />) },
              { path: "scoring", element: withSuspense(<AdminScoringPage />) },
              { path: "rankings", element: withSuspense(<AdminRankingsPage />) },
              { path: "reports", element: withSuspense(<AdminReportsPage />) },
              {
                path: "teacher-activity",
                element: withSuspense(<AdminTeacherActivityPage />),
              },
              { path: "users", element: withSuspense(<AdminUsersPage />) },
              { path: "settings", element: withSuspense(<AdminSettingsPage />) },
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

export const appRoutes: RouteObject[] = [
  {
    errorElement: <RouteErrorBoundary />,
    children: routes,
  },
];

export const router = createBrowserRouter(appRoutes);
