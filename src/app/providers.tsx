import * as React from "react";
import { RouterProvider } from "react-router-dom";
import { Toaster } from "@/components/common/Toaster";
import { router } from "@/app/router";
import { useAuthStore } from "@/stores/authStore";

export function AppProviders() {
  const init = useAuthStore((s) => s.init);

  React.useEffect(() => {
    void init();
  }, [init]);

  return (
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>
  );
}
