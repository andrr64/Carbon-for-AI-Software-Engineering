export type HandleSide = 'left' | 'right' | 'top' | 'bottom';

export interface Point {
  x: number;
  y: number;
}

export interface ObstacleRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isContainer?: boolean;
  parentContextId?: string | null;
}

export interface OrthogonalRouteInput {
  sourceId: string;
  targetId: string;
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  sourcePosition: HandleSide;
  targetPosition: HandleSide;
  obstacles: ObstacleRect[];
  margin?: number;
  stubLength?: number;
  borderRadius?: number;
  laneOffset?: number;
}

export interface OrthogonalRouteResult {
  path: string;
  points: Point[];
  labelX: number;
  labelY: number;
}

interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const EPS = 0.5;
const DEFAULT_MARGIN = 18;
const DEFAULT_STUB_LENGTH = 24;
const DEFAULT_BORDER_RADIUS = 10;
const LOCAL_BBOX_PAD = 420;
const OUTER_ROUTE_PAD = 32;
const COORD_MERGE_THRESHOLD = 1.5;
const TURN_PENALTY = 80;
const MAX_ASTAR_POPS = 4000;

function toBounds(rect: ObstacleRect, margin = 0): Bounds {
  return {
    left: rect.x - margin,
    top: rect.y - margin,
    right: rect.x + rect.width + margin,
    bottom: rect.y + rect.height + margin,
  };
}

function pointInsideBoundsInclusive(p: Point, b: Bounds): boolean {
  return p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom;
}

function pointStrictlyInsideBounds(p: Point, b: Bounds): boolean {
  return (
    p.x > b.left + EPS &&
    p.x < b.right - EPS &&
    p.y > b.top + EPS &&
    p.y < b.bottom - EPS
  );
}

function boundsOverlap(a: Bounds, b: Bounds): boolean {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

export function segmentIntersectsRect(a: Point, b: Point, rect: Bounds): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);

  // Axis-aligned horizontal segment
  if (Math.abs(a.y - b.y) <= EPS) {
    const y = a.y;
    if (y <= rect.top + EPS || y >= rect.bottom - EPS) return false;
    return maxX > rect.left + EPS && minX < rect.right - EPS;
  }

  // Axis-aligned vertical segment
  if (Math.abs(a.x - b.x) <= EPS) {
    const x = a.x;
    if (x <= rect.left + EPS || x >= rect.right - EPS) return false;
    return maxY > rect.top + EPS && minY < rect.bottom - EPS;
  }

  // Generic bounding fallback for non-orthogonal input
  return (
    maxX > rect.left + EPS &&
    minX < rect.right - EPS &&
    maxY > rect.top + EPS &&
    minY < rect.bottom - EPS
  );
}

function offsetBySide(p: Point, side: HandleSide, dist: number): Point {
  switch (side) {
    case 'left':
      return { x: p.x - dist, y: p.y };
    case 'right':
      return { x: p.x + dist, y: p.y };
    case 'top':
      return { x: p.x, y: p.y - dist };
    case 'bottom':
      return { x: p.x, y: p.y + dist };
  }
}

function isHorizontalSide(side: HandleSide): boolean {
  return side === 'left' || side === 'right';
}

function clampRectAgainstPoint(rect: Bounds, uninflated: Bounds, p: Point): Bounds | null {
  if (!pointStrictlyInsideBounds(p, rect)) return rect;
  if (!pointStrictlyInsideBounds(p, uninflated)) return uninflated;
  return null;
}

function simplifyOrthogonalPoints(raw: Point[]): Point[] {
  const deduped: Point[] = [];
  for (const p of raw) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.abs(p.x - prev.x) > 0.25 || Math.abs(p.y - prev.y) > 0.25) {
      deduped.push({ x: p.x, y: p.y });
    }
  }

  if (deduped.length <= 2) return deduped;

  const simplified: Point[] = [deduped[0]];
  for (let i = 1; i < deduped.length - 1; i += 1) {
    const prev = simplified[simplified.length - 1];
    const curr = deduped[i];
    const next = deduped[i + 1];
    const sameX = Math.abs(prev.x - curr.x) <= 0.25 && Math.abs(curr.x - next.x) <= 0.25;
    const sameY = Math.abs(prev.y - curr.y) <= 0.25 && Math.abs(curr.y - next.y) <= 0.25;
    if (!sameX && !sameY) {
      simplified.push(curr);
    }
  }
  simplified.push(deduped[deduped.length - 1]);
  return simplified;
}

export function buildRoundedOrthogonalPath(
  points: Point[],
  borderRadius = DEFAULT_BORDER_RADIUS,
): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  const parts: string[] = [`M ${points[0].x} ${points[0].y}`];

  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 <= 0.5 || len2 <= 0.5) {
      parts.push(`L ${curr.x} ${curr.y}`);
      continue;
    }

    const r = Math.min(borderRadius, len1 / 2, len2 / 2);
    if (r <= 0.5) {
      parts.push(`L ${curr.x} ${curr.y}`);
      continue;
    }

    const enterX = curr.x - (v1x / len1) * r;
    const enterY = curr.y - (v1y / len1) * r;
    const exitX = curr.x + (v2x / len2) * r;
    const exitY = curr.y + (v2y / len2) * r;

    parts.push(`L ${enterX} ${enterY} Q ${curr.x} ${curr.y} ${exitX} ${exitY}`);
  }

  const last = points[points.length - 1];
  parts.push(`L ${last.x} ${last.y}`);
  return parts.join(' ');
}

function pickLabelPosition(points: Point[]): Point {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return points[0];

  const startIdx = points.length >= 4 ? 1 : 0;
  const endIdx = points.length >= 4 ? points.length - 2 : points.length - 1;

  let bestScore = -1;
  let bestMid: Point = {
    x: (points[0].x + points[points.length - 1].x) / 2,
    y: (points[0].y + points[points.length - 1].y) / 2,
  };

  for (let i = startIdx; i < endIdx; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const dx = Math.abs(b.x - a.x);
    const dy = Math.abs(b.y - a.y);
    const len = dx + dy;
    const score = dx >= dy ? len * 1.2 : len;
    if (score > bestScore) {
      bestScore = score;
      bestMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }
  }

  if (bestScore <= 0 && points.length >= 2) {
    let longest = -1;
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
      if (len > longest) {
        longest = len;
        bestMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      }
    }
  }

  return bestMid;
}

function isPolylineClear(points: Point[], blockers: Bounds[]): boolean {
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    for (let j = 0; j < blockers.length; j += 1) {
      if (segmentIntersectsRect(a, b, blockers[j])) {
        return false;
      }
    }
  }
  return true;
}

function mergeSortedCoords(values: number[], pinned: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const merged: number[] = [];

  for (const val of sorted) {
    const isPinned = pinned.some((p) => Math.abs(p - val) <= 0.01);
    if (merged.length === 0) {
      merged.push(val);
      continue;
    }
    const prev = merged[merged.length - 1];
    if (Math.abs(val - prev) <= COORD_MERGE_THRESHOLD) {
      if (isPinned) {
        merged[merged.length - 1] = val;
      }
      continue;
    }
    merged.push(val);
  }

  for (const p of pinned) {
    if (!merged.some((v) => Math.abs(v - p) <= 0.01)) {
      merged.push(p);
    }
  }
  merged.sort((a, b) => a - b);
  return merged;
}

function findCoordIndex(coords: number[], target: number): number {
  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < coords.length; i += 1) {
    const diff = Math.abs(coords[i] - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

interface HeapItem {
  key: number;
  f: number;
}

class MinHeap {
  private items: HeapItem[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: HeapItem): void {
    const items = this.items;
    items.push(item);
    let idx = items.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (items[parent].f <= items[idx].f) break;
      const tmp = items[parent];
      items[parent] = items[idx];
      items[idx] = tmp;
      idx = parent;
    }
  }

  pop(): HeapItem | undefined {
    const items = this.items;
    if (items.length === 0) return undefined;
    const top = items[0];
    const last = items.pop()!;
    if (items.length > 0) {
      items[0] = last;
      let idx = 0;
      while (true) {
        const left = idx * 2 + 1;
        const right = left + 1;
        let smallest = idx;
        if (left < items.length && items[left].f < items[smallest].f) {
          smallest = left;
        }
        if (right < items.length && items[right].f < items[smallest].f) {
          smallest = right;
        }
        if (smallest === idx) break;
        const tmp = items[idx];
        items[idx] = items[smallest];
        items[smallest] = tmp;
        idx = smallest;
      }
    }
    return top;
  }
}

function buildFallbackPath(
  startStub: Point,
  endStub: Point,
  sourcePosition: HandleSide,
  laneOffset: number,
): Point[] {
  if (isHorizontalSide(sourcePosition)) {
    const midX = (startStub.x + endStub.x) / 2 + laneOffset;
    return [
      startStub,
      { x: midX, y: startStub.y },
      { x: midX, y: endStub.y },
      endStub,
    ];
  }
  const midY = (startStub.y + endStub.y) / 2 + laneOffset;
  return [
    startStub,
    { x: startStub.x, y: midY },
    { x: endStub.x, y: midY },
    endStub,
  ];
}

function runSparseAStar(
  startStub: Point,
  endStub: Point,
  sourceDir: 0 | 1,
  targetDir: 0 | 1,
  blockers: Bounds[],
  laneOffset: number,
): Point[] | null {
  const rawXs: number[] = [startStub.x, endStub.x, (startStub.x + endStub.x) / 2 + laneOffset];
  const rawYs: number[] = [startStub.y, endStub.y, (startStub.y + endStub.y) / 2 + laneOffset];

  let minX = Math.min(startStub.x, endStub.x);
  let maxX = Math.max(startStub.x, endStub.x);
  let minY = Math.min(startStub.y, endStub.y);
  let maxY = Math.max(startStub.y, endStub.y);

  for (const b of blockers) {
    rawXs.push(b.left, b.right);
    rawYs.push(b.top, b.bottom);
    if (b.left < minX) minX = b.left;
    if (b.right > maxX) maxX = b.right;
    if (b.top < minY) minY = b.top;
    if (b.bottom > maxY) maxY = b.bottom;
  }

  rawXs.push(minX - OUTER_ROUTE_PAD, maxX + OUTER_ROUTE_PAD);
  rawYs.push(minY - OUTER_ROUTE_PAD, maxY + OUTER_ROUTE_PAD);

  const xs = mergeSortedCoords(rawXs, [startStub.x, endStub.x]);
  const ys = mergeSortedCoords(rawYs, [startStub.y, endStub.y]);
  const nx = xs.length;
  const ny = ys.length;

  const startIx = findCoordIndex(xs, startStub.x);
  const startIy = findCoordIndex(ys, startStub.y);
  const endIx = findCoordIndex(xs, endStub.x);
  const endIy = findCoordIndex(ys, endStub.y);

  const totalStates = nx * ny * 2;
  const encode = (ix: number, iy: number, dir: number) => (iy * nx + ix) * 2 + dir;

  const gScore = new Float64Array(totalStates);
  gScore.fill(Infinity);
  const cameFrom = new Int32Array(totalStates);
  cameFrom.fill(-1);
  const closed = new Uint8Array(totalStates);

  const heap = new MinHeap();
  const heuristic = (ix: number, iy: number) =>
    Math.abs(xs[ix] - xs[endIx]) + Math.abs(ys[iy] - ys[endIy]);

  const startKey = encode(startIx, startIy, sourceDir);
  gScore[startKey] = 0;
  heap.push({ key: startKey, f: heuristic(startIx, startIy) });

  const DIRS: ReadonlyArray<readonly [number, number, 0 | 1]> = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 1],
    [0, -1, 1],
  ];

  let pops = 0;
  let goalKey = -1;

  while (heap.size > 0 && pops < MAX_ASTAR_POPS) {
    const current = heap.pop()!;
    const key = current.key;
    if (closed[key]) continue;
    closed[key] = 1;
    pops += 1;

    const dir = (key & 1) as 0 | 1;
    const cellIdx = key >> 1;
    const iy = Math.floor(cellIdx / nx);
    const ix = cellIdx - iy * nx;

    if (ix === endIx && iy === endIy) {
      goalKey = key;
      break;
    }

    const currX = xs[ix];
    const currY = ys[iy];
    const currG = gScore[key];

    for (let d = 0; d < 4; d += 1) {
      const [dx, dy, nextDir] = DIRS[d];
      const nextIx = ix + dx;
      const nextIy = iy + dy;
      if (nextIx < 0 || nextIx >= nx || nextIy < 0 || nextIy >= ny) continue;

      const nextKey = encode(nextIx, nextIy, nextDir);
      if (closed[nextKey]) continue;

      const nextX = xs[nextIx];
      const nextY = ys[nextIy];
      const a: Point = { x: currX, y: currY };
      const b: Point = { x: nextX, y: nextY };

      let blocked = false;
      for (let j = 0; j < blockers.length; j += 1) {
        if (segmentIntersectsRect(a, b, blockers[j])) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      const stepDist = Math.abs(nextX - currX) + Math.abs(nextY - currY);
      const turnCost = nextDir !== dir ? TURN_PENALTY : 0;
      const goalAlignPenalty =
        nextIx === endIx && nextIy === endIy && nextDir !== targetDir ? TURN_PENALTY * 0.5 : 0;
      const tentativeG = currG + stepDist + turnCost + goalAlignPenalty;

      if (tentativeG < gScore[nextKey]) {
        gScore[nextKey] = tentativeG;
        cameFrom[nextKey] = key;
        heap.push({ key: nextKey, f: tentativeG + heuristic(nextIx, nextIy) });
      }
    }
  }

  if (goalKey === -1) return null;

  const reversed: Point[] = [];
  let cursor = goalKey;
  while (cursor !== -1) {
    const cellIdx = cursor >> 1;
    const iy = Math.floor(cellIdx / nx);
    const ix = cellIdx - iy * nx;
    reversed.push({ x: xs[ix], y: ys[iy] });
    cursor = cameFrom[cursor];
  }
  reversed.reverse();
  return reversed;
}

export function computeOrthogonalEdgePath(
  input: OrthogonalRouteInput,
): OrthogonalRouteResult {
  const {
    sourceId,
    targetId,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    obstacles,
    margin = DEFAULT_MARGIN,
    stubLength = DEFAULT_STUB_LENGTH,
    borderRadius = DEFAULT_BORDER_RADIUS,
    laneOffset = 0,
  } = input;

  const sourcePoint: Point = { x: sourceX, y: sourceY };
  const targetPoint: Point = { x: targetX, y: targetY };
  const startStub = offsetBySide(sourcePoint, sourcePosition, stubLength);
  const endStub = offsetBySide(targetPoint, targetPosition, stubLength);

  const sourceObs = obstacles.find((o) => o.id === sourceId);
  const targetObs = obstacles.find((o) => o.id === targetId);
  const excludedContainerIds = new Set<string>();
  if (sourceObs?.parentContextId) excludedContainerIds.add(sourceObs.parentContextId);
  if (targetObs?.parentContextId) excludedContainerIds.add(targetObs.parentContextId);

  const localBox: Bounds = {
    left: Math.min(sourceX, targetX, startStub.x, endStub.x) - LOCAL_BBOX_PAD,
    top: Math.min(sourceY, targetY, startStub.y, endStub.y) - LOCAL_BBOX_PAD,
    right: Math.max(sourceX, targetX, startStub.x, endStub.x) + LOCAL_BBOX_PAD,
    bottom: Math.max(sourceY, targetY, startStub.y, endStub.y) + LOCAL_BBOX_PAD,
  };

  const activeBlockers: Bounds[] = [];
  for (const obs of obstacles) {
    if (obs.id === sourceId || obs.id === targetId) {
      // Prevent interior routing from cutting backward through the source/target card itself.
      const uninflated = toBounds(obs, 0);
      const clampedStart = clampRectAgainstPoint(uninflated, uninflated, startStub);
      const clamped = clampedStart ? clampRectAgainstPoint(clampedStart, uninflated, endStub) : null;
      if (clamped) activeBlockers.push(clamped);
      continue;
    }

    if (obs.isContainer) {
      if (excludedContainerIds.has(obs.id)) continue;
      const rawBounds = toBounds(obs, 0);
      if (
        pointInsideBoundsInclusive(sourcePoint, rawBounds) ||
        pointInsideBoundsInclusive(targetPoint, rawBounds)
      ) {
        continue;
      }
    }

    const inflated = toBounds(obs, margin);
    if (!boundsOverlap(inflated, localBox)) continue;

    const uninflated = toBounds(obs, 0);
    const afterStart = clampRectAgainstPoint(inflated, uninflated, startStub);
    const finalBounds = afterStart ? clampRectAgainstPoint(afterStart, uninflated, endStub) : null;
    if (finalBounds) activeBlockers.push(finalBounds);
  }

  const srcHoriz = isHorizontalSide(sourcePosition);
  const tgtHoriz = isHorizontalSide(targetPosition);
  const candidates: Point[][] = [];

  if (Math.abs(startStub.x - endStub.x) <= EPS || Math.abs(startStub.y - endStub.y) <= EPS) {
    candidates.push([startStub, endStub]);
  }

  if (srcHoriz && tgtHoriz) {
    const midX = (startStub.x + endStub.x) / 2 + laneOffset;
    candidates.push([
      startStub,
      { x: midX, y: startStub.y },
      { x: midX, y: endStub.y },
      endStub,
    ]);
    candidates.push([startStub, { x: endStub.x, y: startStub.y }, endStub]);
    candidates.push([startStub, { x: startStub.x, y: endStub.y }, endStub]);
  } else if (!srcHoriz && !tgtHoriz) {
    const midY = (startStub.y + endStub.y) / 2 + laneOffset;
    candidates.push([
      startStub,
      { x: startStub.x, y: midY },
      { x: endStub.x, y: midY },
      endStub,
    ]);
    candidates.push([startStub, { x: startStub.x, y: endStub.y }, endStub]);
    candidates.push([startStub, { x: endStub.x, y: startStub.y }, endStub]);
  } else {
    candidates.push([startStub, { x: endStub.x, y: startStub.y }, endStub]);
    candidates.push([startStub, { x: startStub.x, y: endStub.y }, endStub]);
  }

  let routedInterior: Point[] | null = null;
  for (const candidate of candidates) {
    if (isPolylineClear(candidate, activeBlockers)) {
      routedInterior = candidate;
      break;
    }
  }

  if (!routedInterior) {
    routedInterior =
      runSparseAStar(
        startStub,
        endStub,
        srcHoriz ? 0 : 1,
        tgtHoriz ? 0 : 1,
        activeBlockers,
        laneOffset,
      ) ?? buildFallbackPath(startStub, endStub, sourcePosition, laneOffset);
  }

  const points = simplifyOrthogonalPoints([
    sourcePoint,
    startStub,
    ...routedInterior,
    endStub,
    targetPoint,
  ]);
  const path = buildRoundedOrthogonalPath(points, borderRadius);
  const labelPos = pickLabelPosition(points);

  return {
    path,
    points,
    labelX: labelPos.x,
    labelY: labelPos.y,
  };
}
