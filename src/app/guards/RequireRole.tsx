import { Navigate, Outlet } from "react-router-dom";
import { useAuthStore } from "@/stores/authStore";
import type { AppRole } from "@/types/database.types";

export interface RequireRoleProps {
  allowedRoles: AppRole[];
}

export function RequireRole({ allowedRoles }: RequireRoleProps) {
  const { profile } = useAuthStore();

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(profile.role)) {
    const fallback = profile.role === "admin" ? "/admin" : "/teacher";
    return <Navigate to={fallback} replace />;
  }

  return <Outlet />;
}
