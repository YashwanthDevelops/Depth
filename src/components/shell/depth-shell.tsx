"use client";

import { useCallback, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  BarChart3,
  BookOpen,
  CalendarCheck,
  Flame,
  GitBranch,
  List,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  Settings,
  Timer,
  User,
} from "lucide-react";
import { getPrerequisiteTopicIds } from "@/lib/curriculum/roadmap-graph";
import type { StudyPath } from "@/lib/curriculum/study-path";
import type { PracticeCurriculum, PrerequisiteEdge } from "@/lib/curriculum/types";
import type {
  RoadmapLayoutResult,
  RoadmapViewMode,
} from "@/lib/roadmap/layout";
import { PracticeCurriculumView } from "@/components/curriculum/practice-curriculum-view";
import { RoadmapCanvas } from "@/components/roadmap/roadmap-canvas";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TodayPanel } from "./today-panel";
import { TopicDetailPanel } from "./topic-detail-panel";

type ShellViewId = "roadmap" | "problems";

interface DepthShellProps {
  curriculum: PracticeCurriculum;
  studyPath: StudyPath;
  dependencyLayout: RoadmapLayoutResult;
  studyPathLayout: RoadmapLayoutResult;
  prerequisiteEdges: readonly PrerequisiteEdge[];
  recommendedTopicId: string | null;
  recommendedStepId: string | null;
}

const RAIL_ITEMS = [
  { id: "roadmap", label: "Roadmap", icon: GitBranch, enabled: true },
  { id: "today", label: "Today", icon: CalendarCheck, enabled: false },
  { id: "problems", label: "All Problems", icon: List, enabled: true },
  { id: "revision", label: "Revision", icon: RotateCcw, enabled: false },
  { id: "mocks", label: "Mocks", icon: Timer, enabled: false },
  { id: "analytics", label: "Analytics", icon: BarChart3, enabled: false },
  { id: "knowledge", label: "Knowledge Base", icon: BookOpen, enabled: false },
  { id: "settings", label: "Settings", icon: Settings, enabled: false },
] as const;

export function DepthShell({
  curriculum,
  studyPath,
  dependencyLayout,
  studyPathLayout,
  prerequisiteEdges,
  recommendedTopicId,
  recommendedStepId,
}: DepthShellProps) {
  const [activeView, setActiveView] = useState<ShellViewId>("roadmap");
  const [roadmapViewMode, setRoadmapViewMode] = useState<RoadmapViewMode>("dependency");
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [selectedSubtopicId, setSelectedSubtopicId] = useState<string | null>(null);
  const [expandedTopicIds, setExpandedTopicIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const prefersReducedMotion = useReducedMotion();

  const topicById = useMemo(
    () => new Map(curriculum.topics.map((topic) => [topic.id, topic])),
    [curriculum.topics],
  );

  const selectedTopic = selectedTopicId ? (topicById.get(selectedTopicId) ?? null) : null;
  const recommendedTopic =
    (recommendedTopicId ? topicById.get(recommendedTopicId) : undefined) ??
    curriculum.topics[0];

  const selectedPrerequisiteTopics = useMemo(() => {
    if (!selectedTopic) {
      return [];
    }
    return getPrerequisiteTopicIds(selectedTopic.id, prerequisiteEdges)
      .map((prereqId) => topicById.get(prereqId))
      .filter((topic): topic is NonNullable<typeof topic> => Boolean(topic));
  }, [prerequisiteEdges, selectedTopic, topicById]);

  const handleSelectTopic = useCallback((topicId: string | null) => {
    setSelectedTopicId(topicId);
    setSelectedSubtopicId(null);
  }, []);

  const handleSelectSubtopic = useCallback((topicId: string, subtopicId: string) => {
    setSelectedTopicId(topicId);
    setSelectedSubtopicId(subtopicId);
  }, []);

  const handleToggleExpandTopic = useCallback((topicId: string) => {
    setExpandedTopicIds((previous) => {
      const next = new Set(previous);
      if (next.has(topicId)) {
        next.delete(topicId);
      } else {
        next.add(topicId);
      }
      return next;
    });
    setSelectedTopicId(topicId);
    setSelectedSubtopicId(null);
  }, []);

  const panelTransition = prefersReducedMotion
    ? { duration: 0 }
    : { duration: 0.16, ease: "easeOut" as const };

  return (
    <div
      data-testid="depth-shell"
      className="flex h-screen w-screen flex-col overflow-hidden bg-canvas text-ink-primary"
    >
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-neutral-800/80 bg-surface px-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 items-center justify-center rounded-md border border-neutral-700 bg-canvas font-mono text-xs font-semibold text-ink-primary"
            >
              D
            </span>
            <span className="text-sm font-semibold tracking-tight text-ink-primary">
              Depth
            </span>
          </div>
          <span className="text-xs text-ink-secondary">
            {activeView === "roadmap" ? "Roadmap" : "All Problems"}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div
            aria-label="Search shortcut"
            className="flex h-8 w-52 items-center justify-between rounded-md border border-neutral-800 bg-[#0B0B0B] px-2.5 text-xs text-ink-secondary"
          >
            <span className="inline-flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              <span>Search</span>
            </span>
            <kbd className="rounded border border-neutral-800 px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
              /
            </kbd>
          </div>

          <div
            aria-label="Current streak"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-neutral-800 bg-[#0B0B0B] px-2.5 font-mono text-xs text-ink-primary"
          >
            <Flame className="h-3.5 w-3.5 text-ink-secondary" />
            <span>0d</span>
          </div>

          <div
            aria-label="Account"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-neutral-800 bg-[#0B0B0B] text-ink-secondary"
          >
            <User className="h-3.5 w-3.5" />
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside
          aria-label="Primary navigation"
          className={cn(
            "flex shrink-0 flex-col border-r border-neutral-800/80 bg-surface py-2 transition-[width] duration-150 motion-reduce:transition-none",
            railCollapsed ? "w-14" : "w-52",
          )}
        >
          <div className="mb-2 border-b border-neutral-800/80 px-2 pb-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRailCollapsed((prev) => !prev)}
              aria-label={railCollapsed ? "Expand navigation rail" : "Collapse navigation rail"}
              className={cn("w-full justify-start", railCollapsed && "justify-center px-0")}
            >
              {railCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4" />
                  <span>Collapse</span>
                </>
              )}
            </Button>
          </div>

          <nav className="space-y-1 px-2">
            {RAIL_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = item.enabled && activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!item.enabled}
                  aria-current={isActive ? "page" : undefined}
                  title={railCollapsed ? item.label : undefined}
                  onClick={
                    item.enabled
                      ? () => setActiveView(item.id as ShellViewId)
                      : undefined
                  }
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors motion-reduce:transition-none",
                    isActive
                      ? "bg-neutral-800/90 text-ink-primary"
                      : item.enabled
                        ? "cursor-pointer text-ink-secondary hover:bg-neutral-900 hover:text-ink-primary"
                        : "cursor-default text-ink-secondary/55",
                    railCollapsed && "justify-center px-0",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!railCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </aside>

        <main className="relative min-w-0 flex-1">
          {activeView === "roadmap" ? (
            <RoadmapCanvas
              topics={curriculum.topics}
              studyPath={studyPath}
              viewMode={roadmapViewMode}
              onViewModeChange={setRoadmapViewMode}
              dependencyLayout={dependencyLayout}
              studyPathLayout={studyPathLayout}
              prerequisiteEdges={prerequisiteEdges}
              recommendedTopicId={recommendedTopicId}
              recommendedStepId={recommendedStepId}
              selectedTopicId={selectedTopicId}
              selectedSubtopicId={selectedSubtopicId}
              expandedTopicIds={expandedTopicIds}
              onSelectTopic={handleSelectTopic}
              onSelectSubtopic={handleSelectSubtopic}
              onToggleExpandTopic={handleToggleExpandTopic}
            />
          ) : (
            <PracticeCurriculumView
              curriculum={curriculum}
              topicById={topicById}
              selectedTopicId={selectedTopicId}
              onSelectTopic={handleSelectTopic}
            />
          )}
        </main>

        <aside
          aria-label="Context panel"
          className="w-[420px] shrink-0 overflow-hidden border-l border-neutral-800/80 bg-surface"
        >
          <AnimatePresence mode="wait" initial={false}>
            {selectedTopic ? (
              <motion.div
                key={selectedTopic.id}
                initial={{ opacity: 0, x: prefersReducedMotion ? 0 : 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: prefersReducedMotion ? 0 : 12 }}
                transition={panelTransition}
                className="h-full"
              >
                <TopicDetailPanel
                  topic={selectedTopic}
                  prerequisiteTopics={selectedPrerequisiteTopics}
                  topicById={topicById}
                  selectedSubtopicId={selectedSubtopicId}
                  onClose={() => handleSelectTopic(null)}
                />
              </motion.div>
            ) : (
              <motion.div
                key="today"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={panelTransition}
                className="h-full"
              >
                <TodayPanel recommendedTopicTitle={recommendedTopic?.title ?? "Arrays"} />
              </motion.div>
            )}
          </AnimatePresence>
        </aside>
      </div>
    </div>
  );
}
