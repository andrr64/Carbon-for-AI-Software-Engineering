import { describe, expect, it } from 'vitest';
import {
  CONTEXT_SEPARATION_GAP,
  CTX_HEADER_H,
  CTX_PAD_X,
  MIN_CONTEXT_HEIGHT,
  MIN_CONTEXT_WIDTH,
  clampContextResizeAgainstSiblings,
  computeDynamicContextSize,
  findNextFreeContextSlot,
  findNonOverlappingNewContextPosition,
  fitAllBoundedContextsToChildren,
  getContextSlotPosition,
  isContextOverlappingOther,
  resolveEndpointDragTarget,
  snapToCanvasGrid,
} from '../src/shared/canvasGrid';
import type {
  BoundedContextNodeData,
  EndpointNodeData,
  PageContextNodeData,
  PageNodeData,
  VcmNode,
} from '../src/shared/types';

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

  it('detects nested, contained, and overlapping contexts of the same type while ignoring other types', () => {
    const outer = makeContext('bc1', 100, 100, { width: 500, height: 400 });
    const pageCtx: VcmNode<PageContextNodeData> = {
      id: 'pc1',
      type: 'page_context',
      position: { x: 140, y: 140 },
      size: { width: 320, height: 240 },
      data: {
        kind: 'page_context',
        name: 'Owner',
        description: '',
        color: '#0369a1',
      },
    };
    const nodes: VcmNode[] = [outer, pageCtx];

    // Completely nested inside outer
    expect(
      isContextOverlappingOther(
        'bc2',
        'bounded_context',
        { x: 150, y: 150 },
        { width: 320, height: 240 },
        nodes,
      ),
    ).toBe(true);

    // Partial edge overlap
    expect(
      isContextOverlappingOther(
        'bc2',
        'bounded_context',
        { x: 550, y: 450 },
        { width: 320, height: 240 },
        nodes,
      ),
    ).toBe(true);

    // Non-overlapping below
    expect(
      isContextOverlappingOther(
        'bc2',
        'bounded_context',
        { x: 100, y: 524 },
        { width: 320, height: 240 },
        nodes,
      ),
    ).toBe(false);

    // Ignores self
    expect(
      isContextOverlappingOther(
        'bc1',
        'bounded_context',
        outer.position,
        outer.size!,
        nodes,
      ),
    ).toBe(false);

    // Ignores different container type at the same position
    expect(
      isContextOverlappingOther(
        'pc2',
        'page_context',
        outer.position,
        outer.size!,
        [outer],
      ),
    ).toBe(false);
  });

  it('places a new context below a tall existing context without overlapping', () => {
    const tallCtx = makeContext('bc1', 480, 96, { width: 420, height: 700 });
    const placed = findNonOverlappingNewContextPosition(
      'bounded_context',
      { x: 480, y: 380 },
      { width: MIN_CONTEXT_WIDTH, height: MIN_CONTEXT_HEIGHT },
      [tallCtx],
    );

    expect(placed.x).toBe(480);
    expect(placed.y).toBeGreaterThanOrEqual(96 + 700 + CONTEXT_SEPARATION_GAP);
    expect(
      isContextOverlappingOther(
        null,
        'bounded_context',
        placed,
        { width: MIN_CONTEXT_WIDTH, height: MIN_CONTEXT_HEIGHT },
        [tallCtx],
      ),
    ).toBe(false);
  });

  it('clamps context resizing so it cannot expand over a sibling context', () => {
    const upper = makeContext('bc1', 480, 96, { width: 320, height: 240 });
    const lower = makeContext('bc2', 480, 400, { width: 320, height: 240 });
    const right = makeContext('bc3', 900, 96, { width: 320, height: 240 });

    const heightRes = clampContextResizeAgainstSiblings(
      'bc1',
      'bounded_context',
      upper.position,
      { width: 320, height: 500 },
      { width: MIN_CONTEXT_WIDTH, height: MIN_CONTEXT_HEIGHT },
      upper.size!,
      [upper, lower, right],
    );
    expect(heightRes.blocked).toBe(true);
    expect(heightRes.size.height).toBe(400 - 96 - CONTEXT_SEPARATION_GAP);

    const widthRes = clampContextResizeAgainstSiblings(
      'bc1',
      'bounded_context',
      upper.position,
      { width: 600, height: 240 },
      { width: MIN_CONTEXT_WIDTH, height: MIN_CONTEXT_HEIGHT },
      upper.size!,
      [upper, lower, right],
    );
    expect(widthRes.blocked).toBe(true);
    expect(widthRes.size.width).toBe(900 - 480 - CONTEXT_SEPARATION_GAP);
  });

  it('pushes lower sibling page context and its child pages down when an upper context expands', () => {
    const upper: VcmNode<PageContextNodeData> = {
      id: 'pc1',
      type: 'page_context',
      position: { x: 48, y: 72 },
      size: { width: 320, height: 240 },
      data: { kind: 'page_context', name: 'Public', description: '', color: '#0369a1' },
    };
    const upperChild: VcmNode<PageNodeData> = {
      id: 'p1',
      type: 'page',
      position: { x: 76, y: 380 },
      data: {
        kind: 'page',
        name: 'Beranda',
        slugCode: 'aa11',
        pageContextId: 'pc1',
        description: '',
        sections: [],
        access: { visibility: 'public', allRoles: true, roleIds: [] },
        images: [],
      },
    };
    const lower: VcmNode<PageContextNodeData> = {
      id: 'pc2',
      type: 'page_context',
      position: { x: 48, y: 360 },
      size: { width: 320, height: 240 },
      data: { kind: 'page_context', name: 'Owner', description: '', color: '#0369a1' },
    };
    const lowerChild: VcmNode<PageNodeData> = {
      id: 'p2',
      type: 'page',
      position: { x: 76, y: 434 },
      data: {
        kind: 'page',
        name: 'Dashboard',
        slugCode: 'bb22',
        pageContextId: 'pc2',
        description: '',
        sections: [],
        access: { visibility: 'public', allRoles: true, roleIds: [] },
        images: [],
      },
    };

    const result = fitAllBoundedContextsToChildren([upper, upperChild, lower, lowerChild]);
    const nextUpper = result.find((n) => n.id === 'pc1')!;
    const nextLower = result.find((n) => n.id === 'pc2')!;
    const nextLowerChild = result.find((n) => n.id === 'p2')!;

    const upperBottom = nextUpper.position.y + (nextUpper.size?.height ?? MIN_CONTEXT_HEIGHT);
    expect(nextLower.position.y).toBeGreaterThanOrEqual(upperBottom + CONTEXT_SEPARATION_GAP);
    expect(nextLowerChild.position.y - nextLower.position.y).toBe(
      lowerChild.position.y - lower.position.y,
    );
  });
});
