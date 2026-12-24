"use client";

import { useCallback, useMemo } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  type NodeMouseHandler,
  type NodeTypes,
  type OnNodesChange,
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

  const handleNodesChange: OnNodesChange<TopicFlowNode> = useCallback(
    (changes) => {
      for (const change of changes) {
        if (change.type === "select") {
          onSelectTopic(change.selected ? change.id : null);
        }
      }
    },
    [onSelectTopic],
  );

  const handleNodeClick: NodeMouseHandler<TopicFlowNode> = useCallback(
    (_event, node) => {
      onSelectTopic(node.id);
    },
    [onSelectTopic],
  );

  return (
    <div
      data-testid="roadmap-canvas"
      className="relative h-full w-full bg-canvas"
      aria-label="Curriculum roadmap canvas"
    >
      <ReactFlow
        nodes={nodes}
        edges={[]}
        nodeTypes={nodeTypes}
        onNodesChange={handleNodesChange}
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
