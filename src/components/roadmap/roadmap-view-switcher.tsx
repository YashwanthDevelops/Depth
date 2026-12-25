"use client";

import { useCallback, useRef, type KeyboardEvent } from "react";
import { GitBranch, Route } from "lucide-react";
import type { RoadmapViewMode } from "@/lib/roadmap/layout";
import { cn } from "@/lib/utils";

export const ROADMAP_VIEW_PANEL_ID = "roadmap-view-panel";

export const ROADMAP_VIEW_TABS: readonly {
  mode: RoadmapViewMode;
  id: string;
  label: string;
  icon: typeof GitBranch;
}[] = [
  {
    mode: "dependency",
    id: "roadmap-tab-dependency",
    label: "Dependency",
    icon: GitBranch,
  },
  {
    mode: "study-path",
    id: "roadmap-tab-study-path",
    label: "Study path",
    icon: Route,
  },
] as const;

export function getRoadmapTabId(mode: RoadmapViewMode): string {
  return ROADMAP_VIEW_TABS.find((tab) => tab.mode === mode)?.id ?? ROADMAP_VIEW_TABS[0].id;
}

interface RoadmapViewSwitcherProps {
  viewMode: RoadmapViewMode;
  onViewModeChange: (mode: RoadmapViewMode) => void;
}

export function RoadmapViewSwitcher({
  viewMode,
  onViewModeChange,
}: RoadmapViewSwitcherProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = useCallback(
    (index: number, event: KeyboardEvent<HTMLButtonElement>) => {
      let nextIndex: number | null = null;
      if (event.key === "ArrowRight") {
        nextIndex = (index + 1) % ROADMAP_VIEW_TABS.length;
      } else if (event.key === "ArrowLeft") {
        nextIndex = (index - 1 + ROADMAP_VIEW_TABS.length) % ROADMAP_VIEW_TABS.length;
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else if (event.key === "End") {
        nextIndex = ROADMAP_VIEW_TABS.length - 1;
      }

      if (nextIndex === null) {
        return;
      }

      event.preventDefault();
      const targetTab = ROADMAP_VIEW_TABS[nextIndex];
      onViewModeChange(targetTab.mode);
      tabRefs.current[nextIndex]?.focus();
    },
    [onViewModeChange],
  );

  return (
    <div
      role="tablist"
      aria-label="Roadmap view mode"
      data-testid="roadmap-view-switcher"
      className="inline-flex rounded-card border border-border bg-sidebar/95 p-1 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-sm"
    >
      {ROADMAP_VIEW_TABS.map((tab, index) => {
        const Icon = tab.icon;
        const isSelected = viewMode === tab.mode;
        return (
          <button
            key={tab.mode}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            id={tab.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-controls={ROADMAP_VIEW_PANEL_ID}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onViewModeChange(tab.mode)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            className={cn(
              "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border px-3 text-xs font-medium transition-[background-color,border-color,color,transform] duration-[180ms] ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
              isSelected
                ? "border-accent/55 bg-accent/15 text-ink-primary"
                : "border-transparent text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary",
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
