"use client";

import type { NodeProps } from "@xyflow/react";
import { RotateCcw } from "lucide-react";
import type { TopicFlowNode } from "@/lib/roadmap/layout";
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
            "pointer-events-none absolute -inset-6 rounded-3xl transition-opacity duration-200",
            selected
              ? "bg-[radial-gradient(circle_at_center,rgba(250,250,250,0.14),rgba(250,250,250,0.03)_48%,transparent_72%)] opacity-100"
              : "bg-[radial-gradient(circle_at_center,rgba(250,250,250,0.09),transparent_68%)] opacity-90",
          )}
        />
      )}

      <button
        type="button"
        data-testid={`topic-node-${topic.id}`}
        data-selected={selected ? "true" : "false"}
        aria-pressed={selected}
        aria-label={`${topic.title} topic, ${topic.questionCount} problems`}
        className={cn(
          "relative block w-[280px] cursor-pointer rounded-xl border bg-[#121212] p-4 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FAFAFA]/70",
          selected
            ? "border-[#FAFAFA]/80 shadow-[0_0_0_1px_rgba(250,250,250,0.45),0_12px_32px_rgba(0,0,0,0.65)]"
            : isRecommended
              ? "border-neutral-600 shadow-[0_0_0_1px_rgba(250,250,250,0.16),0_10px_28px_rgba(0,0,0,0.55)] hover:border-neutral-400"
              : "border-neutral-800 hover:border-neutral-600",
        )}
      >
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-[#A3A3A3]">
              <span className="font-mono text-[#FAFAFA]/80">{formattedNumber}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{topic.region}</span>
            </span>
            <span className="mt-1.5 block text-base font-semibold tracking-tight text-[#FAFAFA]">
              {topic.title}
            </span>
            {isRecommended && (
              <span className="mt-1 block text-xs text-[#A3A3A3]">Recommended next</span>
            )}
          </span>

          <span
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
            </svg>
            <span className="absolute font-mono text-[11px] text-[#FAFAFA]">
              {completedCount}/{topic.questionCount}
            </span>
          </span>
        </span>

        <span className="mt-3.5 flex items-center justify-between border-t border-neutral-800/80 pt-2.5 text-xs text-[#A3A3A3]">
          <span className="font-mono">
            {topic.questionCount} problems · {topic.subtopics.length} subtopics
          </span>
          {topic.priorReviewCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded border border-dashed border-neutral-700 px-1.5 py-0.5 font-mono text-[11px] text-[#FAFAFA]">
              <RotateCcw className="h-3 w-3 text-[#A3A3A3]" />
              {topic.priorReviewCount}
            </span>
          )}
        </span>
      </button>
    </div>
  );
}
