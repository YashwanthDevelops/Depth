"use client";

import type { NodeProps } from "@xyflow/react";
import type { RegionFlowNode } from "@/lib/roadmap/layout";

export function RegionNode({ data }: NodeProps<RegionFlowNode>) {
  const topicLabel = data.topicCount === 1 ? "topic" : "topics";

  return (
    <div
      data-testid={`roadmap-region-${data.slug}`}
      data-region={data.region}
      style={{ width: data.width, height: data.height }}
      className="pointer-events-none select-none rounded-2xl border border-neutral-800/75 bg-[#0C0C0C]/55"
    >
      <div className="flex items-center justify-between px-5 pt-4">
        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-secondary">
          {data.region}
        </span>
        <span className="font-mono text-[11px] text-neutral-500">
          {data.topicCount} {topicLabel}
        </span>
      </div>
    </div>
  );
}
