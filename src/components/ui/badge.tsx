import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-[4px] px-2 py-0.5 text-[11px] font-medium tracking-tight",
  {
    variants: {
      variant: {
        default: "border border-border bg-surface-elevated text-ink-primary",
        muted: "border border-border/80 bg-transparent text-ink-secondary",
        dashed: "border border-dashed border-border bg-sidebar text-ink-primary",
        accent: "border border-accent/50 bg-accent/15 text-accent",
        success: "border border-success/45 bg-success/12 text-success",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
