import { describe, expect, it } from "vitest";
import type { TopicDetail } from "@/lib/curriculum/types";
import { deriveShellBreadcrumbs } from "@/lib/shell/breadcrumbs";

const ARRAYS_TOPIC: TopicDetail = {
  id: "topic-1",
  number: 1,
  title: "Arrays",
  region: "Foundations",
  questionCount: 12,
  priorReviewCount: 5,
  subtopics: [
    {
      id: "topic-1-running-state",
      topicId: "topic-1",
      order: 1,
      title: "Running state",
      questions: [],
    },
  ],
};

const TOPIC_BY_ID = new Map<string, TopicDetail>([[ARRAYS_TOPIC.id, ARRAYS_TOPIC]]);

describe("deriveShellBreadcrumbs", () => {
  it("returns only the current root view when Today is active", () => {
    expect(
      deriveShellBreadcrumbs({
        activeView: "roadmap",
        panel: { kind: "today" },
        topicById: TOPIC_BY_ID,
      }),
    ).toEqual([
      {
        id: "root",
        label: "Roadmap",
        action: null,
        current: true,
      },
    ]);

    expect(
      deriveShellBreadcrumbs({
        activeView: "problems",
        panel: { kind: "today" },
        topicById: TOPIC_BY_ID,
      }),
    ).toEqual([
      {
        id: "root",
        label: "All Problems",
        action: null,
        current: true,
      },
    ]);
  });

  it("makes the root view clickable when a topic is selected", () => {
    expect(
      deriveShellBreadcrumbs({
        activeView: "roadmap",
        panel: { kind: "topic", topicId: "topic-1" },
        topicById: TOPIC_BY_ID,
      }),
    ).toEqual([
      {
        id: "root",
        label: "Roadmap",
        action: { kind: "clear-selection" },
        current: false,
      },
      {
        id: "topic-topic-1",
        label: "Arrays",
        action: null,
        current: true,
      },
    ]);
  });

  it("makes both the root view and parent topic clickable when a subtopic drawer is open", () => {
    expect(
      deriveShellBreadcrumbs({
        activeView: "problems",
        panel: {
          kind: "subtopic",
          topicId: "topic-1",
          subtopicId: "topic-1-running-state",
        },
        topicById: TOPIC_BY_ID,
      }),
    ).toEqual([
      {
        id: "root",
        label: "All Problems",
        action: { kind: "clear-selection" },
        current: false,
      },
      {
        id: "topic-topic-1",
        label: "Arrays",
        action: { kind: "select-topic", topicId: "topic-1" },
        current: false,
      },
      {
        id: "subtopic-topic-1-running-state",
        label: "Running state",
        action: null,
        current: true,
      },
    ]);
  });

  it("falls back to the root breadcrumb if a topic or subtopic cannot be resolved", () => {
    expect(
      deriveShellBreadcrumbs({
        activeView: "roadmap",
        panel: { kind: "topic", topicId: "missing-topic" },
        topicById: TOPIC_BY_ID,
      }),
    ).toEqual([
      {
        id: "root",
        label: "Roadmap",
        action: null,
        current: true,
      },
    ]);

    expect(
      deriveShellBreadcrumbs({
        activeView: "roadmap",
        panel: {
          kind: "subtopic",
          topicId: "topic-1",
          subtopicId: "missing-subtopic",
        },
        topicById: TOPIC_BY_ID,
      }),
    ).toEqual([
      {
        id: "root",
        label: "Roadmap",
        action: { kind: "clear-selection" },
        current: false,
      },
      {
        id: "topic-topic-1",
        label: "Arrays",
        action: null,
        current: true,
      },
    ]);
  });
});
