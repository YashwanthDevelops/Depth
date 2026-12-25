"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BarChart3,
  BookOpen,
  CalendarCheck,
  Flame,
  GitBranch,
  Layers,
  List,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  RotateCcw,
  Search,
  Settings,
  Timer,
  User,
} from "lucide-react";
import { getPrerequisiteTopicIds } from "@/lib/curriculum/roadmap-graph";
import type { StudyPath } from "@/lib/curriculum/study-path";
import type { PracticeCurriculum, PrerequisiteEdge } from "@/lib/curriculum/types";
import {
  createEmptyProgressCounts,
  deriveCurriculumProgress,
} from "@/lib/learning/attempts";
import type {
  RoadmapLayoutResult,
  RoadmapViewMode,
} from "@/lib/roadmap/layout";
import { deriveRoadmapProgress } from "@/lib/roadmap/progress";
import {
  clearContextPanel,
  closeTopContextPanel,
  getActiveQuestionId,
  getActiveSubtopicId,
  getActiveTopicId,
  INITIAL_CONTEXT_PANEL_STATE,
  openSubtopicDrawer,
  openTopicPanel,
  resolveSubtopicDrawerData,
  type ContextPanel,
  type ContextPanelState,
  type FocusReturnTarget,
  type TodayFocusReturnTarget,
} from "@/lib/shell/context-panel";
import {
  deriveTodayPracticeQueue,
  type TodayQueueItem,
} from "@/lib/shell/today-queue";
import { useAttemptProgressPersistence } from "@/lib/storage/use-attempt-progress";
import { useRoadmapViewportPersistence } from "@/lib/storage/use-roadmap-viewport-persistence";
import { PracticeCurriculumView } from "@/components/curriculum/practice-curriculum-view";
import { RoadmapCanvas } from "@/components/roadmap/roadmap-canvas";
import { Button } from "@/components/ui/button";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { cn } from "@/lib/utils";
import { SubtopicQuestionDrawer } from "./subtopic-question-drawer";
import { TodayPanel } from "./today-panel";
import { TopicDetailPanel } from "./topic-detail-panel";

type ShellViewId = "roadmap" | "problems";

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName;
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true;
  }
  return target.isContentEditable || Boolean(target.closest('[contenteditable="true"]'));
}

function focusElementBySelector(selector: string): boolean {
  const target = document.querySelector<HTMLElement>(selector);
  if (!target) {
    return false;
  }
  target.focus({ preventScroll: true });
  return true;
}

interface DepthShellProps {
  curriculum: PracticeCurriculum;
  studyPath: StudyPath;
  dependencyLayout: RoadmapLayoutResult;
  studyPathLayout: RoadmapLayoutResult;
  prerequisiteEdges: readonly PrerequisiteEdge[];
}

const RAIL_ITEMS = [
  { id: "roadmap", label: "Roadmap", icon: GitBranch, enabled: true },
  { id: "today", label: "Today", icon: CalendarCheck, enabled: true },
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
}: DepthShellProps) {
  const [activeView, setActiveView] = useState<ShellViewId>("roadmap");
  const [roadmapViewMode, setRoadmapViewMode] = useState<RoadmapViewMode>("dependency");
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [rightPanelCollapsed, setRightPanelCollapsed] = useState(false);
  const [panelState, setPanelState] = useState<ContextPanelState>(
    INITIAL_CONTEXT_PANEL_STATE,
  );
  const [pendingTopicPanelFocusSubtopicId, setPendingTopicPanelFocusSubtopicId] =
    useState<string | null>(null);
  const [pendingTodayFocusTarget, setPendingTodayFocusTarget] =
    useState<TodayFocusReturnTarget | null>(null);
  const [expandedTopicIds, setExpandedTopicIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const prefersReducedMotion = usePrefersReducedMotion();
  const expandedTopicIdsRef = useRef<ReadonlySet<string>>(expandedTopicIds);
  const panelStateRef = useRef<ContextPanelState>(panelState);
  const rightPanelCollapsedRef = useRef(rightPanelCollapsed);

  const attemptPersistence = useAttemptProgressPersistence();

  const curriculumProgress = useMemo(
    () => deriveCurriculumProgress(curriculum, attemptPersistence.attempts),
    [curriculum, attemptPersistence.attempts],
  );

  const topicById = useMemo(
    () => new Map(curriculum.topics.map((topic) => [topic.id, topic])),
    [curriculum.topics],
  );

  const viewportPersistence = useRoadmapViewportPersistence(expandedTopicIds, (saved) => {
    setRoadmapViewMode(saved.viewMode);
    const restored = new Set(saved.expandedTopicIds?.filter((id) => topicById.has(id)));
    expandedTopicIdsRef.current = restored;
    setExpandedTopicIds(restored);
  });

  const selectedTopicId = getActiveTopicId(panelState.current);
  const selectedSubtopicId = getActiveSubtopicId(panelState.current);
  const selectedQuestionId = getActiveQuestionId(panelState.current);

  const selectedTopic =
    panelState.current.kind === "topic"
      ? (topicById.get(panelState.current.topicId) ?? null)
      : null;

  const selectedSubtopicDrawer = useMemo(() => {
    if (panelState.current.kind !== "subtopic") {
      return null;
    }
    return resolveSubtopicDrawerData(
      curriculum,
      panelState.current.topicId,
      panelState.current.subtopicId,
    );
  }, [curriculum, panelState.current]);

  const subtopicReturnLabel = useMemo(() => {
    if (panelState.previous?.kind === "topic") {
      return topicById.get(panelState.previous.topicId)?.title ?? "Topic details";
    }
    return "Today";
  }, [panelState.previous, topicById]);

  const roadmapProgress = useMemo(
    () => deriveRoadmapProgress(studyPath, curriculumProgress),
    [studyPath, curriculumProgress],
  );

  const todayQueue = useMemo(
    () => deriveTodayPracticeQueue(studyPath, curriculumProgress),
    [studyPath, curriculumProgress],
  );

  const selectedPrerequisiteTopics = useMemo(() => {
    if (!selectedTopic) {
      return [];
    }
    return getPrerequisiteTopicIds(selectedTopic.id, prerequisiteEdges)
      .map((prereqId) => topicById.get(prereqId))
      .filter((topic): topic is NonNullable<typeof topic> => Boolean(topic));
  }, [prerequisiteEdges, selectedTopic, topicById]);

  const commitPanelState = useCallback((nextState: ContextPanelState) => {
    panelStateRef.current = nextState;
    setPanelState(nextState);
  }, []);

  const commitRightPanelCollapsed = useCallback((collapsed: boolean) => {
    rightPanelCollapsedRef.current = collapsed;
    setRightPanelCollapsed(collapsed);
  }, []);

  const scheduleFocusRestoration = useCallback(
    (target: FocusReturnTarget | null, nextPanel: ContextPanel) => {
      if (!target) {
        return;
      }

      if (target.kind === "topic-panel-subtopic" && nextPanel.kind === "topic") {
        setPendingTopicPanelFocusSubtopicId(target.subtopicId);
        return;
      }

      if (
        (target.kind === "today-start-session" ||
          target.kind === "today-queue-item") &&
        nextPanel.kind === "today"
      ) {
        setPendingTodayFocusTarget(target);
        return;
      }

      requestAnimationFrame(() => {
        if (target.kind === "roadmap-node") {
          const escapedNodeId = CSS.escape(target.nodeId);
          if (focusElementBySelector(`.react-flow__node[data-id="${escapedNodeId}"]`)) {
            return;
          }
          if (target.fallbackTopicId) {
            const escapedFallback = CSS.escape(target.fallbackTopicId);
            focusElementBySelector(`.react-flow__node[data-id="${escapedFallback}"]`);
          }
          return;
        }

        if (target.kind === "curriculum-subtopic") {
          const escapedSubtopicId = CSS.escape(target.subtopicId);
          focusElementBySelector(
            `[data-curriculum-subtopic-trigger="${escapedSubtopicId}"]`,
          );
          return;
        }

        if (target.kind === "curriculum-topic") {
          const escapedTopicId = CSS.escape(target.topicId);
          focusElementBySelector(`[data-curriculum-topic-trigger="${escapedTopicId}"]`);
          return;
        }

        if (target.kind === "element" && target.element.isConnected) {
          target.element.focus({ preventScroll: true });
        }
      });
    },
    [],
  );

  const handleSelectTopic = useCallback(
    (topicId: string, returnFocusTo?: FocusReturnTarget) => {
      setPendingTopicPanelFocusSubtopicId(null);
      setPendingTodayFocusTarget(null);
      commitRightPanelCollapsed(false);
      commitPanelState(openTopicPanel(panelStateRef.current, topicId, returnFocusTo));
    },
    [commitPanelState, commitRightPanelCollapsed],
  );

  const handleSelectSubtopic = useCallback(
    (
      topicId: string,
      subtopicId: string,
      returnFocusTo?: FocusReturnTarget,
      focusQuestionId?: string,
    ) => {
      setPendingTopicPanelFocusSubtopicId(null);
      setPendingTodayFocusTarget(null);
      commitRightPanelCollapsed(false);
      commitPanelState(
        openSubtopicDrawer(
          panelStateRef.current,
          topicId,
          subtopicId,
          returnFocusTo,
          focusQuestionId,
        ),
      );
    },
    [commitPanelState, commitRightPanelCollapsed],
  );

  const handleOpenTodayQueueItem = useCallback(
    (item: TodayQueueItem, returnFocusTo: TodayFocusReturnTarget) => {
      handleSelectSubtopic(
        item.topicId,
        item.subtopicId,
        returnFocusTo,
        item.question.id,
      );
    },
    [handleSelectSubtopic],
  );

  const handleCloseContextPanel = useCallback(() => {
    const { nextState, restoredFocus } = closeTopContextPanel(panelStateRef.current);
    commitPanelState(nextState);
    scheduleFocusRestoration(restoredFocus, nextState.current);
  }, [commitPanelState, scheduleFocusRestoration]);

  const handleClearSelection = useCallback(() => {
    setPendingTopicPanelFocusSubtopicId(null);
    setPendingTodayFocusTarget(null);
    commitPanelState(clearContextPanel());
  }, [commitPanelState]);

  const handleOpenTodayPanel = useCallback(() => {
    setPendingTopicPanelFocusSubtopicId(null);
    setPendingTodayFocusTarget(null);
    commitRightPanelCollapsed(false);
    commitPanelState(clearContextPanel());
  }, [commitPanelState, commitRightPanelCollapsed]);

  const handleToggleExpandTopic = useCallback(
    (topicId: string, anchorNodeId: string) => {
      const willExpand = !expandedTopicIdsRef.current.has(topicId);
      const next = new Set(expandedTopicIdsRef.current);
      if (willExpand) {
        next.add(topicId);
      } else {
        next.delete(topicId);
      }
      expandedTopicIdsRef.current = next;
      setExpandedTopicIds(next);
      if (willExpand) {
        handleSelectTopic(topicId, {
          kind: "roadmap-node",
          nodeId: anchorNodeId,
        });
      }
    },
    [handleSelectTopic],
  );

  const handleFocusSubtopicTriggerRestored = useCallback(() => {
    setPendingTopicPanelFocusSubtopicId(null);
  }, []);

  const handleTodayFocusTargetRestored = useCallback(() => {
    setPendingTodayFocusTarget(null);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        isEditableElement(event.target)
      ) {
        return;
      }

      if (rightPanelCollapsedRef.current || panelStateRef.current.current.kind === "today") {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      handleCloseContextPanel();
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [handleCloseContextPanel]);

  const panelTransition = prefersReducedMotion
    ? { duration: 0 }
    : { duration: 0.16, ease: "easeOut" as const };

  return (
    <div
      data-testid="depth-shell"
      data-attempts-hydrated={attemptPersistence.attemptsHydrated ? "true" : "false"}
      data-attempts-persisted={attemptPersistence.isAttemptsPersisted ? "true" : "false"}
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
          data-testid="primary-nav-rail"
          data-collapsed={railCollapsed ? "true" : "false"}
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
              data-testid="toggle-left-rail"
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
              const isViewItem = item.id === "roadmap" || item.id === "problems";
              const isActive = isViewItem && activeView === item.id;
              const isTodayActive =
                item.id === "today" &&
                !rightPanelCollapsed &&
                panelState.current.kind === "today";
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!item.enabled}
                  aria-current={isActive ? "page" : undefined}
                  title={railCollapsed ? item.label : undefined}
                  onClick={
                    item.id === "today"
                      ? handleOpenTodayPanel
                      : isViewItem
                        ? () => setActiveView(item.id)
                        : undefined
                  }
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors motion-reduce:transition-none",
                    isActive
                      ? "bg-neutral-800/90 text-ink-primary"
                      : isTodayActive
                        ? "cursor-pointer bg-neutral-900/70 text-ink-primary hover:bg-neutral-900"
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
              progress={roadmapProgress}
              attemptsHydrated={attemptPersistence.attemptsHydrated}
              selectedTopicId={selectedTopicId}
              selectedSubtopicId={selectedSubtopicId}
              expandedTopicIds={expandedTopicIds}
              viewportPersistence={viewportPersistence}
              onSelectTopic={handleSelectTopic}
              onSelectSubtopic={handleSelectSubtopic}
              onClearSelection={handleClearSelection}
              onToggleExpandTopic={handleToggleExpandTopic}
            />
          ) : (
            <PracticeCurriculumView
              curriculum={curriculum}
              progress={curriculumProgress}
              topicById={topicById}
              selectedTopicId={selectedTopicId}
              selectedSubtopicId={selectedSubtopicId}
              onSelectTopic={handleSelectTopic}
              onSelectSubtopic={handleSelectSubtopic}
            />
          )}
        </main>

        <aside
          data-testid="context-panel-aside"
          data-collapsed={rightPanelCollapsed ? "true" : "false"}
          aria-label="Context panel"
          className={cn(
            "shrink-0 overflow-hidden border-l border-neutral-800/80 bg-surface transition-[width] duration-150 motion-reduce:transition-none",
            rightPanelCollapsed ? "w-14" : "w-[420px]",
          )}
        >
          {rightPanelCollapsed ? (
            <div
              data-testid="collapsed-right-panel"
              className="flex h-full flex-col items-center py-2"
            >
              <div className="mb-2 w-full border-b border-neutral-800/80 px-2 pb-2">
                <Button
                  variant="ghost"
                  size="sm"
                  data-testid="expand-right-panel"
                  onClick={() => commitRightPanelCollapsed(false)}
                  aria-label="Expand right panel"
                  title="Expand right panel"
                  className="w-full justify-center px-0"
                >
                  <PanelRightOpen className="h-4 w-4" />
                </Button>
              </div>

              <div className="px-2">
                <button
                  type="button"
                  onClick={() => commitRightPanelCollapsed(false)}
                  aria-label={
                    selectedSubtopicDrawer
                      ? `Expand ${selectedSubtopicDrawer.subtopic.title} drawer`
                      : selectedTopic
                        ? `Expand ${selectedTopic.title} details`
                        : "Expand Today panel"
                  }
                  title={
                    selectedSubtopicDrawer
                      ? selectedSubtopicDrawer.subtopic.title
                      : selectedTopic
                        ? selectedTopic.title
                        : "Today"
                  }
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-ink-secondary transition-colors motion-reduce:transition-none hover:bg-neutral-900 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400"
                >
                  {selectedSubtopicDrawer ? (
                    <Layers className="h-4 w-4" />
                  ) : selectedTopic ? (
                    <GitBranch className="h-4 w-4" />
                  ) : (
                    <CalendarCheck className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              {selectedSubtopicDrawer ? (
                <motion.div
                  key={`subtopic-${selectedSubtopicDrawer.subtopic.id}`}
                  initial={{ opacity: 0, x: prefersReducedMotion ? 0 : 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: prefersReducedMotion ? 0 : 12 }}
                  transition={panelTransition}
                  className="h-full"
                >
                  <SubtopicQuestionDrawer
                    drawerData={selectedSubtopicDrawer}
                    topicById={topicById}
                    subtopicProgress={
                      curriculumProgress.bySubtopic.get(
                        selectedSubtopicDrawer.subtopic.id,
                      ) ??
                      createEmptyProgressCounts(
                        selectedSubtopicDrawer.subtopic.questions.length,
                        selectedSubtopicDrawer.priorReviewCount,
                      )
                    }
                    questionProgressById={curriculumProgress.byQuestion}
                    activeQuestionId={selectedQuestionId}
                    returnLabel={subtopicReturnLabel}
                    onRecordAttempt={attemptPersistence.recordAttempt}
                    onCollapsePanel={() => commitRightPanelCollapsed(true)}
                    onClose={handleCloseContextPanel}
                  />
                </motion.div>
              ) : selectedTopic ? (
                <motion.div
                  key={`topic-${selectedTopic.id}`}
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
                    progress={curriculumProgress}
                    focusSubtopicTriggerId={pendingTopicPanelFocusSubtopicId}
                    onFocusSubtopicTriggerRestored={handleFocusSubtopicTriggerRestored}
                    onSelectSubtopic={handleSelectSubtopic}
                    onCollapsePanel={() => commitRightPanelCollapsed(true)}
                    onClose={handleCloseContextPanel}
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
                  <TodayPanel
                    queue={todayQueue}
                    topicById={topicById}
                    pendingFocusTarget={pendingTodayFocusTarget}
                    onFocusTargetRestored={handleTodayFocusTargetRestored}
                    onOpenQueueItem={handleOpenTodayQueueItem}
                    onCollapsePanel={() => commitRightPanelCollapsed(true)}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </aside>
      </div>
    </div>
  );
}
