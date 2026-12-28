import { cn } from "@/lib/utils";

export function SkeletonBlock({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-control bg-surface-elevated motion-reduce:animate-none",
        className,
      )}
    />
  );
}

function getLiveRegionProps(announce: boolean, label: string) {
  if (!announce) {
    return {};
  }
  return {
    role: "status" as const,
    "aria-live": "polite" as const,
    "aria-busy": true,
    "aria-label": label,
  };
}

export function HeaderProgressSkeleton({
  announce = true,
}: {
  announce?: boolean;
}) {
  return (
    <div
      {...getLiveRegionProps(announce, "Restoring practice progress")}
      data-testid="header-progress-skeleton"
      className="grid h-9 min-w-32 content-center gap-1.5 rounded-control px-2"
    >
      <SkeletonBlock className="h-3 w-24" />
      <SkeletonBlock className="h-1 w-full rounded-full" />
    </div>
  );
}

export function TodayPanelSkeleton({
  announce = true,
}: {
  announce?: boolean;
}) {
  return (
    <div
      {...getLiveRegionProps(announce, "Restoring Today practice queue")}
      data-testid="today-loading-skeleton"
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="border-b border-border px-4 py-4">
        <div className="rounded-card border border-border bg-surface p-3.5">
          <div className="flex items-center justify-between gap-2">
            <SkeletonBlock className="h-4 w-28" />
            <SkeletonBlock className="h-4 w-14" />
          </div>
          <SkeletonBlock className="mt-3 h-5 w-4/5" />
          <SkeletonBlock className="mt-2 h-3.5 w-3/5" />
          <SkeletonBlock className="mt-4 h-9 w-full" />
        </div>
      </div>

      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <SkeletonBlock className="h-3 w-14" />
        <SkeletonBlock className="h-3 w-20" />
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-hidden px-3 py-2.5">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div
            key={index}
            className="flex items-center justify-between gap-2 rounded-control border border-border/50 bg-surface/60 px-2.5 py-2"
          >
            <div className="min-w-0 flex-1 space-y-1.5">
              <SkeletonBlock className="h-3.5 w-4/5" />
              <SkeletonBlock className="h-3 w-3/5" />
            </div>
            <SkeletonBlock className="h-4 w-14 shrink-0" />
          </div>
        ))}
      </div>

      <div className="border-t border-border px-4 py-3">
        <SkeletonBlock className="h-9 w-full" />
      </div>
    </div>
  );
}

export function RoadmapCanvasSkeleton({
  announce = true,
}: {
  announce?: boolean;
}) {
  return (
    <div
      {...getLiveRegionProps(announce, "Restoring roadmap view")}
      data-testid="roadmap-loading-skeleton"
      className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between overflow-hidden bg-canvas p-4"
    >
      <div className="inline-flex w-fit max-w-full items-center gap-1 rounded-card border border-border bg-sidebar p-1">
        <SkeletonBlock className="h-8 w-28" />
        <SkeletonBlock className="h-8 w-24" />
      </div>

      <div className="mx-auto grid w-full max-w-3xl grid-cols-2 gap-4 px-2 lg:grid-cols-3 lg:gap-6 lg:px-6">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div
            key={index}
            className="flex h-[100px] min-w-0 w-full max-w-[200px] flex-col justify-between justify-self-center rounded-card border border-border bg-surface px-3 py-2.5"
          >
            <div className="space-y-2">
              <SkeletonBlock className="h-3.5 w-10 rounded-full" />
              <SkeletonBlock className="h-4 w-3/4" />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <SkeletonBlock className="h-2.5 w-8" />
                <SkeletonBlock className="h-2.5 w-8" />
              </div>
              <SkeletonBlock className="h-1 w-full rounded-full" />
            </div>
          </div>
        ))}
      </div>

      <div className="inline-flex w-fit max-w-full items-center gap-2 rounded-card border border-border bg-sidebar p-1.5">
        <SkeletonBlock className="h-8 w-28" />
        <SkeletonBlock className="h-8 w-24" />
        <SkeletonBlock className="h-8 w-24" />
      </div>
    </div>
  );
}

export function ProblemsTableSkeleton({
  announce = true,
}: {
  announce?: boolean;
}) {
  return (
    <div
      {...getLiveRegionProps(announce, "Restoring All Problems table")}
      data-testid="problems-loading-skeleton"
      className="overflow-hidden rounded-card border border-border bg-surface"
    >
      <div className="flex h-10 items-center gap-4 border-b border-border bg-sidebar px-3">
        <SkeletonBlock className="h-3 w-8" />
        <SkeletonBlock className="h-3 w-40" />
        <SkeletonBlock className="ml-auto h-3 w-36" />
        <SkeletonBlock className="h-3 w-20" />
        <SkeletonBlock className="h-3 w-28" />
      </div>
      <div className="divide-y divide-border/70">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
          <div key={index} className="flex h-11 items-center gap-4 px-3">
            <SkeletonBlock className="h-3 w-8 shrink-0" />
            <SkeletonBlock className="h-3.5 w-64 max-w-[40%]" />
            <SkeletonBlock className="ml-auto h-3 w-40" />
            <SkeletonBlock className="h-4 w-16 shrink-0" />
            <SkeletonBlock className="h-4 w-24 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function RevisionQueueSkeleton({
  announce = true,
}: {
  announce?: boolean;
}) {
  return (
    <div
      {...getLiveRegionProps(announce, "Loading revision queue")}
      data-testid="revision-loading-skeleton"
      className="overflow-hidden rounded-card border border-border bg-surface"
    >
      <div className="flex h-9 items-center justify-between border-b border-border bg-sidebar px-3.5 text-xs text-ink-secondary">
        <span>Loading reviews…</span>
        <SkeletonBlock className="h-3 w-16" />
      </div>
      <div className="divide-y divide-border/70">
        {[24, 32, 28, 36, 26, 30, 22].map((widthPct, index) => (
          <div
            key={index}
            className="flex h-11 items-center justify-between gap-4 px-3.5"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <SkeletonBlock className="h-3.5 w-3.5 shrink-0" />
              <div
                aria-hidden="true"
                style={{ width: `${widthPct}%` }}
                className="h-3.5 animate-pulse rounded-control bg-surface-elevated motion-reduce:animate-none"
              />
            </div>
            <SkeletonBlock className="h-3.5 w-16 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DesktopShellSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading Depth desktop workspace"
      data-testid="desktop-shell-loading-skeleton"
      className="flex h-screen w-screen flex-col overflow-hidden bg-canvas text-ink-primary"
    >
      <header className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-border bg-sidebar px-4">
        <div className="flex items-center gap-2.5">
          <SkeletonBlock className="h-6 w-6" />
          <SkeletonBlock className="h-4 w-14" />
          <span aria-hidden="true" className="h-4 w-px bg-border" />
          <SkeletonBlock className="h-4 w-24" />
        </div>
        <div className="flex items-center gap-2">
          <HeaderProgressSkeleton announce={false} />
          <SkeletonBlock className="h-9 w-20" />
          <SkeletonBlock className="h-9 w-56" />
          <SkeletonBlock className="h-9 w-20" />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-14 shrink-0 flex-col gap-2 border-r border-border bg-sidebar px-2 py-2">
          <SkeletonBlock className="h-8 w-full" />
          <div className="h-px bg-border" />
          <SkeletonBlock className="h-9 w-full" />
          <SkeletonBlock className="h-9 w-full" />
          <SkeletonBlock className="h-9 w-full" />
        </aside>

        <main className="relative min-w-0 flex-1 overflow-hidden">
          <RoadmapCanvasSkeleton announce={false} />
        </main>

        <aside className="flex w-[360px] shrink-0 flex-col border-l border-border bg-sidebar">
          <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
            <SkeletonBlock className="h-4 w-16" />
            <SkeletonBlock className="h-4 w-24" />
          </div>
          <TodayPanelSkeleton announce={false} />
        </aside>
      </div>
    </div>
  );
}
