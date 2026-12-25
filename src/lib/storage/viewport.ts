import type { RoadmapViewMode } from "@/lib/roadmap/layout";
import {
  clampRoadmapZoom,
  type CanvasViewport,
} from "@/lib/roadmap/semantic-zoom";

export const DEFAULT_ROADMAP_VIEW: RoadmapViewMode = "dependency";

export interface RoadmapViewportState {
  expandedTopicIds?: string[];
  viewMode: RoadmapViewMode;
  viewports: Partial<Record<RoadmapViewMode, CanvasViewport>>;
  updatedAt: string;
}

const VALID_VIEW_MODES: ReadonlySet<string> = new Set<RoadmapViewMode>([
  "dependency",
  "study-path",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isRoadmapViewMode(value: unknown): value is RoadmapViewMode {
  return typeof value === "string" && VALID_VIEW_MODES.has(value);
}

export function sanitizeCanvasViewport(value: unknown): CanvasViewport | null {
  if (!isRecord(value)) {
    return null;
  }
  const { x, y, zoom } = value;
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    typeof zoom !== "number" ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(zoom)
  ) {
    return null;
  }

  return {
    x,
    y,
    zoom: clampRoadmapZoom(zoom),
  };
}

export function sanitizeRoadmapViewportState(value: unknown): RoadmapViewportState | null {
  if (!isRecord(value)) {
    return null;
  }
  if (!isRoadmapViewMode(value.viewMode)) {
    return null;
  }

  const rawViewports = isRecord(value.viewports) ? value.viewports : {};
  const viewports: Partial<Record<RoadmapViewMode, CanvasViewport>> = {};

  const dependencyViewport = sanitizeCanvasViewport(rawViewports.dependency);
  if (dependencyViewport) {
    viewports.dependency = dependencyViewport;
  }

  const studyPathViewport = sanitizeCanvasViewport(rawViewports["study-path"]);
  if (studyPathViewport) {
    viewports["study-path"] = studyPathViewport;
  }

  const updatedAt =
    typeof value.updatedAt === "string" && value.updatedAt.length > 0
      ? value.updatedAt
      : new Date(0).toISOString();

  return {
    viewMode: value.viewMode,
    ...(Array.isArray(value.expandedTopicIds)
      ? { expandedTopicIds: value.expandedTopicIds.filter((id): id is string => typeof id === "string") }
      : {}),
    viewports,
    updatedAt,
  };
}

export function upsertViewportForMode(
  current: RoadmapViewportState | null,
  mode: RoadmapViewMode,
  viewport: CanvasViewport,
  nowIso: string = new Date().toISOString(),
): RoadmapViewportState {
  const sanitizedViewport = sanitizeCanvasViewport(viewport) ?? {
    x: 0,
    y: 0,
    zoom: 1,
  };

  return {
    ...current,
    viewMode: mode,
    viewports: {
      ...(current?.viewports ?? {}),
      [mode]: sanitizedViewport,
    },
    updatedAt: nowIso,
  };
}
