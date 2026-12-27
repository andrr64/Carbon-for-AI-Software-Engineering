import { describe, expect, it } from 'vitest';
import {
  buildRoundedOrthogonalPath,
  computeOrthogonalEdgePath,
  segmentIntersectsRect,
  type ObstacleRect,
  type Point,
} from '../src/shared/edgeRouting';

function assertOrthogonal(points: Point[]): void {
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    expect(dx <= 0.5 || dy <= 0.5).toBe(true);
  }
}

function assertAvoidsRect(points: Point[], rect: ObstacleRect, margin = 0): void {
  const bounds = {
    left: rect.x - margin,
    top: rect.y - margin,
    right: rect.x + rect.width + margin,
    bottom: rect.y + rect.height + margin,
  };
  for (let i = 0; i < points.length - 1; i += 1) {
    expect(segmentIntersectsRect(points[i], points[i + 1], bounds)).toBe(false);
  }
}

describe('edgeRouting', () => {
  it('routes unobstructed horizontal edge orthogonally with rounded corners', () => {
    const result = computeOrthogonalEdgePath({
      sourceId: 'a',
      targetId: 'b',
      sourceX: 260,
      sourceY: 160,
      targetX: 600,
      targetY: 280,
      sourcePosition: 'right',
      targetPosition: 'left',
      obstacles: [
        { id: 'a', x: 20, y: 100, width: 240, height: 120 },
        { id: 'b', x: 600, y: 220, width: 240, height: 120 },
      ],
    });

    assertOrthogonal(result.points);
    expect(result.points[0]).toEqual({ x: 260, y: 160 });
    expect(result.points[result.points.length - 1]).toEqual({ x: 600, y: 280 });
    expect(result.path).toMatch(/^M /);
    expect(result.path).toContain(' Q ');
    expect(result.labelX).toBeGreaterThan(260);
    expect(result.labelX).toBeLessThan(600);
  });

  it('routes around blocking container like karyawan between Login and IAM', () => {
    const karyawan: ObstacleRect = {
      id: 'ctx_karyawan',
      x: 340,
      y: 120,
      width: 600,
      height: 260,
      isContainer: true,
    };
    const result = computeOrthogonalEdgePath({
      sourceId: 'page_login',
      targetId: 'ctx_iam',
      sourceX: 260,
      sourceY: 240,
      targetX: 1020,
      targetY: 560,
      sourcePosition: 'right',
      targetPosition: 'left',
      obstacles: [
        { id: 'page_login', x: 20, y: 180, width: 240, height: 120 },
        karyawan,
        { id: 'ctx_iam', x: 1020, y: 420, width: 420, height: 280, isContainer: true },
      ],
    });

    assertOrthogonal(result.points);
    assertAvoidsRect(result.points, karyawan, 1);
  });

  it('allows child node to exit its own parent container while avoiding sibling cards', () => {
    const parentCtx: ObstacleRect = {
      id: 'ctx_karyawan',
      x: 320,
      y: 100,
      width: 640,
      height: 280,
      isContainer: true,
    };
    const siblingCard: ObstacleRect = {
      id: 'page_tambah',
      x: 680,
      y: 180,
      width: 240,
      height: 140,
      parentContextId: 'ctx_karyawan',
    };
    const result = computeOrthogonalEdgePath({
      sourceId: 'page_unit',
      targetId: 'ctx_iam',
      sourceX: 600,
      sourceY: 250,
      targetX: 1060,
      targetY: 250,
      sourcePosition: 'right',
      targetPosition: 'left',
      obstacles: [
        parentCtx,
        {
          id: 'page_unit',
          x: 360,
          y: 180,
          width: 240,
          height: 140,
          parentContextId: 'ctx_karyawan',
        },
        siblingCard,
        { id: 'ctx_iam', x: 1060, y: 180, width: 320, height: 200, isContainer: true },
      ],
    });

    assertOrthogonal(result.points);
    assertAvoidsRect(result.points, siblingCard, 1);
  });

  it('routes vertical database relations around intervening tables', () => {
    const middleTable: ObstacleRect = {
      id: 'tbl_mid',
      x: 80,
      y: 260,
      width: 256,
      height: 160,
    };
    const result = computeOrthogonalEdgePath({
      sourceId: 'tbl_top',
      targetId: 'tbl_bottom',
      sourceX: 208,
      sourceY: 180,
      targetX: 208,
      targetY: 500,
      sourcePosition: 'bottom',
      targetPosition: 'top',
      obstacles: [
        { id: 'tbl_top', x: 80, y: 40, width: 256, height: 140 },
        middleTable,
        { id: 'tbl_bottom', x: 80, y: 500, width: 256, height: 140 },
      ],
    });

    assertOrthogonal(result.points);
    assertAvoidsRect(result.points, middleTable, 1);
  });

  it('separates parallel edges using laneOffset', () => {
    const baseInput = {
      sourceId: 'a',
      targetId: 'b',
      sourceX: 260,
      sourceY: 160,
      targetX: 600,
      targetY: 280,
      sourcePosition: 'right' as const,
      targetPosition: 'left' as const,
      obstacles: [
        { id: 'a', x: 20, y: 100, width: 240, height: 120 },
        { id: 'b', x: 600, y: 220, width: 240, height: 120 },
      ],
    };

    const leftLane = computeOrthogonalEdgePath({ ...baseInput, laneOffset: -18 });
    const rightLane = computeOrthogonalEdgePath({ ...baseInput, laneOffset: 18 });

    expect(leftLane.points[2].x).toBeLessThan(rightLane.points[2].x);
    expect(buildRoundedOrthogonalPath(leftLane.points, 10)).not.toBe(
      buildRoundedOrthogonalPath(rightLane.points, 10),
    );
  });
});
