"use client";

import { createContext, useContext } from "react";

interface RoadmapInteractionContextValue {
  onToggleExpandTopic: (topicId: string, anchorNodeId: string) => void;
}

const RoadmapInteractionContext = createContext<RoadmapInteractionContextValue>({
  onToggleExpandTopic: () => {},
});

export const RoadmapInteractionProvider = RoadmapInteractionContext.Provider;

export function useRoadmapInteraction(): RoadmapInteractionContextValue {
  return useContext(RoadmapInteractionContext);
}
