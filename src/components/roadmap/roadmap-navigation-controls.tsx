"use client";

import { useStore } from "@xyflow/react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Focus,
  Map as MapIcon,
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
  minimapVisible: boolean;
  isFocusModeActive: boolean;
  onPan: (direction: PanDirection) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
  onCenterCurrentTopic: () => void;
  onToggleMinimap: () => void;
  onToggleFocusMode: () => void;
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
  "peer inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-control text-ink-secondary transition-[background-color,color,transform] duration-[180ms] ease-out hover:bg-surface-elevated hover:text-ink-primary active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink-secondary motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary";

const TOGGLE_BUTTON_CLASS =
  "peer inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border border-transparent px-2 text-xs font-medium text-ink-secondary transition-[background-color,border-color,color,transform] duration-[180ms] ease-out hover:bg-surface-elevated hover:text-ink-primary active:scale-[0.98] aria-pressed:border-accent/60 aria-pressed:bg-accent/15 aria-pressed:text-ink-primary motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary";

function ToolbarTooltip({
  id,
  label,
  align = "center",
}: {
  id: string;
  label: string;
  align?: "left" | "center";
}) {
  return (
    <span
      id={id}
      role="tooltip"
      data-testid={id}
      className={cn(
        "pointer-events-none invisible absolute bottom-full z-50 mb-2 whitespace-nowrap rounded-control border border-border bg-surface-elevated px-2 py-1 text-[11px] font-medium text-ink-primary opacity-0 shadow-md transition-[opacity,visibility] duration-[180ms] ease-out peer-hover:visible peer-hover:opacity-100 peer-focus-visible:visible peer-focus-visible:opacity-100 motion-reduce:transition-none",
        align === "left" ? "left-0" : "left-1/2 -translate-x-1/2",
      )}
    >
      {label}
    </span>
  );
}

export function RoadmapNavigationControls({
  currentTopicTitle,
  minimapVisible,
  isFocusModeActive,
  onPan,
  onZoomIn,
  onZoomOut,
  onFitView,
  onCenterCurrentTopic,
  onToggleMinimap,
  onToggleFocusMode,
}: RoadmapNavigationControlsProps) {
  const zoom = useStore((state) => state.transform[2]);
  const scale = getSemanticZoomScale(zoom);
  const canZoomOut = zoom > MIN_ROADMAP_ZOOM + 0.005;
  const canZoomIn = zoom < MAX_ROADMAP_ZOOM - 0.005;

  const locateAriaLabel = currentTopicTitle
    ? `Locate ${currentTopicTitle}`
    : "Locate recommended topic";
  const locateTooltip = currentTopicTitle
    ? `Locate ${currentTopicTitle} (C)`
    : "Locate recommendation (C)";
  const minimapTooltip = minimapVisible
    ? "Hide minimap (G)"
    : "Show minimap (G)";
  const focusTooltip = isFocusModeActive
    ? "Exit focus mode (Esc)"
    : "Focus mode (F)";

  return (
    <div
      role="toolbar"
      aria-label="Roadmap canvas navigation"
      data-testid="roadmap-navigation-controls"
      className="flex flex-wrap items-center gap-1 rounded-card border border-border bg-sidebar/95 p-1 shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-sm"
    >
      <div role="group" aria-label="Pan canvas" className="flex items-center gap-0.5">
        {PAN_BUTTONS.map(({ direction, label, shortcut, Icon }) => {
          const tooltipId = `toolbar-tooltip-pan-${direction}`;
          return (
            <div key={direction} className="relative">
              <button
                type="button"
                data-testid={`roadmap-pan-${direction}`}
                aria-label={label}
                aria-keyshortcuts={shortcut}
                aria-describedby={tooltipId}
                onClick={() => onPan(direction)}
                className={ICON_BUTTON_CLASS}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <ToolbarTooltip
                id={tooltipId}
                label={`${label} (${shortcut})`}
                align={direction === "left" ? "left" : "center"}
              />
            </div>
          );
        })}
      </div>

      <div aria-hidden="true" className="mx-0.5 h-5 w-px bg-border" />

      <div role="group" aria-label="Zoom canvas" className="flex items-center gap-0.5">
        <div className="relative">
          <button
            type="button"
            data-testid="roadmap-zoom-out"
            aria-label="Zoom out"
            aria-keyshortcuts="-"
            aria-describedby="toolbar-tooltip-zoom-out"
            disabled={!canZoomOut}
            onClick={onZoomOut}
            className={ICON_BUTTON_CLASS}
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <ToolbarTooltip id="toolbar-tooltip-zoom-out" label="Zoom out (-)" />
        </div>

        <div
          data-testid="roadmap-zoom-indicator"
          data-zoom-scale={scale}
          className="flex min-w-[96px] items-center justify-center gap-1.5 rounded-control px-1.5 py-1 text-[11px]"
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

        <div className="relative">
          <button
            type="button"
            data-testid="roadmap-zoom-in"
            aria-label="Zoom in"
            aria-keyshortcuts="Plus"
            aria-describedby="toolbar-tooltip-zoom-in"
            disabled={!canZoomIn}
            onClick={onZoomIn}
            className={ICON_BUTTON_CLASS}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <ToolbarTooltip id="toolbar-tooltip-zoom-in" label="Zoom in (+)" />
        </div>
      </div>

      <div aria-hidden="true" className="mx-0.5 h-5 w-px bg-border" />

      <div role="group" aria-label="Camera shortcuts" className="flex items-center gap-1">
        <div className="relative">
          <button
            type="button"
            data-testid="roadmap-fit-view"
            aria-label="Fit view"
            aria-keyshortcuts="0"
            aria-describedby="toolbar-tooltip-fit"
            onClick={onFitView}
            className={cn(
              "peer inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control px-2 text-xs font-medium text-ink-secondary transition-[background-color,color,transform] duration-[180ms] ease-out hover:bg-surface-elevated hover:text-ink-primary active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
            )}
          >
            <Maximize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Fit</span>
          </button>
          <ToolbarTooltip id="toolbar-tooltip-fit" label="Fit full roadmap (0)" />
        </div>

        <div className="relative">
          <button
            type="button"
            data-testid="roadmap-center-current"
            aria-label={locateAriaLabel}
            aria-keyshortcuts="c"
            aria-describedby="toolbar-tooltip-locate"
            onClick={onCenterCurrentTopic}
            className={cn(
              "peer inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border border-accent/55 bg-accent/15 px-2.5 text-xs font-medium text-ink-primary transition-[background-color,border-color,color,transform] duration-[180ms] ease-out hover:border-accent hover:bg-accent/25 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
            )}
          >
            <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Locate</span>
          </button>
          <ToolbarTooltip id="toolbar-tooltip-locate" label={locateTooltip} />
        </div>
      </div>

      <div aria-hidden="true" className="mx-0.5 h-5 w-px bg-border" />

      <div role="group" aria-label="Canvas display" className="flex items-center gap-1">
        <div className="relative">
          <button
            type="button"
            data-testid="roadmap-minimap-toggle"
            aria-label="Toggle minimap"
            aria-pressed={minimapVisible}
            aria-keyshortcuts="g"
            aria-describedby="toolbar-tooltip-minimap"
            onClick={onToggleMinimap}
            className={TOGGLE_BUTTON_CLASS}
          >
            <MapIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Map</span>
          </button>
          <ToolbarTooltip id="toolbar-tooltip-minimap" label={minimapTooltip} />
        </div>

        <div className="relative">
          <button
            type="button"
            data-testid="roadmap-focus-toggle"
            aria-label={isFocusModeActive ? "Exit canvas focus" : "Canvas focus"}
            aria-pressed={isFocusModeActive}
            aria-keyshortcuts="f"
            aria-describedby="toolbar-tooltip-focus"
            onClick={onToggleFocusMode}
            className={TOGGLE_BUTTON_CLASS}
          >
            <Focus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Focus</span>
          </button>
          <ToolbarTooltip id="toolbar-tooltip-focus" label={focusTooltip} />
        </div>
      </div>
    </div>
  );
}
