import { DepthShell } from "@/components/shell/depth-shell";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { PREREQUISITE_EDGES } from "@/lib/curriculum/roadmap-graph";
import { layoutTopicNodes } from "@/lib/roadmap/layout";

export default async function HomePage() {
  const curriculum = loadPracticeCurriculum();
  const arraysTopic = curriculum.topics[0];
  const initialNodes = arraysTopic
    ? await layoutTopicNodes([arraysTopic], arraysTopic.id)
    : [];

  return (
    <DepthShell
      curriculum={curriculum}
      initialNodes={initialNodes}
      prerequisiteEdges={PREREQUISITE_EDGES}
    />
  );
}
