import { describe, expect, it } from 'vitest';
import { sanitizeLoadedProject } from '../electron/projectFs';
import {
  createDefaultEndpointPagination,
  getActiveEndpointPagination,
  sanitizeEndpointPagination,
} from '../src/shared/endpointPagination';
import { generateArchitectureMarkdown } from '../src/shared/generators';
import { diffProjectHistoryEvents } from '../src/shared/projectHistory';
import {
  generateBuildEndpointPrompt,
  generateBuildPagePrompt,
  generateBuildServerContextPrompt,
  generateFeatureSlicePrompt,
} from '../src/shared/prompts';
import { NEXTJS_PRISMA_PRESET } from '../src/shared/stackMode';
import type { EndpointNodeData, VcmNode, VcmProject } from '../src/shared/types';
import { useProjectStore } from '../src/store/useProjectStore';

function makePaginationProject(): VcmProject {
  return {
    version: 2,
    createdAt: '2026-12-27T00:00:00Z',
    updatedAt: '2026-12-27T00:00:00Z',
    prd: {
      projectName: 'TokoTest',
      description: 'Pagination test',
      language: 'id',
      techStackPreset: NEXTJS_PRISMA_PRESET,
      techStackCustom: '',
      visualTheme: { primaryColor: '#2563eb', style: 'Modern', notes: '' },
      roles: [],
    },
    nodes: [
      {
        id: 'p1',
        type: 'page',
        position: { x: 0, y: 0 },
        data: {
          kind: 'page',
          name: 'Daftar Produk',
          slugCode: '101',
          description: 'Lihat katalog barang',
          access: { visibility: 'public', allRoles: true, roleIds: [] },
          images: [],
        },
      },
      {
        id: 'bc1',
        type: 'bounded_context',
        position: { x: 500, y: 0 },
        data: {
          kind: 'bounded_context',
          name: 'Produk',
          description: 'Katalog produk',
          color: '#4f46e5',
        },
      },
      {
        id: 'ep1',
        type: 'endpoint',
        position: { x: 540, y: 80 },
        data: {
          kind: 'endpoint',
          name: 'Ambil Daftar Produk',
          boundedContextId: 'bc1',
          crud: ['read'],
          access: { visibility: 'public', allRoles: true, roleIds: [] },
          description: 'Ambil daftar produk terbaru',
          validationRules: '',
          expectedResult: 'List produk',
          pagination: {
            enabled: true,
            style: 'offset',
            defaultLimit: 15,
            maxLimit: 50,
          },
        },
      },
    ],
    edges: [
      { id: 'e_slice', source: 'p1', target: 'ep1', kind: 'page_to_endpoint', status: 'todo' },
      { id: 'e_ctx', source: 'p1', target: 'bc1', kind: 'page_to_context', status: 'todo' },
    ],
  };
}

describe('endpoint pagination', () => {
  it('sanitizes bounds, defaults, and requires read CRUD to be active', () => {
    expect(sanitizeEndpointPagination(undefined)).toBeUndefined();
    expect(sanitizeEndpointPagination({ enabled: false, style: 'offset' })).toBeUndefined();

    expect(createDefaultEndpointPagination('cursor')).toEqual({
      enabled: true,
      style: 'cursor',
      defaultLimit: 20,
      maxLimit: 100,
    });

    expect(
      sanitizeEndpointPagination({
        enabled: true,
        style: 'unknown',
        defaultLimit: 999,
        maxLimit: 9999,
      }),
    ).toEqual({
      enabled: true,
      style: 'offset',
      defaultLimit: 500,
      maxLimit: 500,
    });

    expect(
      sanitizeEndpointPagination({
        enabled: true,
        style: 'cursor',
        defaultLimit: 80,
        maxLimit: 30,
      }),
    ).toEqual({
      enabled: true,
      style: 'cursor',
      defaultLimit: 30,
      maxLimit: 30,
    });

    expect(
      getActiveEndpointPagination({
        crud: ['create'],
        pagination: createDefaultEndpointPagination('offset'),
      }),
    ).toBeNull();
    expect(
      getActiveEndpointPagination({
        crud: ['read'],
        pagination: createDefaultEndpointPagination('cursor'),
      })?.style,
    ).toBe('cursor');
  });

  it('persists pagination on read endpoints and strips it when read is absent', () => {
    const proj = makePaginationProject();
    const loaded = sanitizeLoadedProject(proj)!;
    const ep = loaded.nodes.find((n) => n.id === 'ep1') as VcmNode<EndpointNodeData>;
    expect(ep.data.pagination).toEqual({
      enabled: true,
      style: 'offset',
      defaultLimit: 15,
      maxLimit: 50,
    });

    const withoutRead = structuredClone(proj);
    (withoutRead.nodes.find((n) => n.id === 'ep1') as VcmNode<EndpointNodeData>).data.crud = [
      'create',
    ];
    const sanitizedNoRead = sanitizeLoadedProject(withoutRead)!;
    expect(
      (sanitizedNoRead.nodes.find((n) => n.id === 'ep1') as VcmNode<EndpointNodeData>).data
        .pagination,
    ).toBeUndefined();
  });

  it('emits strict pagination contract in ARCHITECTURE.md, prompts, and logs history', () => {
    const proj = makePaginationProject();
    const arch = generateArchitectureMarkdown(proj);
    expect(arch).toContain('Pagination (Strict):');
    expect(arch).toContain('?page >= 1, ?limit 1..50, default 15');
    expect(arch).toContain('totalPages');

    const sliceEp = generateFeatureSlicePrompt(proj, 'e_slice');
    const sliceCtx = generateFeatureSlicePrompt(proj, 'e_ctx');
    const buildEp = generateBuildEndpointPrompt(proj, 'ep1');
    const buildCtx = generateBuildServerContextPrompt(proj, 'bc1');
    const buildPage = generateBuildPagePrompt(proj, 'p1');

    for (const p of [sliceEp, sliceCtx, buildEp, buildCtx]) {
      expect(p).toContain('Strict Pagination Contract (Offset):');
      expect(p).toContain('.max(50).default(15)');
      expect(p).toContain('take: limit');
      expect(p).toContain('orderBy');
      expect(p).toContain('meta: { page, limit, total, totalPages, hasNext, hasPrev }');
    }

    expect(buildPage).toContain('Pagination: Strict Offset Pagination');
    expect(sliceEp).not.toMatch(/\b(GET|POST|PUT|DELETE)\b/);
    expect(sliceCtx).not.toMatch(/\b(GET|POST|PUT|DELETE)\b/);

    // Switch to cursor mode and verify prompt + history event
    const cursorProj = structuredClone(proj);
    (cursorProj.nodes.find((n) => n.id === 'ep1') as VcmNode<EndpointNodeData>).data.pagination = {
      enabled: true,
      style: 'cursor',
      defaultLimit: 10,
      maxLimit: 40,
    };
    const cursorEpPrompt = generateBuildEndpointPrompt(cursorProj, 'ep1');
    expect(cursorEpPrompt).toContain('Strict Pagination Contract (Cursor):');
    expect(cursorEpPrompt).toContain('nextCursor');
    expect(cursorEpPrompt).toContain('.max(40).default(10)');

    const events = diffProjectHistoryEvents(proj, cursorProj, '2026-12-27T10:00:00Z');
    expect(events.some((e) => e.type === 'endpoint.params_updated')).toBe(true);
  });
});

describe('useProjectStore endpoint pagination toggle lifecycle', () => {
  it('enables, updates, preserves on unrelated edits, disables, and strips on read removal', () => {
    const project = makePaginationProject();
    const epNode = project.nodes.find((n) => n.id === 'ep1') as VcmNode<EndpointNodeData>;
    delete epNode.data.pagination;

    useProjectStore.setState({
      folderPath: null,
      project,
      selectedNodeId: null,
      selectedEdgeId: null,
    });

    const getEp = () =>
      useProjectStore
        .getState()
        .project!.nodes.find((n) => n.id === 'ep1') as VcmNode<EndpointNodeData>;

    // 1. Enable pagination
    useProjectStore
      .getState()
      .updateEndpointData('ep1', { pagination: createDefaultEndpointPagination('offset') });
    expect(getEp().data.pagination).toEqual({
      enabled: true,
      style: 'offset',
      defaultLimit: 20,
      maxLimit: 100,
    });

    // 2. Update pagination config & verify unrelated edit keeps it intact
    useProjectStore.getState().updateEndpointData('ep1', {
      pagination: { enabled: true, style: 'cursor', defaultLimit: 10, maxLimit: 40 },
    });
    expect(getEp().data.pagination).toEqual({
      enabled: true,
      style: 'cursor',
      defaultLimit: 10,
      maxLimit: 40,
    });

    useProjectStore.getState().updateEndpointData('ep1', { name: 'Daftar Produk v2' });
    expect(getEp().data.name).toBe('Daftar Produk v2');
    expect(getEp().data.pagination).toEqual({
      enabled: true,
      style: 'cursor',
      defaultLimit: 10,
      maxLimit: 40,
    });

    // 3. Disable pagination via explicit { pagination: undefined }
    useProjectStore.getState().updateEndpointData('ep1', { pagination: undefined });
    expect(getEp().data.pagination).toBeUndefined();
    expect(getActiveEndpointPagination(getEp().data)).toBeNull();

    // 4. Re-enable then remove 'read' CRUD -> pagination must clear
    useProjectStore
      .getState()
      .updateEndpointData('ep1', { pagination: createDefaultEndpointPagination('offset') });
    expect(getActiveEndpointPagination(getEp().data)?.style).toBe('offset');
    useProjectStore.getState().updateEndpointData('ep1', { crud: ['create'] });
    expect(getEp().data.pagination).toBeUndefined();
    expect(getActiveEndpointPagination(getEp().data)).toBeNull();
  });
});
