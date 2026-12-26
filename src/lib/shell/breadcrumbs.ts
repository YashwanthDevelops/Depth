import type { TopicDetail } from "@/lib/curriculum/types";
import type { ContextPanel } from "@/lib/shell/context-panel";

export type ShellViewId =
  | "roadmap"
  | "problems"
  | "revision"
  | "knowledge"
  | "mistakes"
  | "planner"
  | "collections"
  | "editor"
  | "problem-detail";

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

export function deriveShellBreadcrumbs({
  activeView,
  panel,
  topicById,
}: DeriveShellBreadcrumbsInput): readonly ShellBreadcrumbItem[] {
  const rootLabel =
    activeView === "roadmap"
      ? "Roadmap"
      : activeView === "revision"
        ? "Revision"
        : activeView === "planner"
          ? "Planner"
          : activeView === "knowledge"
            ? "Knowledge Base"
            : activeView === "mistakes"
              ? "Mistake Journal"
              : activeView === "collections"
                ? "Collections"
                : activeView === "editor"
                  ? "Curriculum Editor"
                  : activeView === "problem-detail"
                    ? "Problem Detail"
                    : "All Problems";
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
