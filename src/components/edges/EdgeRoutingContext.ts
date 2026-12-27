import { createContext, useContext } from 'react';
import type { ObstacleRect } from '@/shared/edgeRouting';

export interface EdgeRoutingContextValue {
  obstacles: ObstacleRect[];
  isDragging: boolean;
}

export const EdgeRoutingContext = createContext<EdgeRoutingContextValue>({
  obstacles: [],
  isDragging: false,
});

export function useEdgeRouting(): EdgeRoutingContextValue {
  return useContext(EdgeRoutingContext);
}
