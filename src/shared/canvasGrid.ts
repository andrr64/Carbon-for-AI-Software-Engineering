import type {
  BoundedContextNodeData,
  EndpointNodeData,
  VcmNode,
} from './types';

export const CANVAS_GRID_SIZE = 24;
export const NODE_DEFAULT_WIDTH = 240;
export const ENDPOINT_WIDTH = 240;
export const ENDPOINT_HEIGHT = 136;

export const CTX_PAD_X = 20;
export const CTX_HEADER_H = 64;
export const CTX_PAD_BOTTOM = 20;
export const CTX_COL_GAP = 20;
export const CTX_ROW_GAP = 16;
export const CTX_COL_PITCH = ENDPOINT_WIDTH + CTX_COL_GAP; // 260
export const CTX_ROW_PITCH = ENDPOINT_HEIGHT + CTX_ROW_GAP; // 152

export const MIN_CONTEXT_WIDTH = 300;
export const MIN_CONTEXT_HEIGHT = 220;

export interface GridSlot {
  col: number;
  row: number;
}

export interface EndpointDragTargetResult {
  targetContextId: string | null;
  snapPosition: { x: number; y: number };
  previewContextSize?: { width: number; height: number };
  previewGrid?: { cols: number; rows: number };
  activeSlot?: GridSlot;
}

export function snapToCanvasGrid(pos: { x: number; y: number }): { x: number; y: number } {
  return {
    x: Math.round(pos.x / CANVAS_GRID_SIZE) * CANVAS_GRID_SIZE,
    y: Math.round(pos.y / CANVAS_GRID_SIZE) * CANVAS_GRID_SIZE,
  };
}

export function getContextSlotPosition(
  ctxPos: { x: number; y: number },
  col: number,
  row: number,
): { x: number; y: number } {
  return {
    x: ctxPos.x + CTX_PAD_X + col * CTX_COL_PITCH,
    y: ctxPos.y + CTX_HEADER_H + row * CTX_ROW_PITCH,
  };
}

export function getSlotFromPosition(
  ctxPos: { x: number; y: number },
  pos: { x: number; y: number },
): GridSlot {
  return {
    col: Math.max(0, Math.round((pos.x - (ctxPos.x + CTX_PAD_X)) / CTX_COL_PITCH)),
    row: Math.max(0, Math.round((pos.y - (ctxPos.y + CTX_HEADER_H)) / CTX_ROW_PITCH)),
  };
}

export function computeContextSizeForGrid(
  cols: number,
  rows: number,
  manualSize?: { width: number; height: number },
): { width: number; height: number } {
  const safeCols = Math.max(1, cols);
  const safeRows = Math.max(1, rows);
  const gridW = CTX_PAD_X * 2 + safeCols * ENDPOINT_WIDTH + (safeCols - 1) * CTX_COL_GAP;
  const gridH =
    CTX_HEADER_H + safeRows * ENDPOINT_HEIGHT + (safeRows - 1) * CTX_ROW_GAP + CTX_PAD_BOTTOM;

  return {
    width: Math.max(MIN_CONTEXT_WIDTH, manualSize?.width ?? MIN_CONTEXT_WIDTH, gridW),
    height: Math.max(MIN_CONTEXT_HEIGHT, manualSize?.height ?? MIN_CONTEXT_HEIGHT, gridH),
  };
}

export function computeDynamicContextSize(
  ctx: VcmNode<BoundedContextNodeData>,
  childEndpoints: Array<{ position: { x: number; y: number } }>,
): { width: number; height: number } {
  const baseW = Math.max(MIN_CONTEXT_WIDTH, ctx.manualSize?.width ?? MIN_CONTEXT_WIDTH);
  const baseH = Math.max(MIN_CONTEXT_HEIGHT, ctx.manualSize?.height ?? MIN_CONTEXT_HEIGHT);

  if (childEndpoints.length === 0) {
    return { width: baseW, height: baseH };
  }

  let maxRight = 0;
  let maxBottom = 0;
  for (const ep of childEndpoints) {
    const right = ep.position.x + ENDPOINT_WIDTH - ctx.position.x + CTX_PAD_X;
    const bottom = ep.position.y + ENDPOINT_HEIGHT - ctx.position.y + CTX_PAD_BOTTOM;
    if (right > maxRight) maxRight = right;
    if (bottom > maxBottom) maxBottom = bottom;
  }

  return {
    width: Math.max(baseW, Math.ceil(maxRight)),
    height: Math.max(baseH, Math.ceil(maxBottom)),
  };
}

export function findNextFreeContextSlot(
  ctx: VcmNode<BoundedContextNodeData>,
  childEndpoints: VcmNode<EndpointNodeData>[],
  preferredCols = 2,
): GridSlot {
  const occupied = new Set(
    childEndpoints.map((ep) => {
      const s = getSlotFromPosition(ctx.position, ep.position);
      return `${s.col}:${s.row}`;
    }),
  );

  for (let row = 0; row <= 50; row += 1) {
    for (let col = 0; col < preferredCols; col += 1) {
      if (!occupied.has(`${col}:${row}`)) {
        return { col, row };
      }
    }
  }
  return { col: 0, row: 51 };
}

export function findNearestFreeContextSlot(
  desired: GridSlot,
  occupied: Set<string>,
): GridSlot {
  const startCol = Math.max(0, desired.col);
  const startRow = Math.max(0, desired.row);
  if (!occupied.has(`${startCol}:${startRow}`)) {
    return { col: startCol, row: startRow };
  }

  for (let d = 1; d <= 20; d += 1) {
    for (let dc = -d; dc <= d; dc += 1) {
      const rem = d - Math.abs(dc);
      const rowOffsets = rem === 0 ? [0] : [-rem, rem];
      for (const dr of rowOffsets) {
        const col = startCol + dc;
        const row = startRow + dr;
        if (col >= 0 && row >= 0 && !occupied.has(`${col}:${row}`)) {
          return { col, row };
        }
      }
    }
  }

  return { col: startCol, row: startRow };
}

export function resolveEndpointDragTarget(
  endpointId: string,
  dragPos: { x: number; y: number },
  currentContextId: string | null,
  nodes: VcmNode[],
): EndpointDragTargetResult {
  const cx = dragPos.x + ENDPOINT_WIDTH / 2;
  const cy = dragPos.y + ENDPOINT_HEIGHT / 2;

  let targetCtx: VcmNode<BoundedContextNodeData> | undefined;

  for (const node of nodes) {
    if (node.type !== 'bounded_context') continue;
    const width = node.size?.width ?? MIN_CONTEXT_WIDTH;
    const height = node.size?.height ?? MIN_CONTEXT_HEIGHT;
    if (
      cx >= node.position.x &&
      cx <= node.position.x + width &&
      cy >= node.position.y &&
      cy <= node.position.y + height
    ) {
      targetCtx = node;
      break;
    }
  }

  if (!targetCtx && currentContextId) {
    const ownCtx = nodes.find(
      (n): n is VcmNode<BoundedContextNodeData> =>
        n.id === currentContextId && n.type === 'bounded_context',
    );
    if (ownCtx) {
      const ownW = ownCtx.size?.width ?? MIN_CONTEXT_WIDTH;
      const ownH = ownCtx.size?.height ?? MIN_CONTEXT_HEIGHT;
      if (
        cx >= ownCtx.position.x &&
        cx <= ownCtx.position.x + ownW + CTX_COL_PITCH &&
        cy >= ownCtx.position.y &&
        cy <= ownCtx.position.y + ownH + CTX_ROW_PITCH
      ) {
        targetCtx = ownCtx;
      }
    }
  }

  if (!targetCtx) {
    return {
      targetContextId: null,
      snapPosition: snapToCanvasGrid(dragPos),
    };
  }

  const otherChildren = nodes.filter(
    (n): n is VcmNode<EndpointNodeData> =>
      n.type === 'endpoint' &&
      n.id !== endpointId &&
      n.data.boundedContextId === targetCtx.id,
  );

  const occupied = new Set<string>();
  let maxCol = 0;
  let maxRow = 0;
  for (const ep of otherChildren) {
    const s = getSlotFromPosition(targetCtx.position, ep.position);
    occupied.add(`${s.col}:${s.row}`);
    if (s.col > maxCol) maxCol = s.col;
    if (s.row > maxRow) maxRow = s.row;
  }

  const desired = getSlotFromPosition(targetCtx.position, dragPos);
  const slot = findNearestFreeContextSlot(desired, occupied);
  if (slot.col > maxCol) maxCol = slot.col;
  if (slot.row > maxRow) maxRow = slot.row;

  const snapPosition = getContextSlotPosition(targetCtx.position, slot.col, slot.row);
  const previewGrid = { cols: maxCol + 1, rows: maxRow + 1 };
  const previewContextSize = computeDynamicContextSize(targetCtx, [
    ...otherChildren,
    { position: snapPosition },
  ]);

  return {
    targetContextId: targetCtx.id,
    snapPosition,
    previewContextSize,
    previewGrid,
    activeSlot: slot,
  };
}

export function fitAllBoundedContextsToChildren(nodes: VcmNode[]): VcmNode[] {
  const childrenByCtx = new Map<string, VcmNode<EndpointNodeData>[]>();
  for (const node of nodes) {
    if (node.type === 'endpoint' && node.data.boundedContextId) {
      const list = childrenByCtx.get(node.data.boundedContextId) ?? [];
      list.push(node);
      childrenByCtx.set(node.data.boundedContextId, list);
    }
  }

  return nodes.map((node) => {
    if (node.type !== 'bounded_context') return node;
    const children = childrenByCtx.get(node.id) ?? [];
    const nextSize = computeDynamicContextSize(node, children);
    if (
      node.size?.width === nextSize.width &&
      node.size?.height === nextSize.height
    ) {
      return node;
    }
    return {
      ...node,
      size: nextSize,
    };
  });
}
