import type { z } from "zod";
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Plus, ShieldAlert, UserCheck, UserX } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  adminCreateUser,
  adminResetUserPassword,
  adminUpdateUser,
  fetchAllProfiles,
} from "@/lib/adminApi";
import { toFriendlyError } from "@/lib/errors";
import {
  createUserFormSchema,
  resetPasswordFormSchema,
  type CreateUserFormValues,
  type ResetPasswordFormValues,
} from "@/features/admin/adminSchemas";
import { useAuthStore } from "@/stores/authStore";
import type { AppRole, Profile } from "@/types/database.types";

export function AdminUsersPage() {
  const { profile: currentProfile } = useAuthStore();
  const [profiles, setProfiles] = React.useState<Profile[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [creating, setCreating] = React.useState(false);

  const [resetTarget, setResetTarget] = React.useState<Profile | null>(null);
  const [resetting, setResetting] = React.useState(false);

  const loadProfiles = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setProfiles(await fetchAllProfiles());
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  const activeAdminCount = profiles.filter(
    (p) => p.role === "admin" && p.is_active,
  ).length;

  const createForm = useForm<CreateUserFormValues, unknown, z.output<typeof createUserFormSchema>>({
    resolver: zodResolver(createUserFormSchema),
    defaultValues: {
      full_name: "",
      email: "",
      password: "",
      role: "teacher",
      phone: "",
    },
  });

  const resetForm = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: { new_password: "" },
  });

  const onCreateSubmit = createForm.handleSubmit(async (raw) => {
    const parsed = createUserFormSchema.parse(raw);
    setCreating(true);
    try {
      const res = await adminCreateUser({
        full_name: parsed.full_name,
        email: parsed.email,
        password: parsed.password,
        role: parsed.role,
        phone: parsed.phone || null,
      });
      toast.success(`Created ${res.profile.role} account for ${res.profile.full_name}`);
      setCreateOpen(false);
      createForm.reset();
      await loadProfiles();
    } catch (err) {
      toast.error(toFriendlyError(err));
    } finally {
      setCreating(false);
    }
  });

  const onResetSubmit = resetForm.handleSubmit(async (raw) => {
    if (!resetTarget) return;
    const parsed = resetPasswordFormSchema.parse(raw);
    setResetting(true);
    try {
      await adminResetUserPassword({
        user_id: resetTarget.id,
        new_password: parsed.new_password,
      });
      toast.success(`Password updated for ${resetTarget.full_name}`);
      setResetTarget(null);
      resetForm.reset();
    } catch (err) {
      toast.error(toFriendlyError(err));
    } finally {
      setResetting(false);
    }
  });

  async function handleRoleChange(target: Profile, nextRole: AppRole) {
    if (target.role === nextRole) return;
    setBusyId(target.id);
    try {
      await adminUpdateUser({ user_id: target.id, role: nextRole });
      toast.success(`Changed ${target.full_name} to ${nextRole}`);
      await loadProfiles();
    } catch (err) {
      toast.error(toFriendlyError(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleActive(target: Profile) {
    setBusyId(target.id);
    try {
      await adminUpdateUser({
        user_id: target.id,
        is_active: !target.is_active,
      });
      toast.success(
        target.is_active
          ? `Deactivated ${target.full_name}`
          : `Reactivated ${target.full_name}`,
      );
      await loadProfiles();
    } catch (err) {
      toast.error(toFriendlyError(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Accounts"
        description="Manage teacher and administrator accounts securely through the server-side admin-users Edge Function."
        badge={<Badge variant="primary">{profiles.length} accounts</Badge>}
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Create staff user
          </Button>
        }
      />

      <div className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary-soft/50 px-4 py-3 text-xs text-primary">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <strong>Last-admin protection:</strong> The database prevents
          demoting or deactivating the last active administrator (
          {activeAdminCount} active{" "}
          {activeAdminCount === 1 ? "admin" : "admins"} currently). Deactivating
          a staff account immediately revokes their active sessions.
        </p>
      </div>

      {loading ? (
        <LoadingState label="Loading staff accounts…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadProfiles()} />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Phone</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {profiles.map((p) => {
                  const isSelf = p.id === currentProfile?.id;
                  const isLastAdmin =
                    p.role === "admin" && p.is_active && activeAdminCount <= 1;
                  const isBusy = busyId === p.id;
                  return (
                    <tr key={p.id} className="hover:bg-surface-muted/30">
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">
                          {p.full_name}
                          {isSelf ? (
                            <span className="ml-2 text-xs text-primary">
                              (You)
                            </span>
                          ) : null}
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {p.id.slice(0, 8)}…
                        </p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {p.phone ?? "—"}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Role for ${p.full_name}`}
                          value={p.role}
                          disabled={isBusy || isLastAdmin}
                          onChange={(e) =>
                            void handleRoleChange(p, e.target.value as AppRole)
                          }
                          className="rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium capitalize text-foreground disabled:opacity-50"
                        >
                          <option value="teacher">Teacher</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={p.is_active ? "strong" : "muted"}>
                          {p.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => {
                              resetForm.reset({ new_password: "" });
                              setResetTarget(p);
                            }}
                          >
                            <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                            Reset password
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isBusy || isLastAdmin}
                            title={
                              isLastAdmin
                                ? "Cannot deactivate the last active administrator"
                                : undefined
                            }
                            onClick={() => void handleToggleActive(p)}
                          >
                            {p.is_active ? (
                              <>
                                <UserX className="mr-1.5 h-3.5 w-3.5 text-destructive" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="mr-1.5 h-3.5 w-3.5 text-strong" />
                                Activate
                              </>
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create Staff User Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Staff Account</DialogTitle>
            <DialogDescription>
              Creates a confirmed Supabase Auth account and staff profile.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => void onCreateSubmit(e)}
            className="mt-4 space-y-4"
          >
            <div>
              <Label htmlFor="usr-name">Full name</Label>
              <Input
                id="usr-name"
                {...createForm.register("full_name")}
                placeholder="e.g. Ustadh Cabdiraxmaan"
              />
              {createForm.formState.errors.full_name ? (
                <p className="mt-1 text-xs text-destructive">
                  {createForm.formState.errors.full_name.message}
                </p>
              ) : null}
            </div>

            <div>
              <Label htmlFor="usr-email">Email address</Label>
              <Input
                id="usr-email"
                type="email"
                {...createForm.register("email")}
                placeholder="teacher@rajo-madrasah.org"
              />
              {createForm.formState.errors.email ? (
                <p className="mt-1 text-xs text-destructive">
                  {createForm.formState.errors.email.message}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="usr-password">Temporary password</Label>
                <Input
                  id="usr-password"
                  type="password"
                  {...createForm.register("password")}
                  placeholder="Min 8 characters"
                />
                {createForm.formState.errors.password ? (
                  <p className="mt-1 text-xs text-destructive">
                    {createForm.formState.errors.password.message}
                  </p>
                ) : null}
              </div>

              <div>
                <Label htmlFor="usr-role">Role</Label>
                <select
                  id="usr-role"
                  {...createForm.register("role")}
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
                >
                  <option value="teacher">Teacher</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
            </div>

            <div>
              <Label htmlFor="usr-phone">Phone (optional)</Label>
              <Input
                id="usr-phone"
                {...createForm.register("phone")}
                placeholder="+252 61 0000000"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={creating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? "Creating…" : "Create account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => {
          if (!open) setResetTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Reset Password: {resetTarget?.full_name}
            </DialogTitle>
            <DialogDescription>
              Set a new temporary password (minimum 8 characters).
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => void onResetSubmit(e)}
            className="mt-4 space-y-4"
          >
            <div>
              <Label htmlFor="rst-password">New password</Label>
              <Input
                id="rst-password"
                type="password"
                {...resetForm.register("new_password")}
                placeholder="Min 8 characters"
              />
              {resetForm.formState.errors.new_password ? (
                <p className="mt-1 text-xs text-destructive">
                  {resetForm.formState.errors.new_password.message}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setResetTarget(null)}
                disabled={resetting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={resetting}>
                {resetting ? "Updating…" : "Update password"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
