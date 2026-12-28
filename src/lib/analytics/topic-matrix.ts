import type { AnalyticsSnapshot, TopicAnalyticsRow } from "@/lib/analytics/analytics";

export type TopicMatrixMetricId = "coverage" | "independent" | "mastery";
export type TopicMatrixSortKey = "curriculum" | TopicMatrixMetricId | "due";

export interface AlignedSegments {
  filledSegments: number;
  segmentCount: number;
}

export interface TopicMetricCell extends AlignedSegments {
  metricId: TopicMatrixMetricId;
  numerator: number;
  denominator: number;
  percent: number | null;
  unit: "%";
}

export interface ProgressOverviewMetric {
  id: TopicMatrixMetricId;
  label: string;
  shortLabel: string;
  description: string;
  unit: "%";
  numerator: number;
  denominator: number;
  percent: number | null;
}

export interface TopicMatrixRow {
  topicId: string;
  topicNumber: number;
  title: string;
  region: string;
  activeCount: number;
  archivedCount: number;
  secondaryTaggedCount: number;
  dueCount: number;
  weakEventCount: number;
  metrics: Record<TopicMatrixMetricId, TopicMetricCell>;
}

export interface TopicMatrixModel {
  segmentCount: number;
  totalActiveQuestions: number;
  topicCount: number;
  denominatorsReconciled: boolean;
  overview: readonly ProgressOverviewMetric[];
  rows: readonly TopicMatrixRow[];
}

export const DEFAULT_SEGMENT_COUNT = 10;

export function computeAlignedSegments(
  numerator: number,
  denominator: number,
  segmentCount = DEFAULT_SEGMENT_COUNT,
): AlignedSegments {
  const safeCount = Math.max(1, Math.floor(segmentCount));
  if (denominator <= 0 || numerator <= 0) {
    return { filledSegments: 0, segmentCount: safeCount };
  }
  const ratio = Math.min(1, numerator / denominator);
  const rounded = Math.round(ratio * safeCount);
  // Ensure any positive progress (e.g. 1/50) renders at least one filled segment.
  const filledSegments = Math.max(1, Math.min(safeCount, rounded));
  return { filledSegments, segmentCount: safeCount };
}

function buildTopicRow(
  topic: TopicAnalyticsRow,
  segmentCount: number,
): TopicMatrixRow {
  const active = topic.activeCount;
  return {
    topicId: topic.topicId,
    topicNumber: topic.topicNumber,
    title: topic.title,
    region: topic.region,
    activeCount: active,
    archivedCount: topic.archivedCount,
    secondaryTaggedCount: topic.secondaryTaggedCount,
    dueCount: topic.dueCount,
    weakEventCount: topic.weakEventCount,
    metrics: {
      coverage: {
        metricId: "coverage",
        numerator: topic.coveredCount,
        denominator: active,
        percent: topic.coveragePct,
        unit: "%",
        ...computeAlignedSegments(topic.coveredCount, active, segmentCount),
      },
      independent: {
        metricId: "independent",
        numerator: topic.everIndependentCount,
        denominator: active,
        percent: topic.independentPct,
        unit: "%",
        ...computeAlignedSegments(topic.everIndependentCount, active, segmentCount),
      },
      mastery: {
        metricId: "mastery",
        numerator: topic.masteredCount,
        denominator: active,
        percent: topic.masteryPct,
        unit: "%",
        ...computeAlignedSegments(topic.masteredCount, active, segmentCount),
      },
    },
  };
}

export function buildTopicMatrixModel(
  snapshot: AnalyticsSnapshot,
  segmentCount = DEFAULT_SEGMENT_COUNT,
): TopicMatrixModel {
  const safeSegmentCount = Math.max(1, Math.floor(segmentCount));
  const rows = snapshot.byTopic.map((topic) => buildTopicRow(topic, safeSegmentCount));
  const totalActiveQuestions = rows.reduce((sum, row) => sum + row.activeCount, 0);

  const rowDenominatorsValid = rows.every(
    (row) =>
      row.metrics.coverage.denominator === row.activeCount &&
      row.metrics.independent.denominator === row.activeCount &&
      row.metrics.mastery.denominator === row.activeCount,
  );
  const scopeMatches =
    snapshot.topicScopeId === "all"
      ? totalActiveQuestions === snapshot.overall.activeCount
      : rows.some(
          (row) =>
            row.topicId === snapshot.topicScopeId &&
            row.activeCount === snapshot.overall.activeCount,
        );

  const overview: ProgressOverviewMetric[] = [
    {
      id: "coverage",
      label: "Unique coverage",
      shortLabel: "Coverage",
      description: "Active questions attempted at least once in scope.",
      unit: "%",
      numerator: snapshot.overall.coveredCount,
      denominator: snapshot.overall.activeCount,
      percent: snapshot.overall.coveragePct,
    },
    {
      id: "independent",
      label: "Ever independent",
      shortLabel: "Independent",
      description: "Full solves completed unaided at least once.",
      unit: "%",
      numerator: snapshot.overall.everIndependentCount,
      denominator: snapshot.overall.activeCount,
      percent: snapshot.overall.independentPct,
    },
    {
      id: "mastery",
      label: "Current mastery",
      shortLabel: "Mastery",
      description: "Active questions currently in mastered state.",
      unit: "%",
      numerator: snapshot.overall.masteredCount,
      denominator: snapshot.overall.activeCount,
      percent: snapshot.overall.masteryPct,
    },
  ];

  return {
    segmentCount: safeSegmentCount,
    totalActiveQuestions,
    topicCount: rows.length,
    denominatorsReconciled: rowDenominatorsValid && scopeMatches,
    overview,
    rows,
  };
}

export function sortTopicMatrixRows(
  rows: readonly TopicMatrixRow[],
  sortKey: TopicMatrixSortKey,
): TopicMatrixRow[] {
  const copy = [...rows];
  if (sortKey === "curriculum") {
    return copy.sort((a, b) => a.topicNumber - b.topicNumber);
  }
  if (sortKey === "due") {
    return copy.sort(
      (a, b) => b.dueCount - a.dueCount || a.topicNumber - b.topicNumber,
    );
  }
  return copy.sort((a, b) => {
    const pctA = a.metrics[sortKey].percent ?? -1;
    const pctB = b.metrics[sortKey].percent ?? -1;
    if (pctB !== pctA) return pctB - pctA;
    const numDiff = b.metrics[sortKey].numerator - a.metrics[sortKey].numerator;
    if (numDiff !== 0) return numDiff;
    return a.topicNumber - b.topicNumber;
  });
}
