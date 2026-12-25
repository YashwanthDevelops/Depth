"use client";

import { CalendarCheck, Clock, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PracticeQuestion } from "@/lib/curriculum/types";

interface TodayPanelProps {
  recommendedQuestion: PracticeQuestion | null;
}

export function TodayPanel({ recommendedQuestion }: TodayPanelProps) {
  return (
    <section
      data-testid="today-panel"
      aria-label="Today panel"
      className="flex h-full flex-col bg-surface"
    >
      <div className="border-b border-neutral-800/80 px-5 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-ink-secondary" />
            <h2 className="text-sm font-semibold text-ink-primary">Today</h2>
          </div>
          <div className="inline-flex items-center gap-1.5 font-mono text-xs text-ink-secondary">
            <Clock className="h-3.5 w-3.5" />
            <span>0m budget</span>
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-800/70 pb-2">
            <h3 className="text-xs font-medium uppercase tracking-wider text-ink-secondary">
              Tasks
            </h3>
            <span className="font-mono text-xs text-ink-secondary">0 scheduled</span>
          </div>

          <div className="rounded-xl border border-dashed border-neutral-800 bg-[#0D0D0D] p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-ink-secondary">
              {recommendedQuestion ? "Recommended next" : "Practice complete"}
            </p>
            <p className="mt-1.5 text-sm font-medium text-ink-primary">
              {recommendedQuestion ? (
                <>
                  {recommendedQuestion.topicTitle} ·{" "}
                  <span className="font-mono">#{recommendedQuestion.practiceNumber}</span>
                </>
              ) : (
                "All questions covered"
              )}
            </p>
            {recommendedQuestion && (
              <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                {recommendedQuestion.subtopicTitle} · {recommendedQuestion.title}
              </p>
            )}
          </div>
        </div>

        <div className="border-t border-neutral-800/80 pt-4">
          <Button className="w-full" disabled>
            <Play className="h-3.5 w-3.5" />
            Start Session
          </Button>
        </div>
      </div>
    </section>
  );
}
