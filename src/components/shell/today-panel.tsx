"use client";

import { CalendarCheck, Clock, Play } from "lucide-react";
import { Button } from "@/components/ui/button";

interface TodayPanelProps {
  recommendedTopicTitle: string;
}

export function TodayPanel({ recommendedTopicTitle }: TodayPanelProps) {
  return (
    <section
      data-testid="today-panel"
      aria-label="Today panel"
      className="flex h-full flex-col bg-[#121212]"
    >
      <div className="border-b border-neutral-800/80 px-5 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-[#A3A3A3]" />
            <h2 className="text-sm font-semibold text-[#FAFAFA]">Today</h2>
          </div>
          <div className="inline-flex items-center gap-1.5 font-mono text-xs text-[#A3A3A3]">
            <Clock className="h-3.5 w-3.5" />
            <span>0m budget</span>
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div className="rounded-xl border border-dashed border-neutral-800 bg-[#0D0D0D] p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-[#A3A3A3]">
            Recommended start
          </p>
          <p className="mt-1.5 text-sm font-medium text-[#FAFAFA]">
            {recommendedTopicTitle}
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-[#A3A3A3]">
            Select <span className="text-[#FAFAFA]">{recommendedTopicTitle}</span> on the
            roadmap canvas to inspect its subtopics, practice sequence, and prior review
            items.
          </p>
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
