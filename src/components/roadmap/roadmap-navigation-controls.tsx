"use client";

import { useStore } from "@xyflow/react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Maximize2,
  Minus,
  Plus,
  type LucideIcon,
} from "lucide-react";
import {
  formatZoomPercent,
  getSemanticZoomScale,
  MAX_ROADMAP_ZOOM,
  MIN_ROADMAP_ZOOM,
  type PanDirection,
} from "@/lib/roadmap/semantic-zoom";
import { cn } from "@/lib/utils";

interface RoadmapNavigationControlsProps {
  currentTopicTitle: string | null;
  onPan: (direction: PanDirection) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
  onCenterCurrentTopic: () => void;
}

const PAN_BUTTONS: ReadonlyArray<{
  direction: PanDirection;
  label: string;
  shortcut: string;
  Icon: LucideIcon;
}> = [
  { direction: "left", label: "Pan left", shortcut: "ArrowLeft", Icon: ArrowLeft },
  { direction: "up", label: "Pan up", shortcut: "ArrowUp", Icon: ArrowUp },
  { direction: "down", label: "Pan down", shortcut: "ArrowDown", Icon: ArrowDown },
  { direction: "right", label: "Pan right", shortcut: "ArrowRight", Icon: ArrowRight },
];

const ICON_BUTTON_CLASS =
  "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-control text-ink-secondary transition-[background-color,color,transform] duration-[180ms] ease-out hover:bg-surface-elevated hover:text-ink-primary active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink-secondary motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary";

export function RoadmapNavigationControls({
  currentTopicTitle,
  onPan,
  onZoomIn,
  onZoomOut,
  onFitView,
  onCenterCurrentTopic,
}: RoadmapNavigationControlsProps) {
  const zoom = useStore((state) => state.transform[2]);
  const scale = getSemanticZoomScale(zoom);
  const canZoomOut = zoom > MIN_ROADMAP_ZOOM + 0.005;
  const canZoomIn = zoom < MAX_ROADMAP_ZOOM - 0.005;

  const centerAriaLabel = currentTopicTitle
    ? `Center current topic: ${currentTopicTitle}`
    : "Center current topic";

  return (
    <div
      role="toolbar"
      aria-label="Roadmap canvas navigation"
      data-testid="roadmap-navigation-controls"
      className="flex flex-wrap items-center gap-1 rounded-card border border-border bg-sidebar/95 p-1 shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-sm"
    >
      <div role="group" aria-label="Pan canvas" className="flex items-center gap-0.5">
        {PAN_BUTTONS.map(({ direction, label, shortcut, Icon }) => (
          <button
            key={direction}
            type="button"
            data-testid={`roadmap-pan-${direction}`}
            aria-label={label}
            aria-keyshortcuts={shortcut}
            title={`${label} (${shortcut})`}
            onClick={() => onPan(direction)}
            className={ICON_BUTTON_CLASS}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ))}
      </div>

      <div aria-hidden="true" className="mx-1 h-5 w-px bg-border" />

      <div role="group" aria-label="Zoom canvas" className="flex items-center gap-0.5">
        <button
          type="button"
          data-testid="roadmap-zoom-out"
          aria-label="Zoom out"
          aria-keyshortcuts="-"
          title="Zoom out (-)"
          disabled={!canZoomOut}
          onClick={onZoomOut}
          className={ICON_BUTTON_CLASS}
        >
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <div
          data-testid="roadmap-zoom-indicator"
          data-zoom-scale={scale}
          className="flex min-w-[104px] items-center justify-center gap-1.5 rounded-control px-2 py-1 text-[11px]"
        >
          <span className="font-mono text-ink-primary">{formatZoomPercent(zoom)}</span>
          <span aria-hidden="true" className="text-ink-secondary/60">
            ·
          </span>
          <span className="font-medium text-ink-secondary">
            {scale === "detail" ? "Detail" : "Overview"}
          </span>
        </div>

        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {scale === "detail" ? "Detail zoom scale" : "Overview zoom scale"}
        </span>

        <button
          type="button"
          data-testid="roadmap-zoom-in"
          aria-label="Zoom in"
          aria-keyshortcuts="Plus"
          title="Zoom in (+)"
          disabled={!canZoomIn}
          onClick={onZoomIn}
          className={ICON_BUTTON_CLASS}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div aria-hidden="true" className="mx-1 h-5 w-px bg-border" />

      <div role="group" aria-label="Camera shortcuts" className="flex items-center gap-1">
        <button
          type="button"
          data-testid="roadmap-fit-view"
          aria-label="Fit view"
          aria-keyshortcuts="0"
          title="Fit full roadmap (0)"
          onClick={onFitView}
          className={cn(
            "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control px-2.5 text-xs font-medium text-ink-secondary transition-[background-color,color,transform] duration-[180ms] ease-out hover:bg-surface-elevated hover:text-ink-primary active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
          )}
        >
          <Maximize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Fit</span>
        </button>

        <button
          type="button"
          data-testid="roadmap-center-current"
          aria-label={centerAriaLabel}
          aria-keyshortcuts="c"
          title={
            currentTopicTitle
              ? `Center ${currentTopicTitle} (C)`
              : "Center current topic (C)"
          }
          onClick={onCenterCurrentTopic}
          className={cn(
            "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border border-accent/55 bg-accent/15 px-3 text-xs font-medium text-ink-primary transition-[background-color,border-color,color,transform] duration-[180ms] ease-out hover:border-accent hover:bg-accent/25 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
          )}
        >
          <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Current</span>
        </button>
      </div>
    </div>
  );
}
