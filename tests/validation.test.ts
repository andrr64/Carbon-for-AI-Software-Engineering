import { describe, expect, it } from 'vitest';
import type { VcmNode, VcmProject } from '../src/shared/types';
import {
  buildDesignFilename,
  checkRoleMismatch,
  generateUniqueSlugCode,
  isValidCanvasConnection,
  resolveVerticalSlice,
  slugify,
} from '../src/shared/validation';

describe('validation & slug helpers', () => {
  it('generates clean slugs and collision-free 3-digit codes', () => {
    expect(slugify('Halaman Kasir Utama!')).toBe('halaman-kasir-utama');
    expect(slugify('   ')).toBe('halaman');

    const code = generateUniqueSlugCode(['100', '101']);
    expect(code).toMatch(/^\d{3}$/);
    expect(code).not.toBe('100');
    expect(code).not.toBe('101');

    expect(buildDesignFilename('Halaman Kasir', '482', 1)).toBe('halaman-kasir-482-01.png');
    expect(buildDesignFilename('Halaman Kasir', '482', 12)).toBe('halaman-kasir-482-12.png');
  });

  it('detects Role mismatch warnings between Page and Endpoint', () => {
    const roles = [
      { id: 'r_admin', name: 'Admin', description: '' },
      { id: 'r_kasir', name: 'Kasir', description: '' },
    ];

    const warnPublicToPrivate = checkRoleMismatch(
      { visibility: 'public', allRoles: true, roleIds: [] },
      { visibility: 'private', allRoles: false, roleIds: ['r_admin'] },
      roles,
      'id',
    );
    expect(warnPublicToPrivate.hasWarning).toBe(true);

    const warnDisallowed = checkRoleMismatch(
      { visibility: 'private', allRoles: false, roleIds: ['r_kasir'] },
      { visibility: 'private', allRoles: false, roleIds: ['r_admin'] },
      roles,
      'en',
    );
    expect(warnDisallowed.hasWarning).toBe(true);
    expect(warnDisallowed.reason).toContain('Kasir');

    const okAllRoles = checkRoleMismatch(
      { visibility: 'private', allRoles: false, roleIds: ['r_kasir'] },
      { visibility: 'private', allRoles: true, roleIds: [] },
      roles,
      'id',
    );
    expect(okAllRoles.hasWarning).toBe(false);

    const okPublicEndpoint = checkRoleMismatch(
      { visibility: 'private', allRoles: false, roleIds: ['r_kasir'] },
      { visibility: 'public', allRoles: true, roleIds: [] },
      roles,
      'id',
    );
    expect(okPublicEndpoint.hasWarning).toBe(false);
  });

  it('allows Page -> Endpoint, Page -> Bounded Context, and Database <-> Database, while rejecting Endpoint -> Database', () => {
    const page: VcmNode = {
      id: 'p1',
      type: 'page',
      position: { x: 0, y: 0 },
      data: {
        kind: 'page',
        name: 'Page 1',
        slugCode: '123',
        description: '',
        access: { visibility: 'public', allRoles: true, roleIds: [] },
        images: [],
      },
    };
    const bc: VcmNode = {
      id: 'bc1',
      type: 'bounded_context',
      position: { x: 540, y: 0 },
      data: { kind: 'bounded_context', name: 'Transaksi', description: '', color: '#6366f1' },
    };
    const ep: VcmNode = {
      id: 'e1',
      type: 'endpoint',
      position: { x: 600, y: 0 },
      data: {
        kind: 'endpoint',
        name: 'Ep 1',
        boundedContextId: null,
        crud: ['create'],
        access: { visibility: 'public', allRoles: true, roleIds: [] },
        description: '',
        validationRules: '',
        expectedResult: '',
      },
    };
    const db1: VcmNode = {
      id: 'd1',
      type: 'database',
      position: { x: 1300, y: 0 },
      data: { kind: 'database', name: 'orders', description: '', columns: [] },
    };
    const db2: VcmNode = {
      id: 'd2',
      type: 'database',
      position: { x: 1300, y: 200 },
      data: { kind: 'database', name: 'products', description: '', columns: [] },
    };

    const page2: VcmNode = {
      id: 'p2',
      type: 'page',
      position: { x: 0, y: 200 },
      data: {
        kind: 'page',
        name: 'Page 2',
        slugCode: '124',
        description: '',
        access: { visibility: 'public', allRoles: true, roleIds: [] },
        images: [],
      },
    };
    const pc1: VcmNode = {
      id: 'pc1',
      type: 'page_context',
      position: { x: 200, y: 200 },
      data: { kind: 'page_context', name: 'Admin', description: '', color: '#0369a1' },
    };
    const childPage: VcmNode = {
      id: 'p_child',
      type: 'page',
      position: { x: 220, y: 260 },
      data: {
        kind: 'page',
        name: 'Admin Home',
        slugCode: '125',
        pageContextId: 'pc1',
        description: '',
        access: { visibility: 'public', allRoles: true, roleIds: [] },
        images: [],
      },
    };

    expect(isValidCanvasConnection(page, page2, [])).toEqual({
      valid: true,
      kind: 'page_to_page',
    });
    expect(isValidCanvasConnection(page, pc1, [])).toEqual({
      valid: true,
      kind: 'page_to_page_context',
    });
    expect(
      isValidCanvasConnection(page, pc1, [
        {
          id: 'edge_p2pc',
          source: 'p1',
          target: 'pc1',
          kind: 'page_to_page_context',
          label: 'Buka Admin',
        },
      ]).valid,
    ).toBe(false);
    expect(isValidCanvasConnection(childPage, pc1, []).valid).toBe(false);
    expect(isValidCanvasConnection(pc1, page, []).valid).toBe(false);
    expect(
      isValidCanvasConnection(page, page2, [
        { id: 'edge_p2p', source: 'p1', target: 'p2', kind: 'page_to_page', label: 'Navbar' },
      ]).valid,
    ).toBe(false);
    expect(isValidCanvasConnection(page, ep, [])).toEqual({ valid: true, kind: 'page_to_endpoint' });
    expect(isValidCanvasConnection(page, bc, [])).toEqual({ valid: true, kind: 'page_to_context' });
    expect(isValidCanvasConnection(db1, db2, [])).toEqual({
      valid: true,
      kind: 'database_relation',
    });

    // Endpoint -> Database must be rejected (AI maps DB automatically via SCHEMA.md)
    expect(isValidCanvasConnection(ep, db1, []).valid).toBe(false);
    expect(isValidCanvasConnection(page, db1, []).valid).toBe(false);
    expect(isValidCanvasConnection(ep, page, []).valid).toBe(false);

    expect(
      isValidCanvasConnection(page, bc, [
        { id: 'edge1', source: 'p1', target: 'bc1', kind: 'page_to_context', status: 'todo' },
      ]).valid,
    ).toBe(false);
  });

  it('resolves both page_to_endpoint and page_to_context vertical slices', () => {
    const project: VcmProject = {
      version: 1,
      createdAt: '',
      updatedAt: '',
      prd: {
        projectName: 'Toko',
        description: '',
        language: 'id',
        techStackPreset: '',
        techStackCustom: '',
        visualTheme: { primaryColor: '#2563eb', style: 'Modern', notes: '' },
        roles: [{ id: 'r1', name: 'Kasir', description: '' }],
      },
      nodes: [
        {
          id: 'p1',
          type: 'page',
          position: { x: 0, y: 0 },
          data: {
            kind: 'page',
            name: 'Halaman Kasir',
            slugCode: '482',
            description: '',
            access: { visibility: 'private', allRoles: false, roleIds: ['r1'] },
            images: [],
          },
        },
        {
          id: 'bc1',
          type: 'bounded_context',
          position: { x: 560, y: 0 },
          data: { kind: 'bounded_context', name: 'Transaksi', description: '', color: '#6366f1' },
        },
        {
          id: 'e1',
          type: 'endpoint',
          position: { x: 600, y: 50 },
          data: {
            kind: 'endpoint',
            name: 'Buat Transaksi',
            boundedContextId: 'bc1',
            crud: ['create', 'update'],
            access: { visibility: 'private', allRoles: false, roleIds: ['r1'] },
            description: '',
            validationRules: '',
            expectedResult: '',
          },
        },
      ],
      edges: [
        { id: 's1', source: 'p1', target: 'e1', kind: 'page_to_endpoint', status: 'in_progress' },
        { id: 's2', source: 'p1', target: 'bc1', kind: 'page_to_context', status: 'todo' },
      ],
    };

    const epSlice = resolveVerticalSlice(project, 's1');
    expect(epSlice?.kind).toBe('page_to_endpoint');
    if (epSlice?.kind === 'page_to_endpoint') {
      expect(epSlice.boundedContext?.data.name).toBe('Transaksi');
      expect(epSlice.mismatch.hasWarning).toBe(false);
    }

    const ctxSlice = resolveVerticalSlice(project, 's2');
    expect(ctxSlice?.kind).toBe('page_to_context');
    if (ctxSlice?.kind === 'page_to_context') {
      expect(ctxSlice.boundedContext.data.name).toBe('Transaksi');
      expect(ctxSlice.childEndpoints.map((e) => e.data.name)).toEqual(['Buat Transaksi']);
      expect(ctxSlice.mismatch.hasWarning).toBe(false);
    }
  });
});
