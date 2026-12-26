import type { TopicDetail } from "@/lib/curriculum/types";
import type { ContextPanel } from "@/lib/shell/context-panel";

export type ShellViewId =
  | "roadmap"
  | "problems"
  | "revision"
  | "mocks"
  | "analytics"
  | "knowledge"
  | "mistakes"
  | "planner"
  | "collections"
  | "editor"
  | "problem-detail"
  | "settings";

export type ShellBreadcrumbAction =
  | { kind: "clear-selection" }
  | { kind: "select-topic"; topicId: string };

export interface ShellBreadcrumbItem {
  id: string;
  label: string;
  action: ShellBreadcrumbAction | null;
  current: boolean;
}

export interface DeriveShellBreadcrumbsInput {
  activeView: ShellViewId;
  panel: ContextPanel;
  topicById: ReadonlyMap<string, TopicDetail>;
}

const VIEW_LABELS: Record<ShellViewId, string> = {
  roadmap: "Roadmap",
  problems: "All Problems",
  revision: "Revision",
  mocks: "Mocks",
  analytics: "Analytics",
  knowledge: "Knowledge Base",
  mistakes: "Mistake Journal",
  planner: "Planner",
  collections: "Collections",
  editor: "Curriculum Editor",
  "problem-detail": "Problem Detail",
  settings: "Data & Backups",
};

export function deriveShellBreadcrumbs({
  activeView,
  panel,
  topicById,
}: DeriveShellBreadcrumbsInput): readonly ShellBreadcrumbItem[] {
  const rootLabel = VIEW_LABELS[activeView];
  const topic = panel.kind === "today" ? null : (topicById.get(panel.topicId) ?? null);

  if (!topic) {
    return [{ id: "root", label: rootLabel, action: null, current: true }];
  }

  const subtopic =
    panel.kind === "subtopic"
      ? (topic.subtopics.find((candidate) => candidate.id === panel.subtopicId) ?? null)
      : null;

  if (!subtopic) {
    return [
      {
        id: "root",
        label: rootLabel,
        action: { kind: "clear-selection" },
        current: false,
      },
      {
        id: `topic-${topic.id}`,
        label: topic.title,
        action: null,
        current: true,
      },
    ];
  }

  return [
    {
      id: "root",
      label: rootLabel,
      action: { kind: "clear-selection" },
      current: false,
    },
    {
      id: `topic-${topic.id}`,
      label: topic.title,
      action: { kind: "select-topic", topicId: topic.id },
      current: false,
    },
    {
      id: `subtopic-${subtopic.id}`,
      label: subtopic.title,
      action: null,
      current: true,
    },
  ];
}
