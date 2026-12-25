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

  const dependencyLayout = await layoutDependencyRoadmap(
    curriculum.topics,
    PREREQUISITE_EDGES,
    recommendedTarget?.topicId,
  );
  const studyPathLayout = layoutStudyPathRoadmap(
    studyPath,
    recommendedTarget?.stepId,
    curriculum.topics,
  );

  return (
    <DepthShell
      curriculum={curriculum}
      studyPath={studyPath}
      dependencyLayout={dependencyLayout}
      studyPathLayout={studyPathLayout}
      prerequisiteEdges={PREREQUISITE_EDGES}
      recommendedTopicId={recommendedTarget?.topicId ?? null}
      recommendedStepId={recommendedTarget?.stepId ?? null}
    />
  );
}
