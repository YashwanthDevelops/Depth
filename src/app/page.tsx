import { DepthShell } from "@/components/shell/depth-shell";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { PREREQUISITE_EDGES } from "@/lib/curriculum/roadmap-graph";
import { layoutDependencyRoadmap } from "@/lib/roadmap/layout";

export default async function HomePage() {
  const curriculum = loadPracticeCurriculum();
  const recommendedTopicId = curriculum.topics[0]?.id;
  const roadmap = await layoutDependencyRoadmap(
    curriculum.topics,
    PREREQUISITE_EDGES,
    recommendedTopicId,
  );

  return (
    <DepthShell
      curriculum={curriculum}
      initialNodes={roadmap.nodes}
      initialEdges={roadmap.edges}
      prerequisiteEdges={PREREQUISITE_EDGES}
    />
  );
}
