import { AlertTriangle, RefreshCw } from "lucide-react";
import { isRouteErrorResponse, useRouteError } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

function isChunkLoadError(error: unknown): boolean {
  const msg =
    error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /dynamically imported module|Importing a module script failed|Loading chunk|Failed to fetch/i.test(
    msg,
  );
}

/**
 * Friendly fallback for route errors, including lazily loaded route chunks
 * that fail to download (e.g. the phone lost connection while navigating).
 */
export function RouteErrorBoundary() {
  const error = useRouteError();
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const chunk = isChunkLoadError(error);

  let title = "Something went wrong";
  let message = "An unexpected error occurred. Please reload the page.";
  if (chunk || offline) {
    title = "Could not load this page";
    message =
      "The page could not be downloaded. Check your internet connection and try again.";
  } else if (isRouteErrorResponse(error)) {
    title = error.status + " " + error.statusText;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card role="alert" className="w-full max-w-md space-y-4 p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-weak-soft text-weak">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h1 className="font-display text-lg font-semibold text-foreground">{title}</h1>
          <p className="text-sm text-muted-foreground">{message}</p>
        </div>
        <Button type="button" onClick={() => window.location.reload()} className="w-full">
          <RefreshCw className="h-4 w-4" />
          Try again
        </Button>
      </Card>
    </div>
  );
}
