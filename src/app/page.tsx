import { DepthShell } from "@/components/shell/depth-shell";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { PREREQUISITE_EDGES } from "@/lib/curriculum/roadmap-graph";
import { buildStudyPath } from "@/lib/curriculum/study-path";
import {
  layoutDependencyRoadmap,
  layoutStudyPathRoadmap,
} from "@/lib/roadmap/layout";

export default async function HomePage() {
  const curriculum = loadPracticeCurriculum();
  const studyPath = buildStudyPath(curriculum);

  const dependencyLayout = await layoutDependencyRoadmap(
    curriculum.topics,
    PREREQUISITE_EDGES,
  );
  const studyPathLayout = layoutStudyPathRoadmap(
    studyPath,
    undefined,
    curriculum.topics,
  );

  return (
    <DepthShell
      curriculum={curriculum}
      studyPath={studyPath}
      dependencyLayout={dependencyLayout}
      studyPathLayout={studyPathLayout}
      prerequisiteEdges={PREREQUISITE_EDGES}
    />
  );
}
