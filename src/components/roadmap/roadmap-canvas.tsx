"use client";

import { useMemo } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  type NodeMouseHandler,
  type NodeTypes,
} from "@xyflow/react";
import type { TopicFlowNode } from "@/lib/roadmap/layout";
import { TopicNode } from "./topic-node";

interface RoadmapCanvasProps {
  initialNodes: TopicFlowNode[];
  selectedTopicId: string | null;
  onSelectTopic: (topicId: string | null) => void;
}

const nodeTypes: NodeTypes = {
  topic: TopicNode,
};

export function RoadmapCanvas({
  initialNodes,
  selectedTopicId,
  onSelectTopic,
}: RoadmapCanvasProps) {
  const nodes = useMemo(
    () =>
      initialNodes.map((node) => ({
        ...node,
        selected: node.id === selectedTopicId,
      })),
    [initialNodes, selectedTopicId],
  );

  const handleNodeClick: NodeMouseHandler<TopicFlowNode> = (_event, node) => {
    onSelectTopic(node.id);
  };

  return (
    <div
      data-testid="roadmap-canvas"
      className="relative h-full w-full bg-[#080808]"
      aria-label="Curriculum roadmap canvas"
    >
      <ReactFlow
        nodes={nodes}
        edges={[]}
        nodeTypes={nodeTypes}
        onNodeClick={handleNodeClick}
        onPaneClick={() => onSelectTopic(null)}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        fitView
        fitViewOptions={{ padding: 0.45, maxZoom: 1.15 }}
        minZoom={0.4}
        maxZoom={1.6}
        colorMode="dark"
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.25}
          color="#242424"
        />
        <Controls showInteractive={false} position="bottom-left" />
      </ReactFlow>
    </div>
  );
}
