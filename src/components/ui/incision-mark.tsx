import { cn } from "@/lib/utils";

// Approved F0 Incision silhouette from design/prototypes/51-incision-original.html.
export const INCISION_VIEWBOX = "0 0 48 48";
export const INCISION_PATH_D =
  "M4 5H26C37 5 44 13 44 24S37 43 26 43H19L23 34H26C38 34 38 14 26 14H14L4 24ZM4 30L16 18H25L14 43H4Z";

// W1 wordmark scale from design/prototypes/52-brand-scale.html (Standard B: 22px mark -> 18.48px type).
export const WORDMARK_RATIO = 0.84;

export function wordmarkFontSize(markSize: number): number {
  return Number((markSize * WORDMARK_RATIO).toFixed(2));
}

export function IncisionMark({
  size = 22,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={INCISION_VIEWBOX}
      fill="currentColor"
      aria-hidden="true"
      data-testid="incision-mark"
      className={cn("shrink-0", className)}
    >
      <path d={INCISION_PATH_D} />
    </svg>
  );
}

export function DepthWordmark({
  size = 22,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span
      data-testid="depth-wordmark"
      style={{ paddingInline: Math.ceil(size / 4) }}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 text-ink-primary select-none",
        className,
      )}
    >
      <IncisionMark size={size} />
      <span
        style={{ fontSize: `${wordmarkFontSize(size)}px` }}
        className="font-[750] leading-none tracking-[-0.062em]"
      >
        Depth
      </span>
    </span>
  );
}
