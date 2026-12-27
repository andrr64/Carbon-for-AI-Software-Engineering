import { describe, expect, it } from 'vitest';
import { sanitizeLoadedProject } from '../electron/projectFs';
import {
  CTX_COL_GAP,
  CTX_COL_PITCH,
  CTX_ROW_GAP,
  PAGE_CTX_COL_PITCH,
  PAGE_CTX_ROW_GAP,
} from '../src/shared/canvasGrid';
import {
  findDuplicateEndpointPaths,
  normalizeApiPrefix,
  resolveEndpointHierarchy,
  wouldCreateEndpointCycle,
} from '../src/shared/endpointRoutes';
import { generateAllProjectFiles } from '../src/shared/generators';
import { resolvePageHierarchy, wouldCreatePageCycle } from '../src/shared/pageRoutes';
import { diffProjectHistoryEvents } from '../src/shared/projectHistory';
import { PROJECT_PATHS } from '../src/shared/projectStructure';
import {
  generateBuildPagePrompt,
  generateFeatureSlicePrompt,
  generatePageNavigationPrompt,
} from '../src/shared/prompts';
import { NEXTJS_PRISMA_PRESET } from '../src/shared/stackMode';
import type {
  BoundedContextNodeData,
  EndpointNodeData,
  PageContextNodeData,
  PageNodeData,
  VcmNode,
  VcmProject,
} from '../src/shared/types';
import { isValidCanvasConnection } from '../src/shared/validation';
import { useProjectStore } from '../src/store/useProjectStore';

function makePage(
  id: string,
  name: string,
  pos: { x: number; y: number },
  overrides?: Partial<PageNodeData>,
): VcmNode<PageNodeData> {
  return {
    id,
    type: 'page',
    position: pos,
    data: {
      kind: 'page',
      name,
      slugCode: '101',
      description: '',
      access: { visibility: 'public', allRoles: true, roleIds: [] },
      images: [],
      ...overrides,
    },
  };
}

function makeEndpoint(
  id: string,
  name: string,
  pos: { x: number; y: number },
  overrides?: Partial<EndpointNodeData>,
): VcmNode<EndpointNodeData> {
  return {
    id,
    type: 'endpoint',
    position: pos,
    data: {
      kind: 'endpoint',
      name,
      boundedContextId: null,
      crud: ['read'],
      access: { visibility: 'public', allRoles: true, roleIds: [] },
      description: '',
      validationRules: '',
      expectedResult: '',
      ...overrides,
    },
  };
}

function makeProject(nodes: VcmNode[], edges: VcmProject['edges'] = []): VcmProject {
  return {
    version: 2,
    createdAt: '2026-12-27T00:00:00Z',
    updatedAt: '2026-12-27T00:00:00Z',
    prd: {
      projectName: 'NodeHierarchyApp',
      description: 'Node/edge parent-child hierarchy demo',
      language: 'id',
      techStackPreset: NEXTJS_PRISMA_PRESET,
      techStackCustom: '',
      visualTheme: { primaryColor: '#0369a1', style: 'minimal-saas', mode: 'light', notes: '' },
      roles: [],
    },
    nodes,
    edges,
  };
}

describe('bounded context generous spacing', () => {
  it('provides ample horizontal and vertical gaps so edge labels do not collide with neighboring cards', () => {
    expect(CTX_COL_GAP).toBeGreaterThanOrEqual(96);
    expect(CTX_ROW_GAP).toBeGreaterThanOrEqual(48);
    expect(PAGE_CTX_ROW_GAP).toBeGreaterThanOrEqual(56);
    expect(CTX_COL_PITCH).toBe(240 + CTX_COL_GAP);
    expect(PAGE_CTX_COL_PITCH).toBe(240 + CTX_COL_GAP);
  });
});

describe('node/edge-based parent-child hierarchy (no spatial grid rule)', () => {
  it('keeps side-by-side nodes completely separate when no parent-child link exists', () => {
    const nodes: VcmNode[] = [
      makePage('p1', 'Produk', { x: 40, y: 80 }),
      makePage('p2', 'Pesanan', { x: 40 + PAGE_CTX_COL_PITCH, y: 80 }),
      makeEndpoint('e1', 'Produk', { x: 600, y: 80 }),
      makeEndpoint('e2', 'Pesanan', { x: 600 + CTX_COL_PITCH, y: 80 }),
    ];

    const pMap = resolvePageHierarchy(nodes);
    expect(pMap.get('p1')?.fullUrl).toBe('/produk');
    expect(pMap.get('p2')?.fullUrl).toBe('/pesanan');
    expect(pMap.get('p2')?.parentPageId).toBeNull();

    const eMap = resolveEndpointHierarchy(nodes);
    expect(eMap.get('e1')?.fullPath).toBe('/api/produk');
    expect(eMap.get('e2')?.fullPath).toBe('/api/pesanan');
    expect(eMap.get('e2')?.parentEndpointId).toBeNull();
  });

  it('syncs Page parentPageId <-> page_to_page (isChildRoute) 2-way, prevents cycles, and cleans up on delete', async () => {
    const p1 = makePage('p1', 'Produk', { x: 40, y: 80 });
    const p2 = makePage('p2', 'Detail', { x: 40 + PAGE_CTX_COL_PITCH, y: 80 }, { routePath: ':id' });
    const p3 = makePage('p3', 'Ulasan', { x: 40 + PAGE_CTX_COL_PITCH * 2, y: 80 });
    const proj = makeProject([p1, p2, p3]);

    useProjectStore.setState({
      folderPath: null,
      project: proj,
      selectedNodeId: null,
      selectedEdgeId: null,
    });
    const store = useProjectStore.getState();

    // Connect p1 -> p2 as regular nav first
    const navRes = store.connectNodes('p1', 'p2');
    expect(navRes.ok).toBe(true);
    const navEdgeId = useProjectStore.getState().selectedEdgeId!;
    expect(resolvePageHierarchy(useProjectStore.getState().project!.nodes).get('p2')?.fullUrl).toBe(
      '/:id',
    );

    // Toggle edge to Sub-halaman -> sets parentPageId & nests route
    store.setPageLinkChildRoute(navEdgeId, true);
    let state = useProjectStore.getState().project!;
    expect((state.nodes.find((n) => n.id === 'p2') as VcmNode<PageNodeData>).data.parentPageId).toBe('p1');
    expect(resolvePageHierarchy(state.nodes).get('p2')?.fullUrl).toBe('/produk/:id');

    // Inspector dropdown sets p3 parentPageId = p2 -> creates edge automatically (multi-level chain!)
    await store.updatePageData('p3', { parentPageId: 'p2' });
    state = useProjectStore.getState().project!;
    expect(resolvePageHierarchy(state.nodes).get('p3')?.fullUrl).toBe('/produk/:id/ulasan');
    expect(
      state.edges.some(
        (e) => e.kind === 'page_to_page' && e.source === 'p2' && e.target === 'p3' && e.isChildRoute,
      ),
    ).toBe(true);

    // Cycle check prevents p1 -> parent p3
    expect(wouldCreatePageCycle(state.nodes, 'p1', 'p3')).toBe(true);
    await store.updatePageData('p1', { parentPageId: 'p3' });
    expect(
      (useProjectStore.getState().project!.nodes.find((n) => n.id === 'p1') as VcmNode<PageNodeData>)
        .data.parentPageId,
    ).toBeFalsy();

    // Deleting p2 clears p3.parentPageId
    await store.deleteNode('p2');
    state = useProjectStore.getState().project!;
    expect(
      (state.nodes.find((n) => n.id === 'p3') as VcmNode<PageNodeData>).data.parentPageId,
    ).toBeNull();
    expect(resolvePageHierarchy(state.nodes).get('p3')?.fullUrl).toBe('/ulasan');
  });

  it('syncs Endpoint parentEndpointId <-> endpoint_to_endpoint 2-way, checks cycles, validates CRUD duplicates, and cleans on delete', async () => {
    expect(normalizeApiPrefix('/api/v1/shop')).toBe('v1/shop');
    const bc: VcmNode<BoundedContextNodeData> = {
      id: 'bc_shop',
      type: 'bounded_context',
      position: { x: 600, y: 80 },
      data: { kind: 'bounded_context', name: 'Toko', routePrefix: 'api/shop', description: '', color: '#4f46e5' },
    };
    const e1 = makeEndpoint('e1', 'Produk', { x: 628, y: 144 }, { boundedContextId: 'bc_shop', crud: ['read'] });
    const e2 = makeEndpoint('e2', 'Detail', { x: 972, y: 144 }, { boundedContextId: 'bc_shop', routePath: ':id', crud: ['read'] });
    const e3 = makeEndpoint('e3', 'Ubah', { x: 972, y: 336 }, { boundedContextId: 'bc_shop', routePath: ':id', crud: ['update'] });
    const e4 = makeEndpoint('e4', 'Duplikat', { x: 972, y: 528 }, { boundedContextId: 'bc_shop', routePath: ':id', crud: ['read'] });

    expect(isValidCanvasConnection(e1, e2, [])).toEqual({
      valid: true,
      kind: 'endpoint_to_endpoint',
    });

    useProjectStore.setState({
      folderPath: null,
      project: makeProject([bc, e1, e2, e3, e4]),
      selectedNodeId: null,
      selectedEdgeId: null,
    });
    const store = useProjectStore.getState();

    // Connect e1 -> e2 (canvas edge)
    const conn = store.connectNodes('e1', 'e2');
    expect(conn.ok).toBe(true);
    const e1ToE2Id = useProjectStore.getState().selectedEdgeId!;

    // Inspector dropdown sets e3 & e4 parent = e1
    store.updateEndpointData('e3', { parentEndpointId: 'e1' });
    store.updateEndpointData('e4', { parentEndpointId: 'e1' });

    const state = useProjectStore.getState().project!;
    const epMap = resolveEndpointHierarchy(state.nodes);
    expect(epMap.get('e1')?.fullPath).toBe('/api/shop/produk');
    expect(epMap.get('e2')?.fullPath).toBe('/api/shop/produk/:id');
    expect(epMap.get('e3')?.fullPath).toBe('/api/shop/produk/:id');

    const dupes = findDuplicateEndpointPaths(state.nodes);
    expect(dupes.get('/api/shop/produk/:id')).toEqual(expect.arrayContaining(['e2', 'e4']));
    expect(dupes.get('/api/shop/produk/:id')).not.toContain('e3');

    // Cycle prevented
    expect(wouldCreateEndpointCycle(state.nodes, 'e1', 'e2')).toBe(true);
    expect(store.connectNodes('e2', 'e1').ok).toBe(false);

    // Deleting edge clears parentEndpointId on e2
    store.deleteEdge(e1ToE2Id);
    const afterDelEdge = useProjectStore.getState().project!;
    expect(
      (afterDelEdge.nodes.find((n) => n.id === 'e2') as VcmNode<EndpointNodeData>).data
        .parentEndpointId,
    ).toBeNull();
  });

  it('persists parent IDs, isChildRoute, endpoint_to_endpoint, logs route diffs, and emits specs & prompts cleanly', () => {
    const ctxPage: VcmNode<PageContextNodeData> = {
      id: 'pc_app',
      type: 'page_context',
      position: { x: 40, y: 80 },
      data: { kind: 'page_context', name: 'App', description: '', color: '#0369a1' },
    };
    const bc: VcmNode<BoundedContextNodeData> = {
      id: 'bc1',
      type: 'bounded_context',
      position: { x: 600, y: 80 },
      data: { kind: 'bounded_context', name: 'Produk', routePrefix: '../api/katalog', description: '', color: '#4f46e5' },
    };
    const p1 = makePage('p1', 'Produk', { x: 68, y: 154 }, { pageContextId: 'pc_app' });
    const p2 = makePage('p2', 'Detail', { x: 412, y: 154 }, { pageContextId: 'pc_app', parentPageId: 'p1', routePath: ':id' });
    const e1 = makeEndpoint('e1', 'Item', { x: 628, y: 144 }, { boundedContextId: 'bc1' });
    const e2 = makeEndpoint('e2', 'Stok', { x: 972, y: 144 }, { boundedContextId: 'bc1', parentEndpointId: 'e1', routePath: '../stok/:id' });

    const project = makeProject(
      [ctxPage, p1, p2, bc, e1, e2],
      [
        { id: 'nav_sub', source: 'p1', target: 'p2', kind: 'page_to_page', isChildRoute: true, label: 'Lihat Detail' },
        { id: 'ep_sub', source: 'e1', target: 'e2', kind: 'endpoint_to_endpoint', label: 'Cek Stok' },
        { id: 'sl1', source: 'p2', target: 'e2', kind: 'page_to_endpoint', status: 'todo' },
      ],
    );

    const sanitized = sanitizeLoadedProject(JSON.parse(JSON.stringify(project)))!;
    expect((sanitized.nodes.find((n) => n.id === 'p2') as VcmNode<PageNodeData>).data.parentPageId).toBe('p1');
    expect((sanitized.nodes.find((n) => n.id === 'e2') as VcmNode<EndpointNodeData>).data.parentEndpointId).toBe('e1');
    expect(sanitized.edges.find((e) => e.id === 'nav_sub')).toMatchObject({ isChildRoute: true });
    expect(sanitized.edges.find((e) => e.id === 'ep_sub')).toMatchObject({
      kind: 'endpoint_to_endpoint',
      label: 'Cek Stok',
    });

    const files = generateAllProjectFiles(sanitized);
    expect(files[PROJECT_PATHS.architecture]).toContain('### Bounded Context: Produk (`/api/katalog`)');
    expect(files[PROJECT_PATHS.architecture]).toContain('- **Halaman Induk:** Produk (`/app/produk`)');
    expect(files[PROJECT_PATHS.architecture]).toContain('- **Proses Induk:** Item (`/api/katalog/item`)');
    expect(files[PROJECT_PATHS.architecture]).toContain('[Sub-halaman]');
    expect(files[PROJECT_PATHS.agents]).toContain('Nested parent-child routes');

    const navPrompt = generatePageNavigationPrompt(sanitized, 'nav_sub');
    expect(navPrompt).toContain('nested child route directly under "Produk"');
    const slicePrompt = generateFeatureSlicePrompt(sanitized, 'sl1');
    expect(slicePrompt).toContain('Route: `/app/produk/:id`');
    expect(slicePrompt).toContain('API Path: `/api/katalog/item/stok/:id`');
    expect(slicePrompt).not.toMatch(/\b(GET|POST|PUT|DELETE)\b/);
    const buildPrompt = generateBuildPagePrompt(sanitized, 'p2');
    expect(buildPrompt).toContain('`/app/produk/:id`');

    // Removing parentPageId logs page.route_changed
    const detached = makeProject([
      ctxPage,
      p1,
      makePage('p2', 'Detail', { x: 412, y: 154 }, { pageContextId: 'pc_app', parentPageId: null, routePath: ':id' }),
      bc,
      e1,
      e2,
    ]);
    const events = diffProjectHistoryEvents(project, detached, '2026-12-27T01:00:00Z');
    expect(
      events.some(
        (ev) => ev.type === 'page.route_changed' && ev.summary.includes('/app/produk/:id -> /app/:id'),
      ),
    ).toBe(true);
  });
});
