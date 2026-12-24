import { DepthShell } from "@/components/shell/depth-shell";
import { loadArraysTopic } from "@/lib/curriculum/loader";
import { layoutTopicNodes } from "@/lib/roadmap/layout";

export default async function HomePage() {
  const arraysTopic = loadArraysTopic();
  const initialNodes = await layoutTopicNodes([arraysTopic]);

  return <DepthShell initialTopic={arraysTopic} initialNodes={initialNodes} />;
}
