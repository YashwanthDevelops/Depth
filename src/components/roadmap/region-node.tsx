"use client";

import type { NodeProps } from "@xyflow/react";
import type { RegionFlowNode } from "@/lib/roadmap/layout";
import { cn } from "@/lib/utils";

export function RegionNode({ data }: NodeProps<RegionFlowNode>) {
  const topicLabel = data.topicCount === 1 ? "topic" : "topics";
  const isMuted = Boolean(data.expansionMuted);

  return (
    <div
      data-testid={`roadmap-region-${data.slug}`}
      data-region={data.region}
      data-expansion-muted={isMuted ? "true" : "false"}
      style={{ width: data.width, height: data.height }}
      className={cn(
        "pointer-events-none select-none rounded-card border bg-sidebar/60 transition-colors duration-200 motion-reduce:transition-none",
        isMuted ? "border-border/35" : "border-border/80",
      )}
    >
      <div className="flex items-center justify-between px-4 pt-4">
        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-secondary">
          {data.region}
        </span>
        <span className="font-mono text-[11px] text-ink-secondary/80">
          {data.topicCount} {topicLabel}
        </span>
      </div>
    </div>
  );
}
