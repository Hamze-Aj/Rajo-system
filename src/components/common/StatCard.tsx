import * as React from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";

export type StatTone = "default" | "primary" | "secondary" | "accent" | "strong" | "weak";

const toneStyles: Record<StatTone, string> = {
  default: "bg-surface-muted text-foreground",
  primary: "bg-primary-soft text-primary",
  secondary: "bg-secondary-soft text-secondary",
  accent: "bg-accent-soft text-foreground",
  strong: "bg-strong-soft text-strong",
  weak: "bg-weak-soft text-weak",
};

export interface StatCardProps {
  label: string;
  value: string | number;
  helper?: string;
  icon?: React.ReactNode;
  tone?: StatTone;
  className?: string;
}

export function StatCard({
  label,
  value,
  helper,
  icon,
  tone = "primary",
  className,
}: StatCardProps) {
  return (
    <Card className={cn("p-4 sm:p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p className="font-display text-2xl font-semibold text-foreground sm:text-3xl">
            {value}
          </p>
          {helper ? (
            <p className="text-xs text-muted-foreground">{helper}</p>
          ) : null}
        </div>
        {icon ? (
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
              toneStyles[tone],
            )}
          >
            {icon}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
