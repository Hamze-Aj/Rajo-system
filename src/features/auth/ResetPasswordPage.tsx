import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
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
import { useAuthStore } from "@/stores/authStore";

const resetSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .email("Enter a valid email address"),
});

type ResetValues = z.infer<typeof resetSchema>;

export function ResetPasswordPage() {
  const { requestPasswordReset } = useAuthStore();
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: ResetValues) {
    setErrorMsg(null);
    const result = await requestPasswordReset(values.email);
    if (result.error) {
      setErrorMsg(result.error);
      return;
    }
    setSentTo(values.email);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-border bg-surface p-2 shadow-[var(--shadow-card)]">
            <img
              src="/rajo-logo.png"
              alt="RAJO Madrasah logo"
              className="h-full w-full object-contain"
            />
          </div>
          <h1 className="font-display text-2xl font-semibold text-primary">
            Reset Password
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            RAJO Madrasah Staff Account Recovery
          </p>
        </div>

        <Card>
          <CardHeader className="pb-4">
            <CardTitle>Request a reset link</CardTitle>
            <CardDescription>
              Enter your staff email address. If an active account matches, you
              will receive password reset instructions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {sentTo ? (
              <div
                role="status"
                className="flex flex-col items-center rounded-xl border border-strong/30 bg-strong-soft/60 p-5 text-center"
              >
                <CheckCircle2 className="mb-2 h-8 w-8 text-strong" />
                <p className="font-medium text-foreground">Check your email</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  If an account exists for <span className="font-medium">{sentTo}</span>,
                  a password reset link has been sent.
                </p>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSubmit(onSubmit)(e)}
                className="space-y-4"
                noValidate
              >
                {errorMsg ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-weak/30 bg-weak-soft px-3.5 py-2.5 text-sm text-weak"
                  >
                    {errorMsg}
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <Label htmlFor="reset-email">Email address</Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      placeholder="staff@rajomadrasah.org"
                      className="pl-10"
                      aria-invalid={Boolean(errors.email)}
                      {...register("email")}
                    />
                  </div>
                  {errors.email ? (
                    <p className="text-xs text-weak">{errors.email.message}</p>
                  ) : null}
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "Sending…" : "Send Reset Link"}
                </Button>
              </form>
            )}

            <div className="pt-1 text-center">
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-secondary hover:underline"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to sign in
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
