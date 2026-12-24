import { DepthShell } from "@/components/shell/depth-shell";
import { loadArraysTopic } from "@/lib/curriculum/loader";
import { PREREQUISITE_EDGES } from "@/lib/curriculum/roadmap-graph";
import { layoutTopicNodes } from "@/lib/roadmap/layout";

export default async function HomePage() {
  const arraysTopic = loadArraysTopic();
  const initialNodes = await layoutTopicNodes([arraysTopic], arraysTopic.id);

  return (
    <DepthShell
      initialNodes={initialNodes}
      prerequisiteEdges={PREREQUISITE_EDGES}
    />
  );
}
