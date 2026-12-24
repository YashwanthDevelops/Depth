import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium tracking-tight",
  {
    variants: {
      variant: {
        default: "border border-neutral-800 bg-neutral-900/90 text-[#FAFAFA]",
        muted: "border border-neutral-800/80 bg-transparent text-[#A3A3A3]",
        dashed: "border border-dashed border-neutral-700 bg-neutral-950/60 text-[#FAFAFA]",
        success: "border border-[#4ADE80]/40 bg-[#4ADE80]/10 text-[#4ADE80]",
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
