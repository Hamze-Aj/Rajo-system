import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Lock, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useLocation } from "react-router-dom";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAuthStore } from "@/stores/authStore";

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { status, profile, deactivatedNotice, signIn, clearNotice } =
    useAuthStore();
  const location = useLocation();
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  if (status === "authenticated" && profile) {
    const from = (location.state as { from?: string } | null)?.from;
    const defaultTarget = profile.role === "admin" ? "/admin" : "/teacher";
    return <Navigate to={from || defaultTarget} replace />;
  }

  async function onSubmit(values: LoginFormValues) {
    setSubmitError(null);
    clearNotice();
    const result = await signIn(values.email, values.password);
    if (result.error) {
      setSubmitError(result.error);
    }
  }

  const activeAlert = submitError ?? deactivatedNotice;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-border bg-surface p-0.5 shadow-[var(--shadow-card)]">
            <img
              src="/rajo-logo.png"
              alt="RAJO Madrasah logo"
              className="h-full w-full scale-125 object-contain"
            />
          </div>
          <h1 className="font-display text-2xl font-semibold text-primary sm:text-3xl">
            RAJO Madrasah
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quran Teaching &amp; Student Progress Portal
          </p>
          <p className="font-arabic mt-1 text-sm text-secondary" dir="rtl" lang="ar">
            بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
          </p>
        </div>

        <Card className="border-border/90">
          <CardHeader className="pb-4">
            <CardTitle>Staff Sign In</CardTitle>
            <CardDescription>
              Sign in with your assigned email and password to continue.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!isSupabaseConfigured ? (
              <div
                role="status"
                className="rounded-xl border border-accent/50 bg-accent-soft/70 px-3.5 py-2.5 text-xs text-foreground"
              >
                <span className="font-semibold">Local setup note:</span>{" "}
                Supabase environment variables are not configured yet. Copy{" "}
                <code className="rounded bg-surface px-1 py-0.5">.env.example</code>{" "}
                to{" "}
                <code className="rounded bg-surface px-1 py-0.5">.env.local</code>{" "}
                to enable live sign-in.
              </div>
            ) : null}

            {activeAlert ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-weak/30 bg-weak-soft px-3.5 py-3 text-sm text-weak"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{activeAlert}</span>
              </div>
            ) : null}

            <form
              onSubmit={(e) => void handleSubmit(onSubmit)(e)}
              className="space-y-4"
              noValidate
            >
              <div className="space-y-1.5">
                <Label htmlFor="email">Email address</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="teacher@rajomadrasah.org"
                    className="pl-10"
                    aria-invalid={Boolean(errors.email)}
                    {...register("email")}
                  />
                </div>
                {errors.email ? (
                  <p className="text-xs text-weak">{errors.email.message}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  <Link
                    to="/reset-password"
                    className="text-xs font-medium text-secondary hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="pl-10"
                    aria-invalid={Boolean(errors.password)}
                    {...register("password")}
                  />
                </div>
                {errors.password ? (
                  <p className="text-xs text-weak">{errors.password.message}</p>
                ) : null}
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Signing in…" : "Sign In"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground">
          Accounts are managed by RAJO Madrasah administration.
        </p>
      </div>
    </div>
  );
}
