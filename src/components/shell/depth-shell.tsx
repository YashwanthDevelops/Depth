"use client";

import { Appearance } from "./appearance";
import { Reminders } from "./reminders";
import { syncBeforeMock } from "./sync-control";
import { CloudControls, SignOutButton } from "./cloud-controls";
import type { StartView } from "@/lib/storage/workspace";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { motion } from "motion/react";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarCheck,
  CalendarRange,
  ChevronRight,
  Database,
  Focus,
  FolderKanban,
  GitBranch,
  Layers,
  List,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  Repeat,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Timer,
  X,
} from "lucide-react";
import { getPrerequisiteTopicIds } from "@/lib/curriculum/roadmap-graph";
import { applyCurriculumOverlay } from "@/lib/curriculum/overlay-engine";
import { buildStudyPath, type StudyPath } from "@/lib/curriculum/study-path";
import {
  layoutDependencyRoadmap,
  layoutStudyPathRoadmap,
  type RoadmapLayoutResult,
  type RoadmapViewMode,
} from "@/lib/roadmap/layout";
import { useCurriculumOverlay } from "@/lib/storage/use-curriculum-overlay";
import { useCollections } from "@/lib/storage/use-collections";
import { CurriculumEditorWorkspace } from "@/components/curriculum/curriculum-editor-workspace";
import { CollectionsWorkspace } from "@/components/collections/collections-workspace";
import { ProblemDetailView } from "@/components/curriculum/problem-detail-view";
import type {
  PracticeCurriculum,
  PracticeQuestion,
  PrerequisiteEdge,
} from "@/lib/curriculum/types";
import {
  createEmptyProgressCounts,
  deriveCurriculumProgress,
  mergeCanonicalAttempts,
  type AttemptRecord,
  type RevisionMode,
} from "@/lib/learning/attempts";
import { deriveLearningStateForDay } from "@/lib/learning/spaced-repetition";
import { deriveRevisionWorkspace } from "@/lib/learning/revision-queue";
import { useLearningStatePersistence } from "@/lib/storage/use-learning-state";
import { useKnowledge } from "@/lib/storage/use-knowledge";
import { createNoteFromAttempt } from "@/lib/knowledge/knowledge-service";
import { KnowledgeWorkspace } from "@/components/knowledge/knowledge-workspace";
import { MistakeJournalWorkspace } from "@/components/knowledge/mistake-journal-workspace";
import { DataBackupWorkspace } from "@/components/settings/data-backup-workspace";
import { OfflineIndicatorBadge, useOfflineStatus } from "@/components/settings/offline-manager";
import { getCrossTabSyncClient } from "@/lib/storage/cross-tab-sync";
import { RevisionWorkspace } from "@/components/revision/revision-workspace";
import { AnalyticsWorkspace } from "@/components/analytics/analytics-workspace";
import { MocksWorkspace } from "@/components/mocks/mocks-workspace";
import { MockRunner } from "@/components/mocks/mock-runner";
import { getActiveMockSession } from "@/lib/mocks/mock-session";
import { PlannerWorkspace } from "@/components/planner/planner-workspace";
import { OnboardingCard } from "@/components/planner/onboarding-card";
import { TodayPlannerPreview } from "@/components/planner/today-planner-preview";
import { computeDaySummary } from "@/lib/planner/plan-engine";
import {
  computeForecast,
  estimateSolvingPace,
  type ForecastSessionLike,
} from "@/lib/planner/forecast";
import { mockActivity, studyMinutes, weeklyActivity } from "@/lib/planner/weekly";
import { studyDayBounds, studyDayKey } from "@/lib/learning/study-day";
import { usePlanner } from "@/lib/storage/use-planner";
import {
  normalizeExpandedTopicIds,
  toggleExpandedTopic,
} from "@/lib/roadmap/expansion";
import { deriveRoadmapProgress } from "@/lib/roadmap/progress";
import {
  deriveShellBreadcrumbs,
  type ShellBreadcrumbAction,
  type ShellViewId,
} from "@/lib/shell/breadcrumbs";
import {
  hasOpenNativePopover,
  resolveGlobalShortcut,
  type CommandPaletteActionId,
  type CommandPaletteMode,
} from "@/lib/shell/command-palette";
import { isEditableTargetElement } from "@/lib/shell/practice-shortcuts";
import { handleModalFocusTrapKeyDown } from "@/lib/shell/focus-trap";
import {
  resolveNavPresentation,
  resolveViewportTier,
  type ViewportTier,
} from "@/lib/shell/responsive";
import {
  clearContextPanel,
  closeTopContextPanel,
  getActiveQuestionId,
  getActiveQuestionSource,
  getActiveSubtopicId,
  getActiveTopicId,
  getProblemsFocusReturnSelectors,
  INITIAL_CONTEXT_PANEL_STATE,
  openSubtopicDrawer,
  openTopicPanel,
  resolveSubtopicDrawerData,
  type ContextPanel,
  type ContextPanelState,
  type FocusQuestionSource,
  type FocusReturnTarget,
  type TodayFocusReturnTarget,
  type TopicPanelFocusReturnTarget,
} from "@/lib/shell/context-panel";
import {
  deriveTodayPracticeQueue,
  type TodayQueueItem,
} from "@/lib/shell/today-queue";
import { deriveTodayWorkspace } from "@/lib/shell/today-workspace";
import {
  deriveStorageNotice,
  type StorageRecoveryActionKind,
} from "@/lib/shell/storage-notice";
import {
  clampRightPanelWidth,
  computeNextRightPanelWidth,
  DEFAULT_RIGHT_PANEL_WIDTH,
  MAX_RIGHT_PANEL_WIDTH,
  MIN_RIGHT_PANEL_WIDTH,
} from "@/lib/storage/shell-preferences";
import { useAttemptProgressPersistence } from "@/lib/storage/use-attempt-progress";
import { useProblemsViewPersistence } from "@/lib/storage/use-problems-view-persistence";
import { useRoadmapViewportPersistence } from "@/lib/storage/use-roadmap-viewport-persistence";
import { DEFAULT_ROADMAP_VIEW } from "@/lib/storage/viewport";
import { useShellPreferences } from "@/lib/storage/use-shell-preferences";
import { PracticeCurriculumView } from "@/components/curriculum/practice-curriculum-view";
import { RoadmapCanvas } from "@/components/roadmap/roadmap-canvas";
import { DEFAULT_PROBLEMS_FILTER_STATE, DEFAULT_PROBLEMS_SORT_STATE } from "@/lib/curriculum/problems-filter";
import { PracticeProgress } from "./practice-progress";
import { Button } from "@/components/ui/button";
import { DepthWordmark } from "@/components/ui/incision-mark";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { cn } from "@/lib/utils";
import { INITIAL_FOCUS_MODE_STATE, toggleFocusMode } from "@/lib/shell/focus-mode";
import { CommandPalette } from "./command-palette";
import { SubtopicQuestionDrawer } from "./subtopic-question-drawer";
import { SessionWorkspace, TodayControls } from "@/components/session/session-workspace";
import { directSession, newId, type Screen, type Workspace } from "@/components/session/session-model";
import { createSession, dayQueue, running } from "@/lib/learning/solve-session";
import { useSessions } from "@/lib/storage/use-sessions";
import { TodayPanel } from "./today-panel";
import { TopicDetailPanel } from "./topic-detail-panel";

function focusElementBySelector(selector: string): boolean {
  const target = document.querySelector<HTMLElement>(selector);
  if (!target) {
    return false;
  }
  target.focus({ preventScroll: true });
  return true;
}

interface DepthShellProps {
  cloudLanding?: StartView | null;
  curriculum: PracticeCurriculum;
  studyPath: StudyPath;
  dependencyLayout: RoadmapLayoutResult;
  studyPathLayout: RoadmapLayoutResult;
  prerequisiteEdges: readonly PrerequisiteEdge[];
}

function RailTooltip({ id, label }: { id: string; label: string }) {
  return (
    <span
      id={id}
      role="tooltip"
      data-testid={id}
      className="pointer-events-none invisible absolute left-full top-1/2 z-50 ml-2 -translate-y-1/2 whitespace-nowrap rounded-control border border-border bg-surface-elevated px-2.5 py-1 text-xs font-medium text-ink-primary opacity-0 shadow-md transition-[opacity,visibility] duration-[180ms] ease-out peer-hover:visible peer-hover:opacity-100 peer-focus-visible:visible peer-focus-visible:opacity-100 motion-reduce:transition-none"
    >
      {label}
    </span>
  );
}

const TODAY_PANEL_QUEUE_LIMIT = 16;

const RAIL_ITEMS = [
  { id: "roadmap", label: "Roadmap", icon: GitBranch },
  { id: "today", label: "Today", icon: CalendarCheck },
  { id: "planner", label: "Planner", icon: CalendarRange },
  { id: "problems", label: "All Problems", icon: List },
  { id: "collections", label: "Collections", icon: FolderKanban },
  { id: "editor", label: "Curriculum", icon: SlidersHorizontal },
  { id: "revision", label: "Revision", icon: Repeat },
  { id: "mocks", label: "Mocks", icon: Timer },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "knowledge", label: "Knowledge Base", icon: BookOpen },
  { id: "mistakes", label: "Mistake Journal", icon: AlertTriangle },
  { id: "settings", label: "Data & Backups", icon: Database },
] as const;

export function DepthShell({
  cloudLanding,
  curriculum: baseCurriculum,
  studyPath: baseStudyPath,
  dependencyLayout: baseDependencyLayout,
  studyPathLayout: baseStudyPathLayout,
  prerequisiteEdges: basePrerequisiteEdges,
}: DepthShellProps) {
  const curriculumOverlay = useCurriculumOverlay(undefined, cloudLanding !== undefined);
  const collectionsState = useCollections();
  const [detailQuestionId, setDetailQuestionId] = useState<string | null>(null);
  const [detailReturnView, setDetailReturnView] = useState<ShellViewId>("roadmap");

  const effective = useMemo(
    () =>
      applyCurriculumOverlay(
        baseCurriculum,
        basePrerequisiteEdges,
        curriculumOverlay.state,
      ),
    [baseCurriculum, basePrerequisiteEdges, curriculumOverlay.state],
  );
  const curriculum = effective.curriculum;
  const prerequisiteEdges = effective.prerequisiteEdges;

  const hasOverlayChanges =
    curriculumOverlay.state.customTopics.length > 0 ||
    curriculumOverlay.state.customSubtopics.length > 0 ||
    curriculumOverlay.state.topicOrder.length > 0 ||
    Object.keys(curriculumOverlay.state.topicTitleOverrides).length > 0 ||
    Object.keys(curriculumOverlay.state.topicRegionOverrides).length > 0 ||
    Object.keys(curriculumOverlay.state.subtopicTitleOverrides).length > 0 ||
    Object.keys(curriculumOverlay.state.subtopicOrderByTopic).length > 0 ||
    curriculumOverlay.state.prerequisiteEdgesOverride !== null ||
    Object.keys(curriculumOverlay.state.questionOrderBySubtopic).length > 0 ||
    Object.keys(curriculumOverlay.state.questions).length > 0;

  const studyPath = useMemo(
    () => (hasOverlayChanges ? buildStudyPath(curriculum) : baseStudyPath),
    [hasOverlayChanges, curriculum, baseStudyPath],
  );
  const studyPathLayout = useMemo(
    () =>
      hasOverlayChanges
        ? layoutStudyPathRoadmap(studyPath, undefined, curriculum.topics)
        : baseStudyPathLayout,
    [hasOverlayChanges, studyPath, curriculum.topics, baseStudyPathLayout],
  );
  const [dependencyLayout, setDependencyLayout] =
    useState<RoadmapLayoutResult>(baseDependencyLayout);

  useEffect(() => {
    if (!hasOverlayChanges) {
      setDependencyLayout(baseDependencyLayout);
      return;
    }
    let cancelled = false;
    void layoutDependencyRoadmap(curriculum.topics, prerequisiteEdges).then((next) => {
      if (!cancelled) setDependencyLayout(next);
    });
    return () => {
      cancelled = true;
    };
  }, [hasOverlayChanges, curriculum.topics, prerequisiteEdges, baseDependencyLayout]);
  const [activeView, setActiveViewState] = useState<ShellViewId>(cloudLanding ?? "roadmap");
  const [isRapidViewSwitch, setIsRapidViewSwitch] = useState(false);
  const lastViewSwitchAtRef = useRef<number>(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileNavTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileNavCloseRef = useRef<HTMLButtonElement | null>(null);
  const mobileNavDrawerRef = useRef<HTMLDivElement | null>(null);
  const mobileInspectorSheetRef = useRef<HTMLDivElement | null>(null);
  const [viewportTier, setViewportTier] = useState<ViewportTier>("desktop");
  const isMobileViewport = viewportTier === "mobile";
  const navPresentation = resolveNavPresentation(viewportTier);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const updateViewport = () => {
      setViewportTier(resolveViewportTier(window.innerWidth));
    };
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);
  const [roadmapViewMode, setRoadmapViewMode] = useState<RoadmapViewMode>(DEFAULT_ROADMAP_VIEW);
  const {
    railCollapsed,
    rightPanelWidth,
    minimapVisible,
    preferencesHydrated,
    setRailCollapsed,
    setRailCollapsedTransient,
    setRightPanelWidth,
    setMinimapVisible,
  } = useShellPreferences();
  const [rightPanelCollapsed, setRightPanelCollapsed] = useState(false);
  const [isResizingRightPanel, setIsResizingRightPanel] = useState(false);
  const resizeDragRef = useRef<{
    pointerId: number;
    startX: number;
    startWidth: number;
  } | null>(null);
  const [focusMode, setFocusMode] = useState(INITIAL_FOCUS_MODE_STATE);
  const focusButton = useRef<HTMLButtonElement>(null);
  const [panelState, setPanelState] = useState<ContextPanelState>(
    INITIAL_CONTEXT_PANEL_STATE,
  );
  const [pendingTopicPanelFocusTarget, setPendingTopicPanelFocusTarget] =
    useState<TopicPanelFocusReturnTarget | null>(null);
  const [pendingTodayFocusTarget, setPendingTodayFocusTarget] =
    useState<TodayFocusReturnTarget | null>(null);
  const [questionFocusRequestId, setQuestionFocusRequestId] = useState(0);
  const [expandedTopicIds, setExpandedTopicIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const offlineStatus = useOfflineStatus(cloudLanding === undefined ? "local" : "cloud");
  const [commandPalette, setCommandPalette] = useState<{
    open: boolean;
    mode: CommandPaletteMode;
    sessionId: number;
  }>({
    open: false,
    mode: "commands",
    sessionId: 0,
  });
  const prefersReducedMotion = usePrefersReducedMotion();
  const expandedTopicIdsRef = useRef<ReadonlySet<string>>(expandedTopicIds);
  const panelStateRef = useRef<ContextPanelState>(panelState);
  const rightPanelCollapsedRef = useRef(rightPanelCollapsed);
  const commandPaletteOpenRef = useRef(commandPalette.open);
  const paletteReturnFocusRef = useRef<HTMLElement | null>(null);
  const focusRestorationRafRef = useRef<number | null>(null);

  const cancelPendingFocusRestoration = useCallback(() => {
    if (focusRestorationRafRef.current !== null) {
      cancelAnimationFrame(focusRestorationRafRef.current);
      focusRestorationRafRef.current = null;
    }
  }, []);

  useEffect(() => () => cancelPendingFocusRestoration(), [cancelPendingFocusRestoration]);

  const attemptPersistence = useAttemptProgressPersistence();
  const learningPersistence = useLearningStatePersistence();
  const [lastRevisionRefreshAt, setLastRevisionRefreshAt] = useState<string | null>(null);
  useEffect(() => {
    if (
      attemptPersistence.attemptsHydrated &&
      learningPersistence.hydrated &&
      attemptPersistence.storageStatus !== "read-failed" &&
      !learningPersistence.error
    ) {
      setLastRevisionRefreshAt(new Date().toISOString());
    }
  }, [
    attemptPersistence.attemptsHydrated,
    attemptPersistence.storageStatus,
    attemptPersistence.attempts.length,
    learningPersistence.hydrated,
    learningPersistence.error,
  ]);
  const problemsViewPersistence = useProblemsViewPersistence(curriculum.topics);
  const knowledge = useKnowledge();
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);

  const controller = useSessions();
  const { active, history } = controller.state;
  const [screen, show] = useState<Screen | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => setNowMs(Date.now());
    refresh();
    const timer = window.setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const sessions = useMemo(() => (active ? [...history, active] : history), [history, active]);
  const todayStudyDayKey = useMemo(
    () => studyDayKey(nowMs, learningPersistence.settings.studyDay),
    [nowMs, learningPersistence.settings.studyDay],
  );
  const dayStartMs = useMemo(
    () => studyDayBounds(todayStudyDayKey, learningPersistence.settings.studyDay).startMs,
    [todayStudyDayKey, learningPersistence.settings.studyDay],
  );
  const planner = usePlanner({
    todayKey: todayStudyDayKey,
    studyPath,
  });
  const landingAppliedRef = useRef(cloudLanding != null);
  useEffect(() => {
    if (!planner.hydrated || landingAppliedRef.current) return;
    landingAppliedRef.current = true;
    const landing = planner.state.preferences.defaultLandingPage;
    if (planner.state.activeCycle) {
      if (landing === "planner" || landing === "mocks" || landing === "roadmap" || landing === "problems" || landing === "revision" || landing === "knowledge" || landing === "mistakes") {
        setActiveView((prev) => (prev === "roadmap" ? landing : prev));
      }
    }
  }, [planner.hydrated, planner.state.activeCycle, planner.state.preferences.defaultLandingPage]);

  const minutesByDay = useMemo(() => studyMinutes([
    ...sessions,
    ...mockActivity(planner.state.mockSessions ?? [], planner.state.activeCycle?.id),
  ], nowMs, learningPersistence.settings.studyDay),
  [sessions, planner.state.mockSessions, planner.state.activeCycle?.id, nowMs, learningPersistence.settings.studyDay]);
  const activity = useMemo(() => planner.state.activeCycle
    ? weeklyActivity(planner.state.activeCycle, todayStudyDayKey, minutesByDay)
    : null, [planner.state.activeCycle, todayStudyDayKey, minutesByDay]);

  const todayPlannerSummary = useMemo(
    () =>
      planner.state.activeCycle
        ? computeDaySummary({
            cycle: planner.state.activeCycle,
            dayKey: todayStudyDayKey,
            sessions,
            minutesByDay,
            nowMs,
            studyDayConfig: learningPersistence.settings.studyDay,
          })
        : null,
    [planner.state.activeCycle, todayStudyDayKey, sessions, minutesByDay, nowMs, learningPersistence.settings.studyDay],
  );
  const canonicalAttempts = useMemo(
    () =>
      controller.ready
        ? mergeCanonicalAttempts(
            attemptPersistence.attempts,
            sessions.flatMap((s) => s.attempts),
          )
        : attemptPersistence.attempts,
    [attemptPersistence.attempts, sessions, controller.ready],
  );
  const curriculumProgress = useMemo(
    () => deriveCurriculumProgress(curriculum, canonicalAttempts),
    [curriculum, canonicalAttempts],
  );
  const effectiveLearningSettings = useMemo(
    () =>
      controller.ready
        ? { ...learningPersistence.settings, targets: controller.state.settings.targets }
        : learningPersistence.settings,
    [learningPersistence.settings, controller.ready, controller.state.settings.targets],
  );
  const learningState = useMemo(
    () =>
      deriveLearningStateForDay(
        curriculum,
        canonicalAttempts,
        learningPersistence.overrides,
        effectiveLearningSettings,
        todayStudyDayKey,
      ),
    [curriculum, canonicalAttempts, learningPersistence.overrides, effectiveLearningSettings, todayStudyDayKey],
  );
  const todayForecast = useMemo(() => {
    if (!planner.state.activeCycle) return null;
    const pace = estimateSolvingPace({
      attempts: canonicalAttempts,
      sessions: sessions as readonly ForecastSessionLike[],
      curriculum,
    });
    return computeForecast({
      cycle: planner.state.activeCycle,
      todayKey: todayStudyDayKey,
      pace,
      learningState,
    });
  }, [planner.state.activeCycle, canonicalAttempts, sessions, curriculum, todayStudyDayKey, learningState]);
  const dueReviewIds = useMemo(
    () =>
      deriveRevisionWorkspace(curriculum, learningState, effectiveLearningSettings, {
        view: "due",
        sort: "priority",
      }).items.map((item) => item.question.id),
    [curriculum, learningState, effectiveLearningSettings],
  );

  const topicById = useMemo(
    () => new Map(curriculum.topics.map((topic) => [topic.id, topic])),
    [curriculum.topics],
  );

  const viewportPersistence = useRoadmapViewportPersistence(expandedTopicIds, (saved) => {
    setRoadmapViewMode(saved.viewMode);
    const restored = normalizeExpandedTopicIds(
      saved.expandedTopicIds,
      new Set(topicById.keys()),
    );
    expandedTopicIdsRef.current = restored;
    setExpandedTopicIds(restored);
    // Discard camera coordinates if the saved branch no longer exists.
    return restored.size === (saved.expandedTopicIds?.length ?? 0)
      ? saved
      : { ...saved, expandedTopicIds: [...restored], viewports: {} };
  });

  const selectedTopicId = getActiveTopicId(panelState.current);
  const selectedSubtopicId = getActiveSubtopicId(panelState.current);
  const selectedQuestionId = getActiveQuestionId(panelState.current);
  const selectedQuestionSource = getActiveQuestionSource(panelState.current);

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
    () => deriveRoadmapProgress(studyPath, curriculumProgress, learningState),
    [studyPath, curriculumProgress, learningState],
  );

  const questions = useMemo(() => new Map(studyPath.steps.flatMap(step =>
    step.questions.map(q => [q.id, q] as const))), [studyPath]);
  const concealedQuestionIds = useMemo(() => {
    const concealed = new Set<string>();
    if (!active?.blind) return concealed;
    const targets = active.reviewIds?.length ? active.reviewIds : active.queue;
    for (const qid of targets) {
      const revealed = active.drafts[qid]?.revealedCues ?? [];
      if (!revealed.includes("notes_mistakes")) {
        concealed.add(qid);
      }
    }
    return concealed;
  }, [active]);
  const { ready, unfinished, todayQueue } = useMemo(() => {
    const remaining = [...questions.keys()].filter(id => !curriculumProgress.byQuestion.get(id)?.covered);
    const work = dayQueue(remaining, sessions, dayStartMs, canonicalAttempts);
    const available = new Set(work.ready);
    const held = new Set(remaining.filter(id => !available.has(id)));
    return { ...work, todayQueue: deriveTodayPracticeQueue(studyPath, curriculumProgress, TODAY_PANEL_QUEUE_LIMIT, held) };
  }, [questions, studyPath, curriculumProgress, sessions, dayStartMs, canonicalAttempts]);

  const todayWorkspaceModel = useMemo(
    () =>
      deriveTodayWorkspace({
        todayKey: todayStudyDayKey,
        queue: todayQueue,
        questionById: questions,
        learningState,
        daySummary: todayPlannerSummary,
        hasStartDate: Boolean(planner.state.activeCycle),
        activeSession: active ?? null,
        attempts: canonicalAttempts,
        studyDayConfig: learningPersistence.settings.studyDay,
      }),
    [
      todayStudyDayKey,
      todayQueue,
      questions,
      learningState,
      todayPlannerSummary,
      planner.state.activeCycle,
      active,
      canonicalAttempts,
      learningPersistence.settings.studyDay,
    ],
  );

  const handleUpdateAttempt = useCallback(
    (attemptId: string, patch: Partial<AttemptRecord>) => {
      const existing = canonicalAttempts.find((a) => a.id === attemptId);
      if (!existing) return;
      attemptPersistence.upsertAttempt({
        ...existing,
        ...patch,
        editedAt: patch.editedAt ?? new Date().toISOString(),
      });
    },
    [canonicalAttempts, attemptPersistence],
  );

  const handleDeleteAttempt = useCallback(
    (attemptId: string) => {
      const existing = canonicalAttempts.find((a) => a.id === attemptId);
      if (!existing) return;
      attemptPersistence.upsertAttempt({
        ...existing,
        deletedAt: new Date().toISOString(),
      });
    },
    [canonicalAttempts, attemptPersistence],
  );

  const handleRestoreAttempt = useCallback(
    (attemptId: string) => {
      const existing = canonicalAttempts.find((a) => a.id === attemptId);
      if (!existing) return;
      const { deletedAt: _removed, ...restored } = existing;
      attemptPersistence.upsertAttempt(restored);
    },
    [canonicalAttempts, attemptPersistence],
  );

  const handleStartRevisionSession = useCallback(
    (questionIds: string[], options: { blind: boolean; revisionMode: RevisionMode }) => {
      if (!questionIds.length) return;
      if (!controller.ready || controller.error) {
        show("Today");
        return;
      }
      if (active) {
        show("Solve");
        return;
      }
      const nextSettings = {
        ...controller.state.settings,
        source: "Revision" as const,
        blindMode: options.blind,
        revisionMode: options.revisionMode,
      };
      controller.send({
        type: "begin",
        session: createSession(newId(), questionIds, Date.now(), nextSettings, {
          blind: options.blind,
          revisionMode: options.revisionMode,
          reviewIds: questionIds,
        }),
      });
      show("Solve");
    },
    [controller, active],
  );

  const handleExpandNote = useCallback(
    async (input: {
      question: PracticeQuestion;
      note?: string;
      tags?: string[];
      reflection?: string;
      sessionId?: string;
      attemptId?: string;
      outcome?: string;
    }) => {
      const existing = knowledge.notes.find((n) => n.questionId === input.question.id);
      const next = createNoteFromAttempt({
        id: existing?.id ?? newId(),
        question: input.question,
        note: input.note,
        tags: input.tags,
        reflection: input.reflection,
        sessionId: input.sessionId,
        attemptId: input.attemptId,
        outcome: input.outcome,
        enabledSections: knowledge.editorPreferences.defaultSections,
        existingNote: existing,
      });
      const res = await knowledge.saveNote(next, {
        expectedRevision: existing?.revision,
      });
      if (res.saved) {
        setSelectedNoteId(res.note.id);
        show(null);
        setFocusMode(INITIAL_FOCUS_MODE_STATE);
        setActiveView("knowledge");
      }
    },
    [knowledge, show],
  );

  const handleOpenQuestionNote = useCallback(
    async (question: PracticeQuestion) => {
      const existing = knowledge.notes.find((n) => n.questionId === question.id);
      if (existing) {
        setSelectedNoteId(existing.id);
        setFocusMode(INITIAL_FOCUS_MODE_STATE);
        setActiveView("knowledge");
        return;
      }
      await handleExpandNote({ question });
    },
    [knowledge.notes, handleExpandNote],
  );

  const startCustomSession = useCallback(
    (qIds: string[], blind: boolean) => {
      if (qIds.length === 0) return;
      if (!controller.ready || controller.error) {
        show("Today");
        return;
      }
      if (active) {
        show("Solve");
        return;
      }
      controller.send({
        type: "begin",
        session: createSession(newId(), qIds, Date.now(), { ...controller.state.settings, blindMode: blind }, { blind }),
      });
      show("Solve");
    },
    [controller, active],
  );

  const handleStartMistakePractice = useCallback(
    (questionIds: string[]) => {
      if (!questionIds.length) return;
      if (!controller.ready || controller.error) {
        show("Today");
        return;
      }
      if (active) {
        show("Solve");
        return;
      }
      const nextSettings = {
        ...controller.state.settings,
        source: "Custom" as const,
        custom: questionIds,
      };
      controller.send({
        type: "begin",
        session: createSession(newId(), questionIds, Date.now(), nextSettings),
      });
      show("Solve");
    },
    [controller, active],
  );

  const workspace: Workspace = {
    controller,
    curriculum,
    questions,
    ready,
    unfinished,
    dueReviewIds,
    covered: todayQueue.coveredCount,
    learning: learningState,
    learningSettings: learningPersistence.settings,
    canonicalAttempts,
    nextRecommendation: roadmapProgress.next
      ? {
          title: roadmapProgress.next.question.subtopicTitle,
          topicTitle: roadmapProgress.next.question.topicTitle,
        }
      : null,
    onUpdateAttempt: handleUpdateAttempt,
    onDeleteAttempt: handleDeleteAttempt,
    onRestoreAttempt: handleRestoreAttempt,
    onOpenRevision: () => {
      show(null);
      setFocusMode(INITIAL_FOCUS_MODE_STATE);
      setActiveView("revision");
    },
    onOpenJournal: () => {
      show(null);
      setFocusMode(INITIAL_FOCUS_MODE_STATE);
      setActiveView("knowledge");
    },
    onBackToToday: () => {
      show(null);
      handleOpenTodayPanel();
    },
    onExpandNote: (input) => void handleExpandNote(input),
    show,
  };

  function practice(id: string, launch = false) {
    if (!controller.ready || controller.error) return show("Today");
    if (!active) directSession(controller, id, launch);
    else if (active.queue[0] !== id) {
      if (active.queue.includes(id) && !active.finish) controller.send({ type: "switch", id, launch });
      show("Solve");
      return;
    } else if (launch && (!running(active) || running(active)?.kind === "break")) {
      controller.send({ type: "start" });
    }
    if (!launch) show("Solve");
  }

  const breadcrumbs = useMemo(
    () =>
      deriveShellBreadcrumbs({
        activeView,
        panel: panelState.current,
        topicById,
      }),
    [activeView, panelState.current, topicById],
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
    setFocusMode(INITIAL_FOCUS_MODE_STATE);
    rightPanelCollapsedRef.current = collapsed;
    setRightPanelCollapsed(collapsed);
  }, []);

  const scheduleFocusRestoration = useCallback(
    (target: FocusReturnTarget | null, nextPanel: ContextPanel) => {
      cancelPendingFocusRestoration();
      if (!target) {
        return;
      }

      if (target.kind === "topic-panel-subtopic" && nextPanel.kind === "topic") {
        setPendingTopicPanelFocusTarget(target);
        return;
      }

      if (
        (target.kind === "today-open-question" ||
          target.kind === "today-queue-item") &&
        nextPanel.kind === "today"
      ) {
        setPendingTodayFocusTarget(target);
        return;
      }

      focusRestorationRafRef.current = requestAnimationFrame(() => {
        focusRestorationRafRef.current = null;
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

        if (target.kind === "problems-row" || target.kind === "problems-row-topic") {
          if (typeof target.scrollTop === "number") {
            const scrollContainer = document.querySelector<HTMLElement>(
              '[data-testid="problems-scroll-container"]',
            );
            if (scrollContainer) {
              scrollContainer.scrollTop = target.scrollTop;
            }
          }
          for (const selector of getProblemsFocusReturnSelectors(
            target,
            CSS.escape,
          )) {
            if (focusElementBySelector(selector)) {
              return;
            }
          }
          return;
        }

        if (target.kind === "command-palette-trigger") {
          focusElementBySelector('[data-testid="command-palette-trigger"]');
          return;
        }

        if (target.kind === "element" && target.element.isConnected) {
          target.element.focus({ preventScroll: true });
        }
      });
    },
    [cancelPendingFocusRestoration],
  );

  const handleSelectTopic = useCallback(
    (topicId: string, returnFocusTo?: FocusReturnTarget) => {
      cancelPendingFocusRestoration();
      setPendingTopicPanelFocusTarget(null);
      setPendingTodayFocusTarget(null);
      commitRightPanelCollapsed(false);
      commitPanelState(openTopicPanel(panelStateRef.current, topicId, returnFocusTo));
    },
    [cancelPendingFocusRestoration, commitPanelState, commitRightPanelCollapsed],
  );

  const handleSelectSubtopic = useCallback(
    (
      topicId: string,
      subtopicId: string,
      returnFocusTo?: FocusReturnTarget,
      focusQuestionId?: string,
      focusQuestionSource?: FocusQuestionSource,
    ) => {
      cancelPendingFocusRestoration();
      setPendingTopicPanelFocusTarget(null);
      setPendingTodayFocusTarget(null);
      if (focusQuestionId) {
        setQuestionFocusRequestId((prev) => prev + 1);
      }
      commitRightPanelCollapsed(false);
      commitPanelState(
        openSubtopicDrawer(
          panelStateRef.current,
          topicId,
          subtopicId,
          returnFocusTo,
          focusQuestionId,
          focusQuestionSource,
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
        "today",
      );
    },
    [handleSelectSubtopic],
  );

  const problemsReturnScrollTopRef = useRef<number | null>(null);

  const handleOpenProblemFromAllProblems = useCallback(
    (question: PracticeQuestion, scrollTop: number) => {
      problemsReturnScrollTopRef.current = scrollTop;
      handleSelectSubtopic(
        question.topicId,
        question.subtopicId,
        { kind: "problems-row", questionId: question.id, scrollTop },
        question.id,
        "problems",
      );
    },
    [handleSelectSubtopic],
  );

  useEffect(() => {
    if (activeView !== "problems") return;
    const savedScrollTop = problemsReturnScrollTopRef.current;
    if (savedScrollTop === null) return;
    problemsReturnScrollTopRef.current = null;
    const frame = window.requestAnimationFrame(() => {
      const scrollContainer = document.querySelector<HTMLElement>(
        '[data-testid="problems-scroll-container"]',
      );
      if (scrollContainer) {
        scrollContainer.scrollTop = savedScrollTop;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeView]);

  const openCommandPalette = useCallback((mode: CommandPaletteMode) => {
    const activeEl = document.activeElement;
    if (!commandPaletteOpenRef.current) {
      paletteReturnFocusRef.current =
        activeEl instanceof HTMLElement && activeEl !== document.body
          ? activeEl
          : null;
    }
    commandPaletteOpenRef.current = true;
    setCommandPalette((previous) => ({
      open: true,
      mode,
      sessionId: previous.open ? previous.sessionId : previous.sessionId + 1,
    }));
  }, []);

  const closeCommandPalette = useCallback((restoreFocus: boolean) => {
    commandPaletteOpenRef.current = false;
    const activeEl = document.activeElement;
    if (
      activeEl instanceof HTMLElement &&
      activeEl.closest('[data-testid="command-palette-dialog"]')
    ) {
      activeEl.blur();
    }
    setCommandPalette((previous) => ({
      ...previous,
      open: false,
    }));
    const returnEl = paletteReturnFocusRef.current;
    paletteReturnFocusRef.current = null;
    if (restoreFocus) {
      const panelAtClose = panelStateRef.current;
      requestAnimationFrame(() => {
        // A second Escape may already have returned focus to Today.
        if (panelStateRef.current !== panelAtClose || commandPaletteOpenRef.current) return;
        if (returnEl && returnEl.isConnected) {
          returnEl.focus({ preventScroll: true });
          return;
        }
        focusElementBySelector('[data-testid="command-palette-trigger"]');
      });
    }
  }, []);

  const handleCommandPaletteModeChange = useCallback((mode: CommandPaletteMode) => {
    setCommandPalette((previous) => ({
      ...previous,
      mode,
    }));
  }, []);

  const handleSelectQuestionFromPalette = useCallback(
    (question: PracticeQuestion) => {
      closeCommandPalette(false);
      setFocusMode(INITIAL_FOCUS_MODE_STATE);
      handleSelectSubtopic(
        question.topicId,
        question.subtopicId,
        { kind: "command-palette-trigger" },
        question.id,
        "search",
      );
    },
    [closeCommandPalette, handleSelectSubtopic],
  );

  const handleCloseContextPanel = useCallback(() => {
    const { nextState, restoredFocus } = closeTopContextPanel(panelStateRef.current);
    commitPanelState(nextState);
    if (
      nextState.current.kind === "today" &&
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(max-width: 767px)").matches
    ) {
      commitRightPanelCollapsed(true);
    }
    scheduleFocusRestoration(restoredFocus, nextState.current);
  }, [commitPanelState, commitRightPanelCollapsed, scheduleFocusRestoration]);

  const handleClearSelection = useCallback(() => {
    cancelPendingFocusRestoration();
    setPendingTopicPanelFocusTarget(null);
    setPendingTodayFocusTarget(null);
    commitPanelState(clearContextPanel());
  }, [cancelPendingFocusRestoration, commitPanelState]);

  const handleAdvanceToTodayItem = useCallback(
    (item: TodayQueueItem) => {
      const preservedReturnFocus =
        panelStateRef.current.returnFocusTo ?? { kind: "today-open-question" };
      handleSelectSubtopic(
        item.topicId,
        item.subtopicId,
        preservedReturnFocus,
        item.question.id,
        "today",
      );
    },
    [handleSelectSubtopic],
  );

  useEffect(() => {
    const sync = getCrossTabSyncClient();
    return sync.subscribe((message) => {
      if (message.type === "backup-restored" || message.type === "destructive-action") {
        window.location.reload();
      }
    });
  }, []);

  const handleOpenTodayPanel = useCallback(
    (options?: { focusPrimaryAction?: boolean }) => {
      setPendingTopicPanelFocusTarget(null);
      setPendingTodayFocusTarget(
        options?.focusPrimaryAction ? { kind: "today-open-question" } : null,
      );
      commitRightPanelCollapsed(false);
      commitPanelState(clearContextPanel());
    },
    [commitPanelState, commitRightPanelCollapsed],
  );

  const handleBreadcrumbAction = useCallback(
    (action: ShellBreadcrumbAction) => {
      if (action.kind === "clear-selection") {
        handleClearSelection();
        return;
      }
      handleSelectTopic(action.topicId);
    },
    [handleClearSelection, handleSelectTopic],
  );

  const handleToggleFocus = useCallback(() => {
    const { nextState, restored } = toggleFocusMode(focusMode, {
      railCollapsed,
      rightPanelCollapsed,
    });
    setFocusMode(nextState);
    if (restored) {
      setRailCollapsedTransient(restored.railCollapsed);
      commitRightPanelCollapsed(restored.rightPanelCollapsed);
    } else {
      setActiveView("roadmap");
    }
    focusButton.current?.focus();
  }, [
    focusMode,
    railCollapsed,
    rightPanelCollapsed,
    setRailCollapsedTransient,
    commitRightPanelCollapsed,
  ]);

  const handleExecuteCommandFromPalette = useCallback(
    (actionId: CommandPaletteActionId) => {
      closeCommandPalette(false);
      switch (actionId) {
        case "go-roadmap":
          setActiveView("roadmap");
          break;
        case "go-today":
          setFocusMode(INITIAL_FOCUS_MODE_STATE);
          handleOpenTodayPanel({ focusPrimaryAction: true });
          break;
        case "go-problems":
          setFocusMode(INITIAL_FOCUS_MODE_STATE);
          setActiveView("problems");
          break;
        case "go-revision":
          setFocusMode(INITIAL_FOCUS_MODE_STATE);
          setActiveView("revision");
          break;
        case "go-analytics":
          setFocusMode(INITIAL_FOCUS_MODE_STATE);
          setActiveView("analytics");
          break;
        case "go-knowledge":
          setFocusMode(INITIAL_FOCUS_MODE_STATE);
          setActiveView("knowledge");
          break;
        case "go-mistakes":
          setFocusMode(INITIAL_FOCUS_MODE_STATE);
          setActiveView("mistakes");
          break;
        case "view-dependency":
          setActiveView("roadmap");
          setRoadmapViewMode("dependency");
          break;
        case "view-study-path":
          setActiveView("roadmap");
          setRoadmapViewMode("study-path");
          break;
        case "toggle-focus-mode":
          handleToggleFocus();
          break;
        case "toggle-left-rail":
          setFocusMode(INITIAL_FOCUS_MODE_STATE);
          setRailCollapsed((prev) => !focusMode.active && !prev);
          break;
        case "toggle-right-panel":
          setFocusMode(INITIAL_FOCUS_MODE_STATE);
          commitRightPanelCollapsed(!focusMode.active && !rightPanelCollapsedRef.current);
          break;
      }
    },
    [closeCommandPalette, commitRightPanelCollapsed, focusMode.active, handleOpenTodayPanel, handleToggleFocus],
  );

  const handleToggleExpandTopic = useCallback(
    (topicId: string) => {
      const next = toggleExpandedTopic(expandedTopicIdsRef.current, topicId);
      expandedTopicIdsRef.current = next;
      setExpandedTopicIds(next);
    },
    [],
  );

  const handleToggleMinimap = useCallback(() => {
    setMinimapVisible((prev) => !prev);
  }, [setMinimapVisible]);

  const handleRightPanelResizePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) {
        return;
      }
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      resizeDragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startWidth: rightPanelWidth,
      };
      setIsResizingRightPanel(true);
    },
    [rightPanelWidth],
  );

  const handleRightPanelResizePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = resizeDragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) {
        return;
      }
      const nextWidth = clampRightPanelWidth(
        drag.startWidth + (drag.startX - event.clientX),
      );
      setRightPanelWidth(nextWidth, { persist: false });
    },
    [setRightPanelWidth],
  );

  const handleRightPanelResizePointerEnd = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = resizeDragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) {
        return;
      }
      const finalWidth = clampRightPanelWidth(
        drag.startWidth + (drag.startX - event.clientX),
      );
      resizeDragRef.current = null;
      setIsResizingRightPanel(false);
      setRightPanelWidth(finalWidth, { persist: true });
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    },
    [setRightPanelWidth],
  );

  const handleRightPanelResizeKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      const nextWidth = computeNextRightPanelWidth(
        rightPanelWidth,
        event.key,
        event.shiftKey,
      );
      if (nextWidth === null) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setRightPanelWidth(nextWidth, { persist: true });
    },
    [rightPanelWidth, setRightPanelWidth],
  );

  const handleRightPanelResizeDoubleClick = useCallback(() => {
    setRightPanelWidth(DEFAULT_RIGHT_PANEL_WIDTH, { persist: true });
  }, [setRightPanelWidth]);

  const handleFocusSubtopicTriggerRestored = useCallback(() => {
    setPendingTopicPanelFocusTarget(null);
  }, []);

  const handleTodayFocusTargetRestored = useCallback(() => {
    setPendingTodayFocusTarget(null);
  }, []);

  const setActiveView = useCallback(
    (nextViewOrUpdater: ShellViewId | ((prev: ShellViewId) => ShellViewId)) => {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      const rapid = lastViewSwitchAtRef.current > 0 && now - lastViewSwitchAtRef.current < 180;
      lastViewSwitchAtRef.current = now;
      setIsRapidViewSwitch(rapid);
      setActiveViewState(nextViewOrUpdater);
      setMobileNavOpen(false);
      if (
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(max-width: 767px)").matches
      ) {
        setRightPanelCollapsed(true);
        rightPanelCollapsedRef.current = true;
      }
    },
    [],
  );

  const closeMobileNav = useCallback((restoreFocus: boolean) => {
    setMobileNavOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        mobileNavTriggerRef.current?.focus({ preventScroll: true });
      });
    }
  }, []);

  useEffect(() => {
    if (mobileNavOpen) {
      mobileNavCloseRef.current?.focus({ preventScroll: true });
    }
  }, [mobileNavOpen]);

  const activeMockSession = getActiveMockSession(planner.state.mockSessions ?? []);
  const prevActiveMockIdRef = useRef<string | null>(null);
  useEffect(() => {
    const prevId = prevActiveMockIdRef.current;
    const nextId = activeMockSession?.id ?? null;
    if (prevId && !nextId) {
      // Transitioned from running mock to submitted/expired submission summary.
      setActiveView("mocks");
    }
    prevActiveMockIdRef.current = nextId;
  }, [activeMockSession]);

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (activeMockSession) return;
      if (document.querySelector("dialog[open]")) return;
      if (
        mobileNavOpen &&
        !commandPaletteOpenRef.current &&
        event.key === "Escape" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        event.preventDefault();
        event.stopPropagation();
        closeMobileNav(true);
        return;
      }
      const action = resolveGlobalShortcut(event, {
        isFocusModeActive: focusMode.active,
        isEditableTarget: isEditableTargetElement(event.target),
        isCommandPaletteOpen: commandPaletteOpenRef.current,
        isRightPanelCollapsed: rightPanelCollapsedRef.current,
        hasClosableContextPanel: panelStateRef.current.current.kind !== "today",
        hasOpenNativePopover: event.key === "Escape" && hasOpenNativePopover(),
      });

      if (!action) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      switch (action.kind) {
        case "open-command-palette":
          openCommandPalette(action.mode);
          break;
        case "close-command-palette":
          closeCommandPalette(true);
          break;
        case "open-today":
          handleOpenTodayPanel({ focusPrimaryAction: true });
          break;
        case "open-roadmap":
          setActiveView("roadmap");
          break;
        case "open-revision":
          setFocusMode(INITIAL_FOCUS_MODE_STATE);
          setActiveView("revision");
          break;
        case "toggle-focus-mode":
        case "exit-focus-mode":
          handleToggleFocus();
          break;
        case "close-context-panel":
          handleCloseContextPanel();
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [
    closeCommandPalette,
    handleCloseContextPanel,
    handleOpenTodayPanel,
    openCommandPalette,
    focusMode.active,
    handleToggleFocus,
    activeMockSession,
    mobileNavOpen,
    closeMobileNav,
  ]);

  function resetView() {
    setActiveView("roadmap");
    commitPanelState(INITIAL_CONTEXT_PANEL_STATE);
    commitRightPanelCollapsed(false);
    setRailCollapsed(true);
    setRightPanelWidth(DEFAULT_RIGHT_PANEL_WIDTH);
    setMinimapVisible(false);
    problemsViewPersistence.setFilters(DEFAULT_PROBLEMS_FILTER_STATE);
    problemsViewPersistence.setSort(DEFAULT_PROBLEMS_SORT_STATE);
    setRoadmapViewMode(DEFAULT_ROADMAP_VIEW);
    expandedTopicIdsRef.current = new Set();
    setExpandedTopicIds(expandedTopicIdsRef.current);
    viewportPersistence.resetViewport();
  }

  const panelTransition = prefersReducedMotion
    ? { duration: 0 }
    : { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] as const };
  const storageNotice = useMemo(
    () =>
      deriveStorageNotice({
        attemptsHydrated: attemptPersistence.attemptsHydrated,
        attemptStorageStatus: attemptPersistence.storageStatus,
        viewportStorageStatus: viewportPersistence.storageStatus,
      }),
    [
      attemptPersistence.attemptsHydrated,
      attemptPersistence.storageStatus,
      viewportPersistence.storageStatus,
    ],
  );

  const handleStorageRecoveryAction = (
    actionKind: StorageRecoveryActionKind,
  ) => {
    switch (actionKind) {
      case "retry-attempts-read":
        attemptPersistence.retryLoad();
        break;
      case "retry-attempts-write":
        attemptPersistence.retryAllFailed();
        break;
      case "retry-viewport-read":
        viewportPersistence.retryLoad();
        break;
      case "retry-viewport-write":
        viewportPersistence.retrySave();
        break;
    }
  };
  const recoveryAction = storageNotice?.action ?? null;

  const isMobileInspectorOpen =
    isMobileViewport &&
    !focusMode.active &&
    !rightPanelCollapsed &&
    Boolean(selectedSubtopicDrawer || selectedTopic);

  if (activeMockSession) {
    return (
      <MockRunner
        accountAction={cloudLanding !== undefined ? <SignOutButton /> : null}
        session={activeMockSession}
        saveError={planner.saveError}
        onRetrySave={planner.retrySave}
        onReconcile={planner.reconcileActiveMock}
        onSwitchQuestion={planner.switchActiveMockQuestion}
        onUpdateWork={planner.updateActiveMockWork}
        onSetAttempted={planner.setActiveMockAttempted}
        onSetMarkedDone={planner.setActiveMockMarkedDone}
        onPause={planner.pauseActiveMock}
        onResume={planner.resumeActiveMock}
        onSubmit={planner.submitActiveMock}
      />
    );
  }

  return (
    <div
      data-testid="depth-shell"
      onClickCapture={event => {
        if (screen || !(event.target instanceof Element)) return;
        const url = event.target.closest("a")?.getAttribute("href");
        if (!url) return;
        const question = curriculum.orderedQuestions.find(q => q.url === url);
        if (question) practice(question.id, true);
      }}
      data-attempts-hydrated={attemptPersistence.attemptsHydrated ? "true" : "false"}
      data-attempts-persisted={attemptPersistence.isAttemptsPersisted ? "true" : "false"}
      data-preferences-hydrated={preferencesHydrated ? "true" : "false"}
      data-storage-status={attemptPersistence.storageStatus}
      data-viewport-tier={viewportTier}
      data-nav-presentation={navPresentation}
      className="flex h-dvh w-full flex-col overflow-hidden bg-canvas text-ink-primary"
    >
      <header className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-border bg-sidebar px-3 md:gap-3 md:px-4">
        <div className="flex min-w-0 items-center gap-2 md:gap-2.5">
          <button
            ref={mobileNavTriggerRef}
            type="button"
            data-testid="mobile-nav-trigger"
            aria-label="Open navigation menu"
            aria-expanded={mobileNavOpen}
            aria-controls="mobile-nav-drawer"
            onClick={() => setMobileNavOpen(true)}
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-control border border-border bg-surface text-ink-secondary transition-colors duration-[110ms] ease-out hover:bg-surface-elevated hover:text-ink-primary motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary lg:hidden"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
          <DepthWordmark size={22} />
          <Appearance />

          <span aria-hidden="true" className="hidden h-4 w-px shrink-0 bg-border md:block" />

          <nav
            aria-label="Breadcrumb"
            data-testid="shell-breadcrumbs"
            className="hidden min-w-0 md:block"
          >
            <ol className="flex min-w-0 items-center gap-1 text-xs">
              {breadcrumbs.map((crumb, index) => (
                <li key={crumb.id} className="flex min-w-0 items-center gap-1">
                  {index > 0 && (
                    <ChevronRight
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-ink-secondary/60"
                    />
                  )}
                  {crumb.action ? (
                    <button
                      type="button"
                      data-testid={`breadcrumb-${crumb.id}`}
                      onClick={() => handleBreadcrumbAction(crumb.action!)}
                      className="max-w-[180px] cursor-pointer truncate rounded-control px-1.5 py-1 text-ink-secondary transition-[background-color,color] duration-[180ms] ease-out hover:bg-surface-elevated hover:text-ink-primary motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span
                      aria-current={crumb.current ? "page" : undefined}
                      data-testid={`breadcrumb-${crumb.id}`}
                      className={cn(
                        "max-w-[220px] truncate px-1.5 py-1",
                        breadcrumbs.length > 1
                          ? "font-medium text-ink-primary"
                          : "text-ink-secondary",
                      )}
                    >
                      {crumb.label}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        </div>

        {storageNotice && (
          <div
            role={storageNotice.tone === "warning" ? "alert" : "status"}
            aria-live={storageNotice.tone === "warning" ? "assertive" : "polite"}
            data-testid="storage-recovery-notice"
            data-notice-kind={storageNotice.kind}
            className="flex min-w-0 flex-1 items-center justify-center px-2"
          >
            <div
              className={cn(
                "flex min-w-0 max-w-full items-center gap-2 rounded-control px-2.5 py-1 text-xs",
                storageNotice.tone === "warning"
                  ? "border border-dashed border-ink-primary/45 bg-surface text-ink-primary"
                  : "text-ink-secondary",
              )}
            >
              {storageNotice.tone === "warning" && (
                <AlertCircle
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 text-ink-primary"
                />
              )}
              <span title={storageNotice.message} className="min-w-0 truncate">
                {storageNotice.message}
              </span>
              {recoveryAction && (
                <button
                  type="button"
                  data-testid="storage-recovery-action"
                  onClick={() =>
                    handleStorageRecoveryAction(recoveryAction.kind)
                  }
                  className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-control border border-ink-primary/55 bg-sidebar px-2 text-[11px] font-medium text-ink-primary transition-colors duration-[180ms] ease-out hover:border-ink-primary hover:bg-surface-elevated motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                >
                  <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{recoveryAction.label}</span>
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex shrink-0 items-center gap-2">
          {(active || controller.error) && <button
            className="rounded-control border border-accent/50 px-3 py-2 text-xs text-accent"
            onClick={() => show(active ? "Solve" : "Today")}>
            {controller.error ? "Session needs attention" : "Resume session"}
          </button>}
          {planner.hydrated && attemptPersistence.attemptsHydrated && learningPersistence.hydrated && (
            <Reminders
              state={planner.state}
              curriculum={curriculum}
              now={nowMs}
              config={effectiveLearningSettings.studyDay}
              todayComplete={todayPlannerSummary?.isDayComplete ?? false}
              earliestReview={Array.from(learningState.byQuestion.values()).reduce<string | null>(
                (first, item) => item.dueDate && (!first || item.dueDate < first) ? item.dueDate : first, null,
              )}
              update={planner.updatePreferences}
              onOpen={view => {
                if (focusMode.active) handleToggleFocus();
                if (view === "today") {
                  setActiveView("roadmap");
                  handleOpenTodayPanel();
                } else setActiveView(view);
              }}
            />
          )}
          <OfflineIndicatorBadge online={offlineStatus.online} />
          {activity && !focusMode.active && (
            <button
              type="button"
              data-testid="header-streak-button"
              className="inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-control px-2 text-xs font-medium tabular-nums text-accent transition-colors duration-[110ms] ease-out hover:bg-surface-elevated motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary lg:min-h-8 lg:h-8"
              onClick={() => setActiveView("analytics")}
            >
              <span className="sm:hidden">{activity.streak}d</span>
              <span className="hidden sm:inline">{activity.streak}-day streak</span>
            </button>
          )}
          <div className="hidden lg:block">
            <PracticeProgress
              progress={curriculumProgress}
              isLoading={!attemptPersistence.attemptsHydrated}
            />
          </div>
          <button
            type="button"
            data-testid="reset-view-button"
            disabled={!preferencesHydrated || !viewportPersistence.viewportHydrated || !problemsViewPersistence.hydrated}
            onClick={resetView}
            title="Restore workspace defaults and keep practice history"
            className="hidden h-9 cursor-pointer rounded-control px-2 text-xs text-ink-secondary transition-colors duration-[180ms] ease-out hover:bg-surface-elevated hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary lg:inline-flex lg:items-center"
          >
            Reset view
          </button>
          <button
            type="button"
            data-testid="command-palette-trigger"
            aria-label="Search practice questions or open command palette"
            aria-keyshortcuts="Control+K /"
            onClick={() => openCommandPalette("search")}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-control border border-border bg-surface text-xs text-ink-secondary transition-[background-color,border-color,color,transform] duration-[110ms] ease-out hover:border-[#3A3D47] hover:bg-surface-elevated hover:text-ink-primary active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary lg:h-9 lg:w-44 lg:justify-between lg:px-2.5 xl:w-52"
          >
            <span className="inline-flex items-center gap-2">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">Search</span>
            </span>
            <span className="hidden items-center gap-1 lg:inline-flex">
              <kbd className="rounded-[4px] border border-border bg-sidebar px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                Ctrl K
              </kbd>
              <kbd className="rounded-[4px] border border-border bg-sidebar px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                /
              </kbd>
            </span>
          </button>

          {cloudLanding !== undefined && <CloudControls initial={cloudLanding} />}
          <button
            ref={focusButton}
            type="button"
            aria-label="Focus mode"
            aria-pressed={focusMode.active}
            aria-keyshortcuts="F"
            title={focusMode.active ? "Exit focus mode (Esc)" : "Focus mode (F)"}
            onClick={handleToggleFocus}
            className="hidden h-9 cursor-pointer items-center gap-2 rounded-control border border-border bg-surface px-3 text-xs font-medium text-ink-secondary transition-[background-color,border-color,color,transform] duration-[180ms] ease-out hover:border-[#3A3D47] hover:bg-surface-elevated hover:text-ink-primary active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary aria-pressed:border-accent aria-pressed:bg-accent/15 aria-pressed:text-ink-primary lg:inline-flex"
          >
            <Focus className="size-4" aria-hidden="true" />
            {focusMode.active ? "Exit focus" : "Focus"}
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside
          hidden={focusMode.active}
          data-testid="primary-nav-rail"
          data-collapsed={railCollapsed ? "true" : "false"}
          aria-label="Primary navigation"
          className={cn(
            "relative z-30 hidden shrink-0 flex-col border-r border-border bg-sidebar py-2 transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex",
            railCollapsed ? "w-14" : "w-52",
          )}
        >
          <div className="mb-2 border-b border-border px-2 pb-2">
            <div className="relative">
              <Button
                variant="ghost"
                size="sm"
                data-testid="toggle-left-rail"
                onClick={() => setRailCollapsed((prev) => !prev)}
                aria-label={
                  railCollapsed
                    ? "Expand navigation rail"
                    : "Collapse navigation rail"
                }
                aria-expanded={!railCollapsed}
                aria-describedby={railCollapsed ? "rail-tooltip-toggle" : undefined}
                className={cn(
                  "peer w-full justify-start",
                  railCollapsed && "justify-center px-0",
                )}
              >
                {railCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <>
                    <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                    <span>Collapse</span>
                  </>
                )}
              </Button>
              {railCollapsed && (
                <RailTooltip
                  id="rail-tooltip-toggle"
                  label="Expand navigation"
                />
              )}
            </div>
          </div>

          <nav aria-label="Primary navigation" className="space-y-1 px-2">
            {RAIL_ITEMS.map((item) => {
              const Icon = item.icon;
              const isViewItem =
                item.id === "roadmap" ||
                item.id === "planner" ||
                item.id === "problems" ||
                item.id === "collections" ||
                item.id === "editor" ||
                item.id === "revision" ||
                item.id === "mocks" ||
                item.id === "analytics" ||
                item.id === "knowledge" ||
                item.id === "mistakes" ||
                item.id === "settings";
              const isActive = isViewItem && activeView === item.id;
              const isTodayActive =
                item.id === "today" &&
                !rightPanelCollapsed &&
                panelState.current.kind === "today";
              return (
                <div key={item.id} className="relative">
                  <button
                    type="button"
                    aria-label={railCollapsed ? item.label : undefined}
                    aria-current={isActive ? "page" : undefined}
                    aria-describedby={
                      railCollapsed ? `rail-tooltip-${item.id}` : undefined
                    }
                    onClick={
                      item.id === "today"
                        ? () => handleOpenTodayPanel()
                        : () => setActiveView(item.id)
                    }
                    className={cn(
                      "peer flex h-9 w-full cursor-pointer items-center gap-3 rounded-control border px-3 text-xs font-medium transition-[background-color,border-color,color,transform] duration-[180ms] ease-out active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary motion-reduce:transition-none motion-reduce:active:scale-100",
                      isActive
                        ? "border-accent/60 bg-accent/15 text-ink-primary"
                        : isTodayActive
                          ? "border-border bg-surface text-ink-primary hover:border-[#364152] hover:bg-surface-elevated"
                          : "border-transparent text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary",
                      railCollapsed && "justify-center px-0",
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        "h-4 w-4 shrink-0",
                        isActive && "text-accent",
                      )}
                    />
                    {!railCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                  {railCollapsed && (
                    <RailTooltip
                      id={`rail-tooltip-${item.id}`}
                      label={item.label}
                    />
                  )}
                </div>
              );
            })}
          </nav>
        </aside>

        <main
          className={cn(
            "relative min-w-0 flex-1",
            !rightPanelCollapsed && !isMobileInspectorOpen && "max-md:hidden",
          )}
        >
          <motion.div
            key={activeView}
            data-testid="workspace-content-transition"
            data-motion-effective={prefersReducedMotion ? "reduced" : "full"}
            data-transition-ms={prefersReducedMotion || isRapidViewSwitch ? "0" : "120"}
            initial={
              prefersReducedMotion || isRapidViewSwitch ? false : { opacity: 0, y: 6 }
            }
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReducedMotion || isRapidViewSwitch
                ? { duration: 0 }
                : { duration: 0.12, ease: [0.2, 0.8, 0.2, 1] }
            }
            className="h-full min-h-0 w-full"
          >
          {activeView === "roadmap" ? (
            <RoadmapCanvas
              key={viewportPersistence.revision}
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
              isModalOpen={commandPalette.open}
              minimapVisible={minimapVisible}
              isFocusModeActive={focusMode.active}
              viewportPersistence={viewportPersistence}
              onSelectTopic={handleSelectTopic}
              onSelectSubtopic={handleSelectSubtopic}
              onClearSelection={handleClearSelection}
              onToggleExpandTopic={handleToggleExpandTopic}
              onToggleMinimap={handleToggleMinimap}
              onToggleFocusMode={handleToggleFocus}
            />
          ) : activeView === "knowledge" ? (
            <KnowledgeWorkspace
              curriculum={curriculum}
              knowledge={knowledge}
              selectedNoteId={selectedNoteId}
              onSelectNoteId={setSelectedNoteId}
              concealedQuestionIds={concealedQuestionIds}
              attempts={canonicalAttempts}
              onPracticePattern={(questionIds) => {
                const target = questionIds
                  .filter((id) => !concealedQuestionIds.has(id))
                  .map((id) => questions.get(id))
                  .find((q): q is PracticeQuestion => q !== undefined);
                if (target) {
                  handleSelectSubtopic(
                    target.topicId,
                    target.subtopicId,
                    undefined,
                    target.id,
                    "today",
                  );
                } else {
                  setActiveView("problems");
                }
              }}
              onOpenQuestion={(question) =>
                handleSelectSubtopic(
                  question.topicId,
                  question.subtopicId,
                  undefined,
                  question.id,
                  "today",
                )
              }
            />
          ) : activeView === "mistakes" ? (
            <MistakeJournalWorkspace
              attempts={canonicalAttempts}
              questionsById={questions}
              mistakeStates={knowledge.mistakeStates}
              concealedQuestionIds={concealedQuestionIds}
              isLoading={!attemptPersistence.attemptsHydrated || !knowledge.hydrated}
              error={knowledge.error}
              onRetry={knowledge.retry}
              onToggleUnderstood={(entryId, understood, lessonNote) =>
                void knowledge.toggleMistakeUnderstood(entryId, understood, lessonNote)
              }
              onStartPracticeSession={handleStartMistakePractice}
              onOpenQuestionNote={(question) => void handleOpenQuestionNote(question)}
            />
          ) : activeView === "planner" ? (
            <PlannerWorkspace
              todayKey={todayStudyDayKey}
              nowMs={nowMs}
              curriculum={curriculum}
              studyPath={studyPath}
              learningState={learningState}
              attempts={canonicalAttempts}
              sessions={sessions}
              minutesByDay={minutesByDay}
              forecast={todayForecast}
              studyDayConfig={effectiveLearningSettings.studyDay}
              hasLegacyAttempts={canonicalAttempts.length > 0}
              plannerState={planner.state}
              hydrated={planner.hydrated}
              loadError={planner.loadError}
              saveError={planner.saveError}
              canUndo={planner.canUndo}
              onRetryLoad={planner.retryLoad}
              onRetrySave={planner.retrySave}
              onBeginPreparation={planner.beginPreparation}
              onUpdatePreferences={planner.updatePreferences}
              onMoveTask={planner.moveTask}
              onBulkMoveTasks={planner.bulkMoveTasks}
              onMoveDayTasks={planner.moveDayTasks}
              onTogglePin={planner.togglePin}
              onMoveUnfinishedForward={planner.moveUnfinishedForward}
              onRestoreGeneratedPlan={planner.restoreGeneratedPlan}
              onSetDayOverride={planner.setDayOverride}
              onClearDayOverride={planner.clearDayOverride}
              onUpdateWeekdayMinutes={planner.updateWeekdayMinutes}
              onUpdateBudget={planner.updateBudget}
              onPauseCycle={planner.pauseCycle}
              onResumeCycle={planner.resumeCycle}
              onExtendCycle={planner.extendCycle}
              onCompleteCycle={planner.completeCycle}
              onSetMilestoneDate={planner.setMilestoneDate}
              onToggleTaskStatus={planner.toggleTaskStatus}
              onToggleExtraWork={planner.toggleExtraWork}
              onApplyRecoveryOption={planner.applyRecoveryOption}
              onUndo={planner.undo}
            />
          ) : activeView === "mocks" ? (
            <MocksWorkspace
              todayKey={todayStudyDayKey}
              plannerState={planner.state}
              hydrated={planner.hydrated}
              loadError={planner.loadError}
              saveError={planner.saveError}
              onRetryLoad={planner.retryLoad}
              onRetrySave={planner.retrySave}
              onOpenPlanner={() => setActiveView("planner")}
              onUpdateMockDuration={planner.updateMockDuration}
              onUpdateMockPausePolicy={cloudLanding === undefined ? planner.updateMockPausePolicy : undefined}
              onMoveMockSlot={planner.moveMockSlot}
              onToggleMockPin={planner.toggleMockPin}
              onToggleMockComplete={planner.toggleMockComplete}
              onReconcileMocks={planner.reconcileMocks}
              onRegenerateMocks={planner.regenerateMocks}
              hasActiveSolveSession={Boolean(active)}
              onStartMock={(slotId) =>
                planner.startMock(slotId, {
                  syncBeforeStart: cloudLanding !== undefined ? syncBeforeMock : undefined,
                  hasActiveSolveSession: Boolean(active),
                })
              }
              onStartOrResumeAssessment={(slotId) =>
                planner.startOrResumeMockAssessment(slotId)
              }
              onUpdateAssessmentQuestion={(slotId, itemId, patch) =>
                planner.updateMockAssessmentQuestion(slotId, itemId, patch)
              }
              onUpdateAssessmentPairNote={(slotId, note) =>
                planner.updateMockAssessmentPairNote(slotId, note)
              }
              onSaveAssessment={(slotId) =>
                planner.saveMockAssessment(slotId, effectiveLearningSettings)
              }
            />
          ) : activeView === "analytics" ? (
            <AnalyticsWorkspace
              activity={activity}
              finish={todayForecast?.projectedFinishDate}
              onForecast={() => setActiveView("planner")}
              onPractice={() => setActiveView("problems")}
              sessions={sessions}
              curriculum={curriculum}
              archivedQuestions={effective.archivedQuestions}
              questionMetadataById={effective.questionMetadataById}
              attempts={canonicalAttempts}
              overrides={learningPersistence.overrides}
              settings={effectiveLearningSettings}
              plannerState={planner.state}
              nowMs={nowMs}
              isLoading={!attemptPersistence.attemptsHydrated || !learningPersistence.hydrated}
              error={
                learningPersistence.error ??
                (attemptPersistence.storageStatus === "write-failed"
                  ? "Some attempt edits or deletions are unsaved. Retry to persist."
                  : null)
              }
              onRetry={() => {
                if (learningPersistence.error) learningPersistence.retry();
                if (attemptPersistence.storageStatus === "write-failed") {
                  attemptPersistence.retryAllFailed();
                }
              }}
              onUpdateAttempt={handleUpdateAttempt}
              onDeleteAttempt={handleDeleteAttempt}
              onRestoreAttempt={handleRestoreAttempt}
              onOpenQuestion={(question) =>
                handleSelectSubtopic(
                  question.topicId,
                  question.subtopicId,
                  undefined,
                  question.id,
                  "today",
                )
              }
              onOpenMocks={() => setActiveView("mocks")}
              onOpenRevision={() => setActiveView("revision")}
            />
          ) : activeView === "revision" ? (
            <RevisionWorkspace
              curriculum={curriculum}
              progress={curriculumProgress}
              learning={learningState}
              settings={effectiveLearningSettings}
              attempts={canonicalAttempts}
              isLoading={!attemptPersistence.attemptsHydrated || !learningPersistence.hydrated}
              loadFailed={
                attemptPersistence.storageStatus === "read-failed" ||
                (Boolean(learningPersistence.error) &&
                  learningPersistence.error!.toLowerCase().includes("load"))
              }
              saveFailed={
                attemptPersistence.storageStatus === "write-failed" ||
                (Boolean(learningPersistence.error) &&
                  learningPersistence.error!.toLowerCase().includes("save"))
              }
              isOffline={!offlineStatus.online}
              hasSavedCopy={
                attemptPersistence.attemptsHydrated &&
                attemptPersistence.storageStatus !== "read-failed"
              }
              lastRefreshedAt={lastRevisionRefreshAt}
              error={
                learningPersistence.error ??
                (attemptPersistence.storageStatus === "read-failed"
                  ? "Could not load your saved attempt history."
                  : attemptPersistence.storageStatus === "write-failed"
                    ? "Some attempt edits or deletions are unsaved. Retry to persist."
                    : null)
              }
              onRetry={() => {
                if (learningPersistence.error) learningPersistence.retry();
                if (attemptPersistence.storageStatus === "read-failed") {
                  attemptPersistence.retryLoad();
                }
                if (attemptPersistence.storageStatus === "write-failed") {
                  attemptPersistence.retryAllFailed();
                }
              }}
              onReconnect={() => {
                attemptPersistence.retryLoad();
                learningPersistence.retry();
                if (typeof navigator !== "undefined" && navigator.onLine) {
                  setLastRevisionRefreshAt(new Date().toISOString());
                }
              }}
              onReturnToToday={() => {
                setActiveView("roadmap");
                if (rightPanelCollapsed) {
                  setRightPanelCollapsed(false);
                }
              }}
              onSaveSettings={learningPersistence.saveSettings}
              onSaveOverride={learningPersistence.saveOverride}
              onClearOverride={learningPersistence.clearOverride}
              onUpdateAttempt={handleUpdateAttempt}
              onDeleteAttempt={handleDeleteAttempt}
              onRestoreAttempt={handleRestoreAttempt}
              onStartRevisionSession={handleStartRevisionSession}
              mockReviewItems={planner.state.mockReviewItems ?? []}
              onRecordMockReview={(reviewItemId, outcome, note) =>
                planner.recordMockFollowUpReview(reviewItemId, outcome, note)
              }
              onOpenQuestion={(question) =>
                handleSelectSubtopic(
                  question.topicId,
                  question.subtopicId,
                  undefined,
                  question.id,
                  "today",
                )
              }
            />
          ) : activeView === "collections" ? (
            <CollectionsWorkspace
              curriculum={curriculum}
              collections={collectionsState.state.collections}
              learningState={learningState}
              attempts={canonicalAttempts}
              settings={effectiveLearningSettings}
              hydrated={collectionsState.hydrated}
              loadError={collectionsState.loadError}
              onRetryLoad={collectionsState.retryLoad}
              onCreateCollection={collectionsState.createCollection}
              onUpdateCollection={collectionsState.updateCollection}
              onDeleteCollection={collectionsState.deleteCollection}
              onAddQuestion={collectionsState.addQuestionToCollection}
              onRemoveQuestion={collectionsState.removeQuestionFromCollection}
              onReorderQuestion={collectionsState.reorderQuestionInCollection}
              onImportCollection={collectionsState.importCollection}
              onStartSession={startCustomSession}
              onOpenQuestionDetail={(qId) => {
                setDetailReturnView("collections");
                setDetailQuestionId(qId);
                setActiveView("problem-detail");
              }}
            />
          ) : activeView === "editor" ? (
            <CurriculumEditorWorkspace
              baseCurriculum={baseCurriculum}
              baseEdges={basePrerequisiteEdges}
              overlay={curriculumOverlay.state}
              archivedQuestions={effective.archivedQuestions}
              attemptCountByQuestion={
                new Map(
                  Array.from(effective.allQuestionsById.keys()).map((qId) => [
                    qId,
                    canonicalAttempts.filter((a) => a.questionId === qId && !a.deletedAt).length,
                  ]),
                )
              }
              dailyNewSolvingMinutes={
                planner.state.activeCycle?.budget.newSolvingMinutes ??
                planner.state.preferences.budget.newSolvingMinutes
              }
              hydrated={curriculumOverlay.hydrated}
              loadError={curriculumOverlay.loadError}
              saveError={curriculumOverlay.saveError}
              onRetryLoad={curriculumOverlay.retryLoad}
              onRetrySave={curriculumOverlay.retrySave}
              onSaveOverlay={curriculumOverlay.saveOverlay}
              onRestoreDefaults={curriculumOverlay.restoreDefaults}
              onRestoreQuestion={curriculumOverlay.restoreQuestion}
              onOpenQuestionDetail={(qId) => {
                setDetailReturnView("editor");
                setDetailQuestionId(qId);
                setActiveView("problem-detail");
              }}
            />
          ) : activeView === "settings" ? (
            <DataBackupWorkspace
              offlineStatus={offlineStatus}
              onDataReplaced={() => {
                window.location.reload();
              }}
              onWorkspaceReset={() => {
                resetView();
              }}
            />
          ) : activeView === "problem-detail" && detailQuestionId && effective.allQuestionsById.has(detailQuestionId) ? (
            <ProblemDetailView
              question={effective.allQuestionsById.get(detailQuestionId)!}
              metadata={effective.questionMetadataById.get(detailQuestionId)}
              curriculum={curriculum}
              learningState={learningState.byQuestion.get(detailQuestionId)}
              settings={effectiveLearningSettings}
              attempts={canonicalAttempts}
              notes={knowledge.notes}
              onBack={() => setActiveView(detailReturnView)}
              onPractice={(qId, blind) => startCustomSession([qId], blind)}
              onUpdateMetadata={curriculumOverlay.updateQuestion}
              onArchive={curriculumOverlay.archiveQuestion}
              onRestore={curriculumOverlay.restoreQuestion}
              onOpenNote={(noteId) => {
                setSelectedNoteId(noteId);
                setActiveView("knowledge");
              }}
              onCreateNote={(q) => void handleOpenQuestionNote(q)}
              onOpenRelatedQuestion={(qId) => setDetailQuestionId(qId)}
              saveError={curriculumOverlay.saveError}
              onRetrySave={curriculumOverlay.retrySave}
            />
          ) : (
            <PracticeCurriculumView
              curriculum={curriculum}
              progress={curriculumProgress}
              attemptsHydrated={attemptPersistence.attemptsHydrated}
              topicById={topicById}
              selectedTopicId={selectedTopicId}
              selectedSubtopicId={selectedSubtopicId}
              selectedQuestionId={selectedQuestionId}
              problemsView={problemsViewPersistence}
              onSelectTopic={handleSelectTopic}
              onSelectSubtopic={handleSelectSubtopic}
              onOpenQuestionDrawer={handleOpenProblemFromAllProblems}
            />
          )}
          </motion.div>
        </main>

        {!focusMode.active && !rightPanelCollapsed && (
          <div
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label="Resize right panel"
            aria-valuemin={MIN_RIGHT_PANEL_WIDTH}
            aria-valuemax={MAX_RIGHT_PANEL_WIDTH}
            aria-valuenow={rightPanelWidth}
            aria-valuetext={`${rightPanelWidth} pixels`}
            data-testid="right-panel-resize-handle"
            data-resizing={isResizingRightPanel ? "true" : "false"}
            title="Drag or use Left/Right arrows to resize right panel (320–480px). Double-click to reset."
            onPointerDown={handleRightPanelResizePointerDown}
            onPointerMove={handleRightPanelResizePointerMove}
            onPointerUp={handleRightPanelResizePointerEnd}
            onPointerCancel={handleRightPanelResizePointerEnd}
            onKeyDown={handleRightPanelResizeKeyDown}
            onDoubleClick={handleRightPanelResizeDoubleClick}
            className="group relative z-30 -ml-1 hidden w-2 shrink-0 cursor-col-resize touch-none select-none items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ink-primary md:flex"
          >
            <span
              aria-hidden="true"
              className={cn(
                "h-full w-0.5 transition-colors duration-[180ms] ease-out motion-reduce:transition-none",
                isResizingRightPanel
                  ? "bg-accent"
                  : "bg-transparent group-hover:bg-accent/70 group-focus-visible:bg-accent",
              )}
            />
          </div>
        )}

        <aside
          hidden={focusMode.active}
          data-testid="context-panel-aside"
          data-collapsed={rightPanelCollapsed ? "true" : "false"}
          data-panel-width={rightPanelWidth}
          data-resizing={isResizingRightPanel ? "true" : "false"}
          aria-label="Context panel"
          style={{ width: rightPanelCollapsed ? 56 : rightPanelWidth }}
          className={cn(
            "shrink-0 overflow-hidden border-l border-border bg-sidebar",
            !rightPanelCollapsed && !isMobileInspectorOpen && "max-md:w-full! max-md:border-l-0",
            isMobileInspectorOpen && "max-md:hidden",
            !isResizingRightPanel &&
              "transition-[width] duration-200 ease-out motion-reduce:transition-none",
          )}
        >
          {rightPanelCollapsed ? (
            <div
              data-testid="collapsed-right-panel"
              className="flex h-full flex-col items-center py-2"
            >
              <div className="mb-2 w-full border-b border-border px-2 pb-2">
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
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-control text-ink-secondary transition-[background-color,color,transform] duration-[180ms] ease-out hover:bg-surface-elevated hover:text-ink-primary active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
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
          ) : isMobileInspectorOpen ? null : (
            <motion.div
              key={selectedSubtopicDrawer || selectedTopic ? "inspector" : "today"}
              data-motion-effective={prefersReducedMotion ? "reduced" : "full"}
              initial={
                selectedSubtopicDrawer || selectedTopic
                  ? { opacity: 0, x: prefersReducedMotion ? 0 : 12 }
                  : { opacity: prefersReducedMotion ? 1 : 0 }
              }
              animate={{ opacity: 1, x: 0 }}
              transition={panelTransition}
              className="h-full"
            >
              {selectedSubtopicDrawer ? (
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
                  feedbackByQuestion={attemptPersistence.feedbackByQuestion}
                  activeQuestionId={selectedQuestionId}
                  activeQuestionSource={selectedQuestionSource}
                  activeQuestionRequestId={questionFocusRequestId}
                  nextTodayItem={todayQueue.next}
                  isCommandPaletteOpen={commandPalette.open}
                  isFocusModeActive={focusMode.active}
                  returnLabel={subtopicReturnLabel}
                  onPractice={practice}
                  onOpenDetail={(qId) => {
                    const scrollContainer = document.querySelector<HTMLElement>(
                      '[data-testid="problems-scroll-container"]',
                    );
                    if (activeView === "problems" && scrollContainer) {
                      problemsReturnScrollTopRef.current = scrollContainer.scrollTop;
                    }
                    setDetailReturnView(activeView);
                    setDetailQuestionId(qId);
                    setActiveView("problem-detail");
                  }}
                  onRecordAttempt={(question, outcome) => {
                    if (active?.queue[0] === question.id) controller.send({ type: "record", outcome });
                    else attemptPersistence.recordAttempt(question, outcome);
                  }}
                  onRetryAttempt={attemptPersistence.retryAttempt}
                  onUndoAttempt={attemptPersistence.undoAttempt}
                  onAdvanceToTodayItem={handleAdvanceToTodayItem}
                  onCollapsePanel={() => commitRightPanelCollapsed(true)}
                  onClose={handleCloseContextPanel}
                />
              ) : selectedTopic ? (
                <TopicDetailPanel
                  topic={selectedTopic}
                  prerequisiteTopics={selectedPrerequisiteTopics}
                  topicById={topicById}
                  progress={curriculumProgress}
                  pendingFocusTarget={pendingTopicPanelFocusTarget}
                  onFocusTargetRestored={handleFocusSubtopicTriggerRestored}
                  onSelectSubtopic={handleSelectSubtopic}
                  onCollapsePanel={() => commitRightPanelCollapsed(true)}
                  onClose={handleCloseContextPanel}
                />
              ) : (
                <TodayPanel
                  sessionControls={<TodayControls model={workspace} />}
                  plannerSection={
                    planner.hydrated ? (
                      planner.state.activeCycle && todayPlannerSummary ? (
                        <TodayPlannerPreview
                          streak={activity?.streak ?? 0}
                          cycle={planner.state.activeCycle}
                          daySummary={todayPlannerSummary}
                          forecast={todayForecast}
                          onOpenPlanner={() => setActiveView("planner")}
                          onToggleExtraWork={planner.toggleExtraWork}
                        />
                      ) : !planner.state.onboardingDismissed ? (
                        <OnboardingCard
                          todayKey={todayStudyDayKey}
                          preferences={planner.state.preferences}
                          studyPath={studyPath}
                          hasLegacyAttempts={canonicalAttempts.length > 0}
                          onBeginPreparation={planner.beginPreparation}
                          onDismiss={planner.dismissOnboarding}
                        />
                      ) : null
                    ) : null
                  }
                  queue={todayQueue}
                  workspaceModel={todayWorkspaceModel}
                  topicById={topicById}
                  isLoading={!attemptPersistence.attemptsHydrated}
                  pendingFocusTarget={pendingTodayFocusTarget}
                  isCommandPaletteOpen={commandPalette.open}
                  isFocusModeActive={focusMode.active}
                  onFocusTargetRestored={handleTodayFocusTargetRestored}
                  onStartSession={() => workspace.show("Today")}
                  onOpenRevision={() => setActiveView("revision")}
                  onOpenKnowledge={() => setActiveView("knowledge")}
                  onOpenPlanner={() => setActiveView("planner")}
                  onOpenQueueItem={handleOpenTodayQueueItem}
                  onOpenAllProblems={() => {
                    setFocusMode(INITIAL_FOCUS_MODE_STATE);
                    setActiveView("problems");
                  }}
                  onOpenRoadmap={() => {
                    setActiveView("roadmap");
                  }}
                  onCollapsePanel={() => commitRightPanelCollapsed(true)}
                />
              )}
            </motion.div>
          )}
        </aside>
      </div>

      {isMobileInspectorOpen && (
        <div
          data-testid="mobile-inspector-backdrop"
          className="fixed inset-0 z-40 flex items-end bg-canvas/70 backdrop-blur-[2px] md:hidden"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              handleCloseContextPanel();
            }
          }}
        >
          <motion.div
            ref={mobileInspectorSheetRef}
            role="dialog"
            aria-modal="true"
            aria-label={
              selectedSubtopicDrawer
                ? `${selectedSubtopicDrawer.subtopic.title} question drawer`
                : selectedTopic
                  ? `${selectedTopic.title} curriculum details`
                  : "Record inspector"
            }
            data-testid="mobile-inspector-sheet"
            data-motion-effective={prefersReducedMotion ? "reduced" : "full"}
            initial={{ opacity: prefersReducedMotion ? 1 : 0, y: prefersReducedMotion ? 0 : 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={panelTransition}
            onKeyDown={(event) =>
              handleModalFocusTrapKeyDown(event, mobileInspectorSheetRef.current)
            }
            className="flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-border bg-sidebar pb-[env(safe-area-inset-bottom)] shadow-[0_-16px_40px_rgba(0,0,0,0.5)]"
          >
            <div className="flex shrink-0 justify-center pt-2 pb-1" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-border" />
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {selectedSubtopicDrawer ? (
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
                  feedbackByQuestion={attemptPersistence.feedbackByQuestion}
                  activeQuestionId={selectedQuestionId}
                  activeQuestionSource={selectedQuestionSource}
                  activeQuestionRequestId={questionFocusRequestId}
                  nextTodayItem={todayQueue.next}
                  isCommandPaletteOpen={commandPalette.open}
                  isFocusModeActive={focusMode.active}
                  returnLabel={subtopicReturnLabel}
                  onPractice={practice}
                  onOpenDetail={(qId) => {
                    const scrollContainer = document.querySelector<HTMLElement>(
                      '[data-testid="problems-scroll-container"]',
                    );
                    if (activeView === "problems" && scrollContainer) {
                      problemsReturnScrollTopRef.current = scrollContainer.scrollTop;
                    }
                    setDetailReturnView(activeView);
                    setDetailQuestionId(qId);
                    setActiveView("problem-detail");
                  }}
                  onRecordAttempt={(question, outcome) => {
                    if (active?.queue[0] === question.id) controller.send({ type: "record", outcome });
                    else attemptPersistence.recordAttempt(question, outcome);
                  }}
                  onRetryAttempt={attemptPersistence.retryAttempt}
                  onUndoAttempt={attemptPersistence.undoAttempt}
                  onAdvanceToTodayItem={handleAdvanceToTodayItem}
                  onCollapsePanel={() => commitRightPanelCollapsed(true)}
                  onClose={handleCloseContextPanel}
                />
              ) : selectedTopic ? (
                <TopicDetailPanel
                  topic={selectedTopic}
                  prerequisiteTopics={selectedPrerequisiteTopics}
                  topicById={topicById}
                  progress={curriculumProgress}
                  pendingFocusTarget={pendingTopicPanelFocusTarget}
                  onFocusTargetRestored={handleFocusSubtopicTriggerRestored}
                  onSelectSubtopic={handleSelectSubtopic}
                  onCollapsePanel={() => commitRightPanelCollapsed(true)}
                  onClose={handleCloseContextPanel}
                />
              ) : null}
            </div>
          </motion.div>
        </div>
      )}

      {mobileNavOpen && (
        <div
          className={cn(
            "fixed inset-0 z-50 flex bg-canvas/75 backdrop-blur-[2px] lg:hidden",
            isMobileViewport ? "items-end" : "items-stretch",
          )}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeMobileNav(true);
            }
          }}
        >
          <div
            ref={mobileNavDrawerRef}
            id="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            data-testid="mobile-nav-drawer"
            data-nav-presentation={isMobileViewport ? "mobile-sheet" : "tablet-overlay"}
            onKeyDown={(event) =>
              handleModalFocusTrapKeyDown(event, mobileNavDrawerRef.current)
            }
            className={cn(
              "flex flex-col bg-sidebar p-3 shadow-xl",
              isMobileViewport
                ? "max-h-[85dvh] w-full rounded-t-2xl border-t border-border pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-16px_40px_rgba(0,0,0,0.5)]"
                : "h-full w-72 max-w-[85vw] border-r border-border",
            )}
          >
            {isMobileViewport && (
              <div className="mb-2 flex shrink-0 justify-center" aria-hidden="true">
                <span className="h-1 w-10 rounded-full bg-border" />
              </div>
            )}
            <div className="mb-3 flex items-center justify-between border-b border-border pb-2">
              <DepthWordmark size={20} />
              <button
                ref={mobileNavCloseRef}
                type="button"
                aria-label="Close navigation menu"
                onClick={() => closeMobileNav(true)}
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-control text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="flex-1 space-y-1 overflow-y-auto">
              {RAIL_ITEMS.map((item) => {
                const Icon = item.icon;
                const isTodayItem = item.id === "today";
                const isActive = isTodayItem
                  ? !rightPanelCollapsed && panelState.current.kind === "today"
                  : activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => {
                      setMobileNavOpen(false);
                      if (isTodayItem) {
                        handleOpenTodayPanel();
                      } else {
                        setActiveView(item.id);
                      }
                    }}
                    className={cn(
                      "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-control border px-3 text-sm font-medium transition-colors duration-[110ms] ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary motion-reduce:transition-none",
                      isActive
                        ? "border-accent/60 bg-accent/15 text-ink-primary"
                        : "border-transparent text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary",
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className={cn("h-4 w-4 shrink-0", isActive && "text-accent")}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      <SessionWorkspace screen={screen} model={workspace}/>
      <CommandPalette
        open={commandPalette.open}
        focusActive={focusMode.active}
        sessionId={commandPalette.sessionId}
        mode={commandPalette.mode}
        onModeChange={handleCommandPaletteModeChange}
        questions={curriculum.orderedQuestions}
        questionProgressById={curriculumProgress.byQuestion}
        topicById={topicById}
        notes={knowledge.notes}
        concealedQuestionIds={concealedQuestionIds}
        onSelectTopic={(id) => {
          closeCommandPalette(false);
          setFocusMode(INITIAL_FOCUS_MODE_STATE);
          handleSelectTopic(id, { kind: "command-palette-trigger" });
        }}
        onSelectQuestion={handleSelectQuestionFromPalette}
        onSelectNote={(noteId) => {
          closeCommandPalette(false);
          setFocusMode(INITIAL_FOCUS_MODE_STATE);
          setSelectedNoteId(noteId);
          setActiveView("knowledge");
        }}
        onExecuteCommand={handleExecuteCommandFromPalette}
        onClose={() => closeCommandPalette(true)}
      />
    </div>
  );
}
