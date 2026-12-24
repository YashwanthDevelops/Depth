import { DepthShell } from "@/components/shell/depth-shell";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { PREREQUISITE_EDGES } from "@/lib/curriculum/roadmap-graph";
import {
  buildStudyPath,
  getNextRecommendedStudyTarget,
} from "@/lib/curriculum/study-path";
import {
  layoutDependencyRoadmap,
  layoutStudyPathRoadmap,
} from "@/lib/roadmap/layout";

export default async function HomePage() {
  const curriculum = loadPracticeCurriculum();
  const studyPath = buildStudyPath(curriculum);
  const recommendedTarget = getNextRecommendedStudyTarget(studyPath);

  const dependencyRoadmap = await layoutDependencyRoadmap(
    curriculum.topics,
    PREREQUISITE_EDGES,
    recommendedTarget?.topicId,
  );
  const studyPathRoadmap = layoutStudyPathRoadmap(
    studyPath,
    recommendedTarget?.stepId,
  );

  return (
    <DepthShell
      curriculum={curriculum}
      dependencyNodes={dependencyRoadmap.nodes}
      dependencyEdges={dependencyRoadmap.edges}
      studyPathNodes={studyPathRoadmap.nodes}
      studyPathEdges={studyPathRoadmap.edges}
      prerequisiteEdges={PREREQUISITE_EDGES}
      studyPathEdgesModel={studyPath.edges}
      recommendedTopicId={recommendedTarget?.topicId ?? null}
    />
  );
}
