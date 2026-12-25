import type { TopicDetail } from "@/lib/curriculum/types";
import type { ContextPanel } from "@/lib/shell/context-panel";

export type ShellViewId = "roadmap" | "problems";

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
  const rootLabel = activeView === "roadmap" ? "Roadmap" : "All Problems";

  if (panel.kind === "today") {
    return [{ id: "root", label: rootLabel, action: null, current: true }];
  }

  const topic = topicById.get(panel.topicId);
  if (!topic) {
    return [{ id: "root", label: rootLabel, action: null, current: true }];
  }

  if (panel.kind === "topic") {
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

  const subtopic = topic.subtopics.find(
    (candidate) => candidate.id === panel.subtopicId,
  );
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
