"use client";

import type { NodeProps } from "@xyflow/react";
import { RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TOPIC_NODE_WIDTH, type TopicFlowNode } from "@/lib/roadmap/layout";
import { cn } from "@/lib/utils";

const RING_RADIUS = 18;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function TopicNode({ data, selected }: NodeProps<TopicFlowNode>) {
  const { topic, isRecommended } = data;
  const completedCount = 0;
  const progressRatio = topic.questionCount > 0 ? completedCount / topic.questionCount : 0;
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progressRatio);
  const formattedNumber = String(topic.number).padStart(2, "0");

  return (
    <div className="relative">
      {(selected || isRecommended) && (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute -inset-6 rounded-3xl transition-opacity duration-200 motion-reduce:transition-none",
            selected
              ? "bg-[radial-gradient(circle_at_center,rgba(250,250,250,0.14),rgba(250,250,250,0.03)_48%,transparent_72%)] opacity-100"
              : "bg-[radial-gradient(circle_at_center,rgba(250,250,250,0.09),transparent_68%)] opacity-90",
          )}
        />
      )}

      <div
        data-testid={`topic-node-${topic.id}`}
        data-selected={selected ? "true" : "false"}
        style={{ width: TOPIC_NODE_WIDTH }}
        className={cn(
          "relative cursor-pointer rounded-xl border bg-surface p-4 text-left transition-colors duration-150 motion-reduce:transition-none",
          selected
            ? "border-ink-primary/80 shadow-[0_0_0_1px_rgba(250,250,250,0.45),0_12px_32px_rgba(0,0,0,0.65)]"
            : isRecommended
              ? "border-neutral-600 shadow-[0_0_0_1px_rgba(250,250,250,0.16),0_10px_28px_rgba(0,0,0,0.55)] hover:border-neutral-400"
              : "border-neutral-800 hover:border-neutral-600",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-ink-secondary">
              <span className="font-mono text-ink-primary/80">{formattedNumber}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{topic.region}</span>
            </div>
            <h2 className="mt-1.5 text-base font-semibold tracking-tight text-ink-primary">
              {topic.title}
            </h2>
            {isRecommended && (
              <p className="mt-1 text-xs text-ink-secondary">Recommended next</p>
            )}
          </div>

          <div
            className="relative flex h-11 w-11 shrink-0 items-center justify-center"
            aria-label={`${completedCount} of ${topic.questionCount} solved`}
          >
            <svg className="h-11 w-11 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
              <circle
                cx="22"
                cy="22"
                r={RING_RADIUS}
                fill="none"
                stroke="#262626"
                strokeWidth="2.5"
              />
              {completedCount > 0 && (
                <circle
                  cx="22"
                  cy="22"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#4ADE80"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={strokeDashoffset}
                />
              )}
            </svg>
            <span className="absolute font-mono text-[11px] text-ink-primary">
              {completedCount}/{topic.questionCount}
            </span>
          </div>
        </div>

        <div className="mt-3.5 flex items-center justify-between border-t border-neutral-800/80 pt-2.5 text-xs text-ink-secondary">
          <span className="font-mono">
            {topic.questionCount} problems · {topic.subtopics.length} subtopics
          </span>
          {topic.priorReviewCount > 0 && (
            <Badge
              variant="dashed"
              title="Prior solves awaiting assessment"
              aria-label={`${topic.priorReviewCount} prior solves awaiting assessment`}
              className="font-mono"
            >
              <RotateCcw className="h-3 w-3 text-ink-secondary" />
              {topic.priorReviewCount} prior
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
}
