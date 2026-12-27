import type {
  BoundedContextNodeData,
  EndpointNodeData,
  PageContextNodeData,
  PageNodeData,
  VcmNode,
} from './types';

export const CANVAS_GRID_SIZE = 24;
export const NODE_DEFAULT_WIDTH = 240;
export const PAGE_WIDTH = NODE_DEFAULT_WIDTH;
export const PAGE_SLOT_HEIGHT = 216;
export const ENDPOINT_WIDTH = 240;
export const ENDPOINT_HEIGHT = 136;

export const CTX_PAD_X = 28;
export const CTX_HEADER_H = 64;
export const PAGE_CTX_HEADER_H = 74;
export const CTX_PAD_BOTTOM = 28;
export const CTX_COL_GAP = 104;
export const CTX_ROW_GAP = 56;
export const PAGE_CTX_ROW_GAP = 64;
export const CTX_COL_PITCH = ENDPOINT_WIDTH + CTX_COL_GAP; // 344
export const CTX_ROW_PITCH = ENDPOINT_HEIGHT + CTX_ROW_GAP; // 192
export const PAGE_CTX_COL_PITCH = PAGE_WIDTH + CTX_COL_GAP; // 344
export const PAGE_CTX_ROW_PITCH = PAGE_SLOT_HEIGHT + PAGE_CTX_ROW_GAP; // 280

export const MIN_CONTEXT_WIDTH = 320;
export const MIN_CONTEXT_HEIGHT = 240;
export const CONTEXT_SEPARATION_GAP = 24;

export type ContextContainerType = 'page_context' | 'bounded_context';

export interface CanvasRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function rectsOverlap(a: CanvasRect, b: CanvasRect, gap = 0): boolean {
  return (
    a.x < b.x + b.width + gap &&
    a.x + a.width + gap > b.x &&
    a.y < b.y + b.height + gap &&
    a.y + a.height + gap > b.y
  );
}

export function isContextOverlappingOther(
  movingId: string | null,
  containerType: ContextContainerType,
  pos: { x: number; y: number },
  size: { width: number; height: number },
  nodes: VcmNode[],
  gap = 0,
): boolean {
  const targetRect: CanvasRect = {
    x: pos.x,
    y: pos.y,
    width: size.width,
    height: size.height,
  };
  for (const node of nodes) {
    if (node.type !== containerType || node.id === movingId) continue;
    const otherRect: CanvasRect = {
      x: node.position.x,
      y: node.position.y,
      width: node.size?.width ?? MIN_CONTEXT_WIDTH,
      height: node.size?.height ?? MIN_CONTEXT_HEIGHT,
    };
    if (rectsOverlap(targetRect, otherRect, gap)) {
      return true;
    }
  }
  return false;
}

export function findNonOverlappingNewContextPosition(
  containerType: ContextContainerType,
  desiredPos: { x: number; y: number },
  size: { width: number; height: number },
  nodes: VcmNode[],
): { x: number; y: number } {
  const snapped = snapToCanvasGrid(desiredPos);
  let nextY = snapped.y;

  for (let iter = 0; iter < 50; iter += 1) {
    const candidateRect: CanvasRect = {
      x: snapped.x,
      y: nextY,
      width: size.width,
      height: size.height,
    };
    let maxBottom: number | null = null;
    for (const node of nodes) {
      if (node.type !== containerType) continue;
      const otherRect: CanvasRect = {
        x: node.position.x,
        y: node.position.y,
        width: node.size?.width ?? MIN_CONTEXT_WIDTH,
        height: node.size?.height ?? MIN_CONTEXT_HEIGHT,
      };
      if (rectsOverlap(candidateRect, otherRect, 0)) {
        const bottom = otherRect.y + otherRect.height;
        if (maxBottom === null || bottom > maxBottom) {
          maxBottom = bottom;
        }
      }
    }
    if (maxBottom === null) break;
    const pushedY =
      Math.ceil((maxBottom + CONTEXT_SEPARATION_GAP) / CANVAS_GRID_SIZE) * CANVAS_GRID_SIZE;
    if (pushedY <= nextY) break;
    nextY = pushedY;
  }

  return { x: snapped.x, y: nextY };
}

export function clampContextResizeAgainstSiblings(
  targetId: string,
  containerType: ContextContainerType,
  pos: { x: number; y: number },
  proposedSize: { width: number; height: number },
  minSize: { width: number; height: number },
  currentSize: { width: number; height: number },
  nodes: VcmNode[],
): { size: { width: number; height: number }; blocked: boolean } {
  if (!isContextOverlappingOther(targetId, containerType, pos, proposedSize, nodes, 0)) {
    return { size: proposedSize, blocked: false };
  }

  const proposedRect: CanvasRect = {
    x: pos.x,
    y: pos.y,
    width: proposedSize.width,
    height: proposedSize.height,
  };
  let nextWidth = proposedSize.width;
  let nextHeight = proposedSize.height;

  for (const sib of nodes) {
    if (sib.type !== containerType || sib.id === targetId) continue;
    const sibRect: CanvasRect = {
      x: sib.position.x,
      y: sib.position.y,
      width: sib.size?.width ?? MIN_CONTEXT_WIDTH,
      height: sib.size?.height ?? MIN_CONTEXT_HEIGHT,
    };
    if (!rectsOverlap(proposedRect, sibRect, 0)) continue;

    const horizontalOverlapIfOnlyHeightResized =
      pos.x < sibRect.x + sibRect.width && pos.x + currentSize.width > sibRect.x;
    const verticalOverlapIfOnlyWidthResized =
      pos.y < sibRect.y + sibRect.height && pos.y + currentSize.height > sibRect.y;

    const canClampWidth =
      sibRect.x >= pos.x + minSize.width &&
      (verticalOverlapIfOnlyWidthResized || !horizontalOverlapIfOnlyHeightResized);
    const canClampHeight =
      sibRect.y >= pos.y + minSize.height &&
      (horizontalOverlapIfOnlyHeightResized || !verticalOverlapIfOnlyWidthResized);

    if (canClampWidth) {
      const maxW = sibRect.x - pos.x - CONTEXT_SEPARATION_GAP;
      nextWidth = Math.min(nextWidth, Math.max(minSize.width, Math.floor(maxW)));
    }
    if (canClampHeight) {
      const maxH = sibRect.y - pos.y - CONTEXT_SEPARATION_GAP;
      nextHeight = Math.min(nextHeight, Math.max(minSize.height, Math.floor(maxH)));
    }
  }

  const clampedSize = { width: nextWidth, height: nextHeight };
  if (isContextOverlappingOther(targetId, containerType, pos, clampedSize, nodes, 0)) {
    return { size: currentSize, blocked: true };
  }
  return { size: clampedSize, blocked: true };
}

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

export type ContainerDragTargetResult = EndpointDragTargetResult;

export function estimatePageCardHeight(
  page?: Pick<PageNodeData, 'contentMode' | 'sections' | 'navigation'>,
): number {
  const total = page?.contentMode === 'description' ? 0 : (page?.sections?.length ?? 0);
  const navBonus = page?.navigation && page.navigation.type !== 'none' ? 22 : 0;
  if (total === 0) return 172 + navBonus;
  const shown = Math.min(4, total);
  return 164 + navBonus + shown * 30 + (total > 4 ? 18 : 0);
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

export function getPageContextSlotPosition(
  ctxPos: { x: number; y: number },
  col: number,
  row: number,
): { x: number; y: number } {
  return {
    x: ctxPos.x + CTX_PAD_X + col * PAGE_CTX_COL_PITCH,
    y: ctxPos.y + PAGE_CTX_HEADER_H + row * PAGE_CTX_ROW_PITCH,
  };
}

export function getPageSlotFromPosition(
  ctxPos: { x: number; y: number },
  pos: { x: number; y: number },
): GridSlot {
  return {
    col: Math.max(0, Math.round((pos.x - (ctxPos.x + CTX_PAD_X)) / PAGE_CTX_COL_PITCH)),
    row: Math.max(0, Math.round((pos.y - (ctxPos.y + PAGE_CTX_HEADER_H)) / PAGE_CTX_ROW_PITCH)),
  };
}

export function computeDynamicPageContextSize(
  ctx: VcmNode<PageContextNodeData>,
  childPages: Array<{
    position: { x: number; y: number };
    data?: Pick<PageNodeData, 'sections'>;
  }>,
): { width: number; height: number } {
  const baseW = Math.max(MIN_CONTEXT_WIDTH, ctx.manualSize?.width ?? MIN_CONTEXT_WIDTH);
  const baseH = Math.max(MIN_CONTEXT_HEIGHT, ctx.manualSize?.height ?? MIN_CONTEXT_HEIGHT);

  if (childPages.length === 0) {
    return { width: baseW, height: baseH };
  }

  let maxRight = 0;
  let maxBottom = 0;
  for (const page of childPages) {
    const cardH = Math.max(PAGE_SLOT_HEIGHT, estimatePageCardHeight(page.data));
    const right = page.position.x + PAGE_WIDTH - ctx.position.x + CTX_PAD_X;
    const bottom = page.position.y + cardH - ctx.position.y + CTX_PAD_BOTTOM;
    if (right > maxRight) maxRight = right;
    if (bottom > maxBottom) maxBottom = bottom;
  }

  return {
    width: Math.max(baseW, Math.ceil(maxRight)),
    height: Math.max(baseH, Math.ceil(maxBottom)),
  };
}

export function findNextFreePageContextSlot(
  ctx: VcmNode<PageContextNodeData>,
  childPages: VcmNode<PageNodeData>[],
  preferredCols = 2,
): GridSlot {
  const occupied = new Set(
    childPages.map((page) => {
      const s = getPageSlotFromPosition(ctx.position, page.position);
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

export function resolvePageDragTarget(
  pageId: string,
  dragPos: { x: number; y: number },
  currentContextId: string | null,
  nodes: VcmNode[],
): ContainerDragTargetResult {
  const draggedNode = nodes.find(
    (n): n is VcmNode<PageNodeData> => n.id === pageId && n.type === 'page',
  );
  const cx = dragPos.x + PAGE_WIDTH / 2;
  const cy = dragPos.y + PAGE_SLOT_HEIGHT / 2;

  let targetCtx: VcmNode<PageContextNodeData> | undefined;

  for (const node of nodes) {
    if (node.type !== 'page_context') continue;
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
      (n): n is VcmNode<PageContextNodeData> =>
        n.id === currentContextId && n.type === 'page_context',
    );
    if (ownCtx) {
      const ownW = ownCtx.size?.width ?? MIN_CONTEXT_WIDTH;
      const ownH = ownCtx.size?.height ?? MIN_CONTEXT_HEIGHT;
      if (
        cx >= ownCtx.position.x &&
        cx <= ownCtx.position.x + ownW + PAGE_CTX_COL_PITCH &&
        cy >= ownCtx.position.y &&
        cy <= ownCtx.position.y + ownH + PAGE_CTX_ROW_PITCH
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
    (n): n is VcmNode<PageNodeData> =>
      n.type === 'page' &&
      n.id !== pageId &&
      n.data.pageContextId === targetCtx.id,
  );

  const occupied = new Set<string>();
  let maxCol = 0;
  let maxRow = 0;
  for (const page of otherChildren) {
    const s = getPageSlotFromPosition(targetCtx.position, page.position);
    occupied.add(`${s.col}:${s.row}`);
    if (s.col > maxCol) maxCol = s.col;
    if (s.row > maxRow) maxRow = s.row;
  }

  const desired = getPageSlotFromPosition(targetCtx.position, dragPos);
  const slot = findNearestFreeContextSlot(desired, occupied);
  if (slot.col > maxCol) maxCol = slot.col;
  if (slot.row > maxRow) maxRow = slot.row;

  const snapPosition = getPageContextSlotPosition(targetCtx.position, slot.col, slot.row);
  const previewGrid = { cols: maxCol + 1, rows: maxRow + 1 };
  const previewContextSize = computeDynamicPageContextSize(targetCtx, [
    ...otherChildren,
    { position: snapPosition, data: draggedNode?.data },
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
  const endpointsByCtx = new Map<string, VcmNode<EndpointNodeData>[]>();
  const pagesByCtx = new Map<string, VcmNode<PageNodeData>[]>();

  for (const node of nodes) {
    if (node.type === 'endpoint' && node.data.boundedContextId) {
      const list = endpointsByCtx.get(node.data.boundedContextId) ?? [];
      list.push(node);
      endpointsByCtx.set(node.data.boundedContextId, list);
    } else if (node.type === 'page' && node.data.pageContextId) {
      const list = pagesByCtx.get(node.data.pageContextId) ?? [];
      list.push(node);
      pagesByCtx.set(node.data.pageContextId, list);
    }
  }

  const fittedNodes = nodes.map((node) => {
    if (node.type === 'bounded_context') {
      const children = endpointsByCtx.get(node.id) ?? [];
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
    }

    if (node.type === 'page_context') {
      const children = pagesByCtx.get(node.id) ?? [];
      const nextSize = computeDynamicPageContextSize(node, children);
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
    }

    return node;
  });

  const shiftYByNodeId = new Map<string, number>();

  for (const containerType of ['page_context', 'bounded_context'] as const) {
    const containers = fittedNodes
      .filter(
        (n): n is VcmNode<PageContextNodeData> | VcmNode<BoundedContextNodeData> =>
          n.type === containerType,
      )
      .sort(
        (a, b) =>
          a.position.y - b.position.y ||
          a.position.x - b.position.x ||
          a.id.localeCompare(b.id),
      );

    const placedRects: CanvasRect[] = [];
    for (const curr of containers) {
      const width = curr.size?.width ?? MIN_CONTEXT_WIDTH;
      const height = curr.size?.height ?? MIN_CONTEXT_HEIGHT;
      let currY = curr.position.y;

      for (let iter = 0; iter < 50; iter += 1) {
        const currRect: CanvasRect = { x: curr.position.x, y: currY, width, height };
        let maxBottom: number | null = null;
        for (const prevRect of placedRects) {
          if (rectsOverlap(prevRect, currRect, 0)) {
            const bottom = prevRect.y + prevRect.height;
            if (maxBottom === null || bottom > maxBottom) {
              maxBottom = bottom;
            }
          }
        }
        if (maxBottom === null) break;
        const nextY =
          Math.ceil((maxBottom + CONTEXT_SEPARATION_GAP) / CANVAS_GRID_SIZE) * CANVAS_GRID_SIZE;
        if (nextY <= currY) break;
        currY = nextY;
      }

      const dy = currY - curr.position.y;
      if (dy !== 0) {
        shiftYByNodeId.set(curr.id, dy);
      }
      placedRects.push({ x: curr.position.x, y: currY, width, height });
    }
  }

  if (shiftYByNodeId.size === 0) {
    return fittedNodes;
  }

  return fittedNodes.map((node) => {
    const ownShift = shiftYByNodeId.get(node.id);
    if (ownShift) {
      return {
        ...node,
        position: { x: node.position.x, y: node.position.y + ownShift },
      };
    }
    if (node.type === 'page' && node.data.pageContextId) {
      const parentShift = shiftYByNodeId.get(node.data.pageContextId);
      if (parentShift) {
        return {
          ...node,
          position: { x: node.position.x, y: node.position.y + parentShift },
        };
      }
    }
    if (node.type === 'endpoint' && node.data.boundedContextId) {
      const parentShift = shiftYByNodeId.get(node.data.boundedContextId);
      if (parentShift) {
        return {
          ...node,
          position: { x: node.position.x, y: node.position.y + parentShift },
        };
      }
    }
    return node;
  });
}
