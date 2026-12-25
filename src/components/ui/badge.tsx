import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium tracking-tight",
  {
    variants: {
      variant: {
        default: "border border-neutral-800 bg-neutral-900/90 text-ink-primary",
        muted: "border border-neutral-800/80 bg-transparent text-ink-secondary",
        dashed: "border border-dashed border-neutral-700 bg-neutral-950/60 text-ink-primary",
        success: "border border-success/40 bg-success/10 text-success",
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
