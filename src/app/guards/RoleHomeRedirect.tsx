import { Navigate } from "react-router-dom";
import { LoadingState } from "@/components/common/LoadingState";
import { useAuthStore } from "@/stores/authStore";

export function RoleHomeRedirect() {
  const { status, profile } = useAuthStore();

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <LoadingState label="Opening RAJO Madrasah…" />
      </div>
    );
  }

  if (status === "authenticated" && profile) {
    return (
      <Navigate
        to={profile.role === "admin" ? "/admin" : "/teacher"}
        replace
      />
    );
  }

  return <Navigate to="/login" replace />;
}
