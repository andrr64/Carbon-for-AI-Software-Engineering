import { describe, expect, it } from 'vitest';
import {
  CTX_HEADER_H,
  CTX_PAD_X,
  MIN_CONTEXT_HEIGHT,
  MIN_CONTEXT_WIDTH,
  computeDynamicContextSize,
  findNextFreeContextSlot,
  fitAllBoundedContextsToChildren,
  getContextSlotPosition,
  resolveEndpointDragTarget,
  snapToCanvasGrid,
} from '../src/shared/canvasGrid';
import type { BoundedContextNodeData, EndpointNodeData, VcmNode } from '../src/shared/types';

function makeContext(
  id: string,
  x: number,
  y: number,
  size?: { width: number; height: number },
  manualSize?: { width: number; height: number },
): VcmNode<BoundedContextNodeData> {
  return {
    id,
    type: 'bounded_context',
    position: { x, y },
    ...(size ? { size } : {}),
    ...(manualSize ? { manualSize } : {}),
    data: {
      kind: 'bounded_context',
      name: 'Orders',
      description: '',
      color: '#6366f1',
    },
  };
}

function makeEndpoint(
  id: string,
  x: number,
  y: number,
  boundedContextId: string | null = null,
): VcmNode<EndpointNodeData> {
  return {
    id,
    type: 'endpoint',
    position: { x, y },
    data: {
      kind: 'endpoint',
      name: id,
      boundedContextId,
      crud: ['read'],
      access: { visibility: 'public', allRoles: true, roleIds: [] },
      description: '',
      validationRules: '',
      expectedResult: '',
    },
  };
}

describe('canvasGrid dynamic Bounded Context & ghost shadow helpers', () => {
  it('snaps canvas positions cleanly to 24px grid increments', () => {
    expect(snapToCanvasGrid({ x: 11, y: 13 })).toEqual({ x: 0, y: 24 });
    expect(snapToCanvasGrid({ x: 100, y: 250 })).toEqual({ x: 96, y: 240 });
  });

  it('elastically expands and shrinks Bounded Context size with no max cap while respecting manualSize floor', () => {
    const ctx = makeContext('bc1', 500, 100);
    expect(computeDynamicContextSize(ctx, [])).toEqual({
      width: MIN_CONTEXT_WIDTH,
      height: MIN_CONTEXT_HEIGHT,
    });

    const col0 = getContextSlotPosition(ctx.position, 0, 0);
    const col1 = getContextSlotPosition(ctx.position, 1, 0);
    const row2 = getContextSlotPosition(ctx.position, 0, 2);

    const expanded = computeDynamicContextSize(ctx, [
      makeEndpoint('e1', col0.x, col0.y, 'bc1'),
      makeEndpoint('e2', col1.x, col1.y, 'bc1'),
      makeEndpoint('e3', row2.x, row2.y, 'bc1'),
    ]);

    expect(expanded.width).toBeGreaterThan(500);
    expect(expanded.height).toBeGreaterThan(450);

    // Removing endpoints shrinks size back to minimum (rubber-band)
    expect(computeDynamicContextSize(ctx, [])).toEqual({
      width: MIN_CONTEXT_WIDTH,
      height: MIN_CONTEXT_HEIGHT,
    });

    // Respects manualSize floor if user explicitly resized larger
    const manualCtx = makeContext('bc2', 500, 100, undefined, { width: 420, height: 320 });
    expect(computeDynamicContextSize(manualCtx, [])).toEqual({ width: 420, height: 320 });
  });

  it('picks next free slot in 2-column grid without overlapping existing endpoints', () => {
    const ctx = makeContext('bc1', 500, 100);
    const ep0 = makeEndpoint('e0', 500 + CTX_PAD_X, 100 + CTX_HEADER_H, 'bc1');

    const slot1 = findNextFreeContextSlot(ctx, [ep0], 2);
    expect(slot1).toEqual({ col: 1, row: 0 });

    const ep1Pos = getContextSlotPosition(ctx.position, slot1.col, slot1.row);
    const ep1 = makeEndpoint('e1', ep1Pos.x, ep1Pos.y, 'bc1');

    const slot2 = findNextFreeContextSlot(ctx, [ep0, ep1], 2);
    expect(slot2).toEqual({ col: 0, row: 1 });
  });

  it('resolves endpoint drag target into Bounded Context, avoids occupied slots, expands right/down, and pops out outside halo', () => {
    const ctx = makeContext('bc1', 500, 100, { width: 300, height: 220 });
    const existingPos = getContextSlotPosition(ctx.position, 0, 0);
    const existingEp = makeEndpoint('e1', existingPos.x, existingPos.y, 'bc1');
    const draggedEp = makeEndpoint('e2', 520, 420, null);
    const nodes: VcmNode[] = [ctx, existingEp, draggedEp];

    // Dragged near slot (0,0) which is occupied by e1 -> collides safely into (1,0) or (0,1)
    const intoCtx = resolveEndpointDragTarget('e2', existingPos, null, nodes);
    expect(intoCtx.targetContextId).toBe('bc1');
    expect(intoCtx.activeSlot).not.toEqual({ col: 0, row: 0 });
    expect(intoCtx.previewContextSize).toBeDefined();

    // Dragged from inside right past edge (within elastic halo) -> expands ctx to col 1
    const haloDrag = resolveEndpointDragTarget(
      'e2',
      { x: 500 + MIN_CONTEXT_WIDTH + 40, y: 100 + CTX_HEADER_H },
      'bc1',
      nodes,
    );
    expect(haloDrag.targetContextId).toBe('bc1');
    expect(haloDrag.activeSlot).toEqual({ col: 1, row: 0 });
    expect(haloDrag.previewContextSize!.width).toBeGreaterThan(500);

    // Dragged far outside below -> pops out as Standalone snapped to canvas grid
    const poppedOut = resolveEndpointDragTarget('e2', { x: 525, y: 805 }, 'bc1', nodes);
    expect(poppedOut.targetContextId).toBeNull();
    expect(poppedOut.snapPosition).toEqual(snapToCanvasGrid({ x: 525, y: 805 }));
  });

  it('fitAllBoundedContextsToChildren shrinks and grows all bounded contexts automatically', () => {
    const ctx = makeContext('bc1', 500, 100, { width: 900, height: 700 });
    const shrunk = fitAllBoundedContextsToChildren([ctx]);
    expect(shrunk[0].size).toEqual({
      width: MIN_CONTEXT_WIDTH,
      height: MIN_CONTEXT_HEIGHT,
    });
  });
});
