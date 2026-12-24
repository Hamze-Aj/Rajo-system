import type { z } from "zod";
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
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
import { createLevel, fetchAllLevels, updateLevel } from "@/lib/adminApi";
import { toFriendlyError } from "@/lib/errors";
import {
  levelFormSchema,
  type LevelFormValues,
} from "@/features/admin/adminSchemas";
import type { Level } from "@/types/database.types";

export function AdminLevelsPage() {
  const [levels, setLevels] = React.useState<Level[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Level | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const loadLevels = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setLevels(await fetchAllLevels());
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadLevels();
  }, [loadLevels]);

  const form = useForm<LevelFormValues, unknown, z.output<typeof levelFormSchema>>({
    resolver: zodResolver(levelFormSchema),
    defaultValues: {
      name: "",
      sort_order: 1,
      min_chapters: 0,
      max_chapters: 1,
      is_active: true,
    },
  });

  function openCreate() {
    setEditing(null);
    setSubmitError(null);
    const nextOrder =
      levels.reduce((acc, l) => Math.max(acc, l.sort_order), 0) + 1;
    form.reset({
      name: "",
      sort_order: nextOrder,
      min_chapters: 0,
      max_chapters: 1,
      is_active: true,
    });
    setOpen(true);
  }

  function openEdit(lv: Level) {
    setEditing(lv);
    setSubmitError(null);
    form.reset({
      name: lv.name,
      sort_order: lv.sort_order,
      min_chapters: lv.min_chapters,
      max_chapters: lv.max_chapters,
      is_active: lv.is_active,
    });
    setOpen(true);
  }

  const onSubmit = form.handleSubmit(async (raw) => {
    const parsed = levelFormSchema.parse(raw);
    setSaving(true);
    setSubmitError(null);
    try {
      if (editing) {
        await updateLevel(editing.id, parsed);
        toast.success(`Updated level "${parsed.name}"`);
      } else {
        await createLevel(parsed);
        toast.success(`Created level "${parsed.name}"`);
      }
      setOpen(false);
      await loadLevels();
    } catch (err) {
      const msg = toFriendlyError(err);
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  });

  async function toggleActive(lv: Level) {
    try {
      await updateLevel(lv.id, { is_active: !lv.is_active });
      toast.success(
        lv.is_active
          ? `Deactivated "${lv.name}"`
          : `Activated "${lv.name}"`,
      );
      await loadLevels();
    } catch (err) {
      toast.error(toFriendlyError(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Memorization Levels"
        description="Configure Quran memorization levels and chapter ranges. Active levels cannot overlap (enforced in the database)."
        badge={<Badge variant="primary">{levels.length} levels</Badge>}
        actions={
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Add level
          </Button>
        }
      />

      {loading ? (
        <LoadingState label="Loading levels…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadLevels()} />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Order</th>
                  <th className="px-4 py-3 font-medium">Level Name</th>
                  <th className="px-4 py-3 font-medium">Chapter Range (Juz)</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {levels.map((lv) => (
                  <tr key={lv.id} className="hover:bg-surface-muted/30">
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      #{lv.sort_order}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {lv.name}
                    </td>
                    <td className="px-4 py-3 text-foreground">
                      {lv.min_chapters} – {lv.max_chapters} Juz
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={lv.is_active ? "strong" : "muted"}>
                        {lv.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(lv)}
                        >
                          <Pencil className="mr-1.5 h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void toggleActive(lv)}
                        >
                          {lv.is_active ? "Deactivate" : "Activate"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit Level: ${editing.name}` : "Add Memorization Level"}
            </DialogTitle>
            <DialogDescription>
              Chapter ranges for active levels must not overlap.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void onSubmit(e)} className="mt-4 space-y-4">
            {submitError ? (
              <div className="rounded-xl border border-destructive/30 bg-weak-soft px-3 py-2 text-xs text-destructive">
                {submitError}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="lvl-name">Level name</Label>
                <Input
                  id="lvl-name"
                  {...form.register("name")}
                  placeholder="e.g. Xifdi"
                />
                {form.formState.errors.name ? (
                  <p className="mt-1 text-xs text-destructive">
                    {form.formState.errors.name.message}
                  </p>
                ) : null}
              </div>

              <div>
                <Label htmlFor="lvl-order">Sort order</Label>
                <Input
                  id="lvl-order"
                  type="number"
                  min={1}
                  {...form.register("sort_order")}
                />
              </div>

              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    {...form.register("is_active")}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  Active level
                </label>
              </div>

              <div>
                <Label htmlFor="lvl-min">Min chapters (Juz)</Label>
                <Input
                  id="lvl-min"
                  type="number"
                  step="0.5"
                  min={0}
                  max={30}
                  {...form.register("min_chapters")}
                />
              </div>

              <div>
                <Label htmlFor="lvl-max">Max chapters (Juz)</Label>
                <Input
                  id="lvl-max"
                  type="number"
                  step="0.5"
                  min={0}
                  max={30}
                  {...form.register("max_chapters")}
                />
                {form.formState.errors.max_chapters ? (
                  <p className="mt-1 text-xs text-destructive">
                    {form.formState.errors.max_chapters.message}
                  </p>
                ) : null}
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : editing ? "Save changes" : "Create level"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
