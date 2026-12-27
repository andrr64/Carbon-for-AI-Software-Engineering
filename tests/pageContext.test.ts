import { beforeEach, describe, expect, it } from 'vitest';
import { sanitizeLoadedProject } from '../electron/projectFs';
import {
  MIN_CONTEXT_HEIGHT,
  MIN_CONTEXT_WIDTH,
  computeDynamicPageContextSize,
  estimatePageCardHeight,
  findNextFreePageContextSlot,
  fitAllBoundedContextsToChildren,
  getPageContextSlotPosition,
  resolvePageDragTarget,
  snapToCanvasGrid,
} from '../src/shared/canvasGrid';
import { generateAllProjectFiles } from '../src/shared/generators';
import { generateStackMigrationSteps } from '../src/shared/migrationPrompts';
import {
  buildPageContextMap,
  findDuplicatePageUrls,
  normalizePageRoutePath,
  normalizeRoutePrefix,
  resolvePageFullUrl,
  resolveStackRouteHint,
} from '../src/shared/pageRoutes';
import { diffProjectHistoryEvents } from '../src/shared/projectHistory';
import { PROJECT_PATHS } from '../src/shared/projectStructure';
import {
  generateBootstrapPrompt,
  generateBuildPagePrompt,
  generateDesignPrompt,
  generateFeatureSlicePrompt,
  generatePageNavigationPrompt,
  generateStaticPagePrompt,
} from '../src/shared/prompts';
import { NEXTJS_PRISMA_PRESET, STATIC_STACK_PRESET } from '../src/shared/stackMode';
import type {
  BoundedContextNodeData,
  EndpointNodeData,
  PageContextNodeData,
  PageNodeData,
  VcmNode,
  VcmProject,
} from '../src/shared/types';
import { useProjectStore } from '../src/store/useProjectStore';

function makePageContext(
  id: string,
  name: string,
  overrides?: Partial<PageContextNodeData>,
  pos = { x: 40, y: 80 },
  size?: { width: number; height: number },
  manualSize?: { width: number; height: number },
): VcmNode<PageContextNodeData> {
  return {
    id,
    type: 'page_context',
    position: pos,
    ...(size ? { size } : {}),
    ...(manualSize ? { manualSize } : {}),
    data: {
      kind: 'page_context',
      name,
      description: `Area ${name}`,
      color: '#0369a1',
      ...overrides,
    },
  };
}

function makePage(
  id: string,
  name: string,
  overrides?: Partial<PageNodeData>,
  pos = { x: 60, y: 154 },
): VcmNode<PageNodeData> {
  return {
    id,
    type: 'page',
    position: pos,
    data: {
      kind: 'page',
      name,
      slugCode: '101',
      description: `Halaman ${name}`,
      access: { visibility: 'public', allRoles: true, roleIds: [] },
      images: [],
      ...overrides,
    },
  };
}

function makeProject(language: 'id' | 'en' = 'id', preset = NEXTJS_PRISMA_PRESET): VcmProject {
  const ctxKaryawan = makePageContext(
    'pc_karyawan',
    'Karyawan',
    {
      defaultAccess: { visibility: 'private', allRoles: false, roleIds: ['r_staff'] },
    },
    { x: 40, y: 80 },
  );
  const ctxAdmin = makePageContext(
    'pc_admin',
    'Admin',
    {
      routePrefix: 'admin',
      defaultAccess: { visibility: 'private', allRoles: false, roleIds: ['r_admin'] },
    },
    { x: 40, y: 520 },
  );
  const pgProduk = makePage(
    'p_produk',
    'Produk',
    {
      slugCode: '201',
      pageContextId: 'pc_karyawan',
      access: { visibility: 'private', allRoles: false, roleIds: ['r_staff'] },
    },
    { x: 60, y: 154 },
  );
  const pgProdukDetail = makePage(
    'p_produk_detail',
    'Detail Produk',
    {
      slugCode: '202',
      pageContextId: 'pc_karyawan',
      parentPageId: 'p_produk',
      routePath: ':id',
      access: { visibility: 'private', allRoles: false, roleIds: ['r_staff'] },
    },
    { x: 404, y: 154 },
  );
  const pgAdminIndex = makePage(
    'p_admin_home',
    'Dashboard Admin',
    {
      slugCode: '301',
      pageContextId: 'pc_admin',
      routePath: '/',
      access: { visibility: 'private', allRoles: false, roleIds: ['r_admin'] },
    },
    { x: 60, y: 594 },
  );
  const pgHome = makePage(
    'p_home',
    'Beranda',
    {
      slugCode: '100',
      routePath: '/',
    },
    { x: 60, y: 1200 },
  );
  const epProduk: VcmNode<EndpointNodeData> = {
    id: 'ep_produk',
    type: 'endpoint',
    position: { x: 600, y: 120 },
    data: {
      kind: 'endpoint',
      name: 'Ambil Produk',
      boundedContextId: null,
      crud: ['read'],
      access: { visibility: 'private', allRoles: false, roleIds: ['r_staff'] },
      description: 'Daftar produk aktif',
      validationRules: '',
      expectedResult: 'Array produk',
    },
  };

  return {
    version: 2,
    createdAt: '2026-12-26T00:00:00Z',
    updatedAt: '2026-12-26T00:00:00Z',
    prd: {
      projectName: 'TokoKeren',
      description: 'Multi-role retail app',
      language,
      techStackPreset: preset,
      techStackCustom: '',
      visualTheme: {
        primaryColor: '#0284c7',
        style: 'Minimal SaaS',
        mode: 'light',
        notes: '',
      },
      roles: [
        { id: 'r_staff', name: 'Karyawan', description: '' },
        { id: 'r_admin', name: 'Admin', description: '' },
      ],
      databaseConfig: {
        engine: 'postgresql',
        host: 'localhost',
        port: '5432',
        databaseName: 'tokokeren_db',
        username: 'super_secret_user',
        password: 'SuperSecretPassword!99',
        ssl: false,
        sqlitePath: './dev.db',
      },
    },
    nodes: [ctxKaryawan, ctxAdmin, pgProduk, pgProdukDetail, pgAdminIndex, pgHome, epProduk],
    edges: [
      { id: 's1', source: 'p_produk', target: 'ep_produk', kind: 'page_to_endpoint', status: 'todo' },
      {
        id: 'nav1',
        source: 'p_produk',
        target: 'p_produk_detail',
        kind: 'page_to_page',
        label: 'Lihat Detail',
      },
    ],
  };
}

describe('pageRoutes resolver & normalization', () => {
  it('normalizes prefixes, dynamic segments, index routes, and strips traversal tokens', () => {
    expect(normalizeRoutePrefix(' /Dashboard / Karyawan/ ')).toBe('dashboard/karyawan');
    expect(normalizeRoutePrefix('../admin/../super_admin')).toBe('admin/super-admin');
    expect(normalizeRoutePrefix('Owner Panel')).toBe('owner-panel');

    expect(normalizePageRoutePath('/')).toBe('/');
    expect(normalizePageRoutePath('index')).toBe('/');
    expect(normalizePageRoutePath('produk/[id]')).toBe('produk/:id');
    expect(normalizePageRoutePath('/produk/:id/')).toBe('produk/:id');
    expect(normalizePageRoutePath('../edit/:item_id')).toBe('edit/:item_id');
  });

  it('auto-syncs URL from context and page names and updates immediately on rename', () => {
    const ctx = makePageContext('pc1', 'Karyawan');
    const pg = makePage('p1', 'Produk', { pageContextId: 'pc1' });

    expect(resolvePageFullUrl(pg.data, buildPageContextMap([ctx]))).toBe('/karyawan/produk');

    const renamedCtx = makePageContext('pc1', 'Staff Toko');
    expect(resolvePageFullUrl(pg.data, buildPageContextMap([renamedCtx]))).toBe(
      '/staff-toko/produk',
    );

    const customPrefixCtx = makePageContext('pc1', 'Staff Toko', {
      routePrefix: 'app/karyawan',
    });
    expect(resolvePageFullUrl(pg.data, buildPageContextMap([customPrefixCtx]))).toBe(
      '/app/karyawan/produk',
    );

    const detailPg = makePage('p2', 'Detail', {
      pageContextId: 'pc1',
      routePath: 'produk/:id',
    });
    expect(resolvePageFullUrl(detailPg.data, buildPageContextMap([customPrefixCtx]))).toBe(
      '/app/karyawan/produk/:id',
    );

    const indexPg = makePage('p3', 'Beranda Karyawan', {
      pageContextId: 'pc1',
      routePath: '/',
    });
    expect(resolvePageFullUrl(indexPg.data, buildPageContextMap([ctx]))).toBe('/karyawan');
    expect(resolvePageFullUrl(indexPg.data, new Map())).toBe('/');
  });

  it('detects duplicate URLs across contexts and standalone pages', () => {
    const ctx = makePageContext('pc1', 'Admin');
    const p1 = makePage('p1', 'Produk', { pageContextId: 'pc1' });
    const p2 = makePage('p2', 'Daftar Produk', { pageContextId: 'pc1', routePath: 'produk' });
    const p3 = makePage('p3', 'Admin Root', { routePath: 'admin/produk' });
    const dupes = findDuplicatePageUrls([ctx, p1, p2, p3]);
    expect(dupes.get('/admin/produk')).toEqual(['p1', 'p2', 'p3']);
  });

  it('produces stack-specific route file and layout hints', () => {
    expect(resolveStackRouteHint('/karyawan/produk/:id', 'nextjs-prisma', 'karyawan')).toEqual({
      routeUrl: '/karyawan/produk/:id',
      filePath: 'src/app/karyawan/produk/[id]/page.tsx',
      layoutPath: 'src/app/karyawan/layout.tsx',
    });
    expect(resolveStackRouteHint('/', 'nextjs-prisma')).toEqual({
      routeUrl: '/',
      filePath: 'src/app/page.tsx',
    });
    expect(
      resolveStackRouteHint('/karyawan/produk/:id', 'react-express-prisma', 'karyawan'),
    ).toEqual({
      routeUrl: '/karyawan/produk/:id',
      filePath: 'client/src/pages/karyawan/ProdukPage.tsx',
      layoutPath: 'client/src/layouts/karyawan-layout.tsx',
    });
    expect(resolveStackRouteHint('/karyawan/produk', 'static', 'karyawan')).toEqual({
      routeUrl: '/karyawan/produk',
      filePath: 'karyawan/produk.html',
    });
    expect(resolveStackRouteHint('/karyawan', 'static', 'karyawan')).toEqual({
      routeUrl: '/karyawan',
      filePath: 'karyawan/index.html',
    });
    expect(resolveStackRouteHint('/', 'static')).toEqual({
      routeUrl: '/',
      filePath: 'index.html',
    });
  });
});

describe('canvasGrid elastic page_context containers', () => {
  it('expands dynamically for tall 4-section PageNode cards and respects manualSize', () => {
    const ctx = makePageContext('pc1', 'Karyawan', {}, { x: 40, y: 80 });
    expect(computeDynamicPageContextSize(ctx, [])).toEqual({
      width: MIN_CONTEXT_WIDTH,
      height: MIN_CONTEXT_HEIGHT,
    });

    const tallPage = makePage(
      'p1',
      'Katalog',
      {
        pageContextId: 'pc1',
        sections: [
          { id: 's1', title: 'Hero', content: 'A' },
          { id: 's2', title: 'Filter', content: 'B' },
          { id: 's3', title: 'Grid', content: 'C' },
          { id: 's4', title: 'Footer', content: 'D' },
        ],
      },
      getPageContextSlotPosition(ctx.position, 0, 0),
    );
    const sized = computeDynamicPageContextSize(ctx, [tallPage]);
    expect(sized.height).toBeGreaterThanOrEqual(
      tallPage.position.y + estimatePageCardHeight(tallPage.data) - ctx.position.y + 20,
    );

    const manualCtx = makePageContext(
      'pc2',
      'Admin',
      {},
      { x: 40, y: 80 },
      undefined,
      { width: 450, height: 380 },
    );
    expect(computeDynamicPageContextSize(manualCtx, [])).toEqual({ width: 450, height: 380 });
  });

  it('resolves page drag target into page_context, avoids collisions, and pops out outside halo', () => {
    const ctx = makePageContext('pc1', 'Karyawan', {}, { x: 40, y: 80 }, { width: 300, height: 320 });
    const pos0 = getPageContextSlotPosition(ctx.position, 0, 0);
    const existing = makePage('p1', 'Produk', { pageContextId: 'pc1' }, pos0);
    const dragged = makePage('p2', 'Order', { pageContextId: null }, { x: 60, y: 500 });

    const into = resolvePageDragTarget('p2', pos0, null, [ctx, existing, dragged]);
    expect(into.targetContextId).toBe('pc1');
    expect(into.activeSlot).not.toEqual({ col: 0, row: 0 });
    expect(into.previewContextSize).toBeDefined();

    const freeSlot = findNextFreePageContextSlot(ctx, [existing], 2);
    expect(freeSlot).toEqual({ col: 1, row: 0 });

    const popped = resolvePageDragTarget('p2', { x: 62, y: 920 }, 'pc1', [ctx, existing, dragged]);
    expect(popped.targetContextId).toBeNull();
    expect(popped.snapPosition).toEqual(snapToCanvasGrid({ x: 62, y: 920 }));
  });

  it('fitAllBoundedContextsToChildren resizes both page_context and bounded_context', () => {
    const pageCtx = makePageContext(
      'pc1',
      'Owner',
      {},
      { x: 40, y: 80 },
      { width: 900, height: 800 },
    );
    const srvCtx: VcmNode<BoundedContextNodeData> = {
      id: 'bc1',
      type: 'bounded_context',
      position: { x: 600, y: 80 },
      size: { width: 900, height: 800 },
      data: { kind: 'bounded_context', name: 'Orders', description: '', color: '#4f46e5' },
    };
    const fitted = fitAllBoundedContextsToChildren([pageCtx, srvCtx]);
    expect(fitted[0].size).toEqual({ width: MIN_CONTEXT_WIDTH, height: MIN_CONTEXT_HEIGHT });
    expect(fitted[1].size).toEqual({ width: MIN_CONTEXT_WIDTH, height: MIN_CONTEXT_HEIGHT });
  });
});

describe('useProjectStore page_context lifecycle', () => {
  beforeEach(() => {
    useProjectStore.setState({
      folderPath: null,
      project: makeProject('id'),
      selectedNodeId: null,
      selectedEdgeId: null,
    });
  });

  it('adds page_context, adds child inheriting defaultAccess, applies access explicitly, drags together, and detaches on delete', async () => {
    const store = useProjectStore.getState();

    store.addNode('page_context');
    const afterAddCtx = useProjectStore.getState().project!;
    const addedCtx = afterAddCtx.nodes.find((n) => n.id === useProjectStore.getState().selectedNodeId);
    expect(addedCtx?.type).toBe('page_context');

    // Add page directly to pc_karyawan -> inherits r_staff private access
    store.addPageToContext('pc_karyawan');
    const newPage = useProjectStore.getState().project!.nodes.find(
      (n) => n.id === useProjectStore.getState().selectedNodeId,
    ) as VcmNode<PageNodeData>;
    expect(newPage.data.pageContextId).toBe('pc_karyawan');
    expect(newPage.data.access).toEqual({
      visibility: 'private',
      allRoles: false,
      roleIds: ['r_staff'],
    });

    // Update defaultAccess on pc_karyawan and apply explicitly to children
    store.updatePageContextData('pc_karyawan', {
      defaultAccess: { visibility: 'private', allRoles: false, roleIds: ['r_admin'] },
    });
    store.applyPageContextAccessToChildren('pc_karyawan');
    const refreshedChild = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === newPage.id) as VcmNode<PageNodeData>;
    expect(refreshedChild.data.access.roleIds).toEqual(['r_admin']);

    // Dragging page_context shifts child pages together
    const beforeCtxPos = (
      useProjectStore.getState().project!.nodes.find((n) => n.id === 'pc_karyawan')!
    ).position;
    const beforeChildPos = (
      useProjectStore.getState().project!.nodes.find((n) => n.id === 'p_produk')!
    ).position;
    store.commitNodeDrop('pc_karyawan', { x: beforeCtxPos.x + 48, y: beforeCtxPos.y + 24 });
    const afterCtxPos = (
      useProjectStore.getState().project!.nodes.find((n) => n.id === 'pc_karyawan')!
    ).position;
    const afterChildPos = (
      useProjectStore.getState().project!.nodes.find((n) => n.id === 'p_produk')!
    ).position;
    expect(afterChildPos.x).toBe(beforeChildPos.x + 48);
    expect(afterChildPos.y).toBe(beforeChildPos.y + 24);

    // Dropping page_context onto another page_context (pc_admin) is rejected
    const adminPos = (
      useProjectStore.getState().project!.nodes.find((n) => n.id === 'pc_admin')!
    ).position;
    store.commitNodeDrop('pc_karyawan', adminPos);
    expect(
      useProjectStore.getState().project!.nodes.find((n) => n.id === 'pc_karyawan')!.position,
    ).toEqual(afterCtxPos);

    // Selecting pageContextId via inspector moves outside page into context (2-col grid slot 1,0)
    await store.updatePageData('p_home', { pageContextId: 'pc_admin' });
    const movedHome = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === 'p_home') as VcmNode<PageNodeData>;
    expect(movedHome.data.pageContextId).toBe('pc_admin');
    expect(movedHome.position.y).toBeLessThan(800);

    // Role affected count & deletion cleans page_context defaultAccess
    expect(store.getRoleAffectedCount('r_admin')).toBeGreaterThan(0);
    store.deleteRole('r_admin');
    const cleanedCtx = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === 'pc_admin') as VcmNode<PageContextNodeData>;
    expect(cleanedCtx.data.defaultAccess?.roleIds).toEqual([]);

    // Deleting page_context detaches child pages without deleting them
    await store.deleteNode('pc_karyawan');
    const remainingNodes = useProjectStore.getState().project!.nodes;
    expect(remainingNodes.find((n) => n.id === 'pc_karyawan')).toBeUndefined();
    const detachedProduk = remainingNodes.find((n) => n.id === 'p_produk') as VcmNode<PageNodeData>;
    expect(detachedProduk).toBeDefined();
    expect(detachedProduk.data.pageContextId).toBeNull();
  });
});

describe('projectFs sanitization, specs, prompts, and history', () => {
  it('sanitizes page_context and page route fields round-trip and strips traversal', () => {
    const project = makeProject('id');
    (project.nodes[0] as VcmNode<PageContextNodeData>).data.routePrefix = '../owner/../../panel';
    (project.nodes[2] as VcmNode<PageNodeData>).data.routePath = '../produk/[id]';

    const loaded = sanitizeLoadedProject(JSON.parse(JSON.stringify(project)));
    expect(loaded).not.toBeNull();
    const loadedCtx = loaded!.nodes.find((n) => n.id === 'pc_karyawan') as VcmNode<PageContextNodeData>;
    expect(loadedCtx.data.routePrefix).toBe('owner/panel');
    expect(loadedCtx.data.defaultAccess?.roleIds).toEqual(['r_staff']);

    const loadedPage = loaded!.nodes.find((n) => n.id === 'p_produk') as VcmNode<PageNodeData>;
    expect(loadedPage.data.pageContextId).toBe('pc_karyawan');
    expect(loadedPage.data.routePath).toBe('produk/:id');
  });

  it('includes Page Bounded Context & exact URLs in generated specs, all prompts, static mode, and history without leaking secrets', () => {
    const fullProject = makeProject('id', NEXTJS_PRISMA_PRESET);
    const files = generateAllProjectFiles(fullProject);

    expect(files[PROJECT_PATHS.prd]).toContain('`/karyawan/produk`');
    expect(files[PROJECT_PATHS.prd]).toContain(
      'Bounded Context Halaman:** Karyawan (`/karyawan`)',
    );
    expect(files[PROJECT_PATHS.architecture]).toContain('### Page Bounded Context: Karyawan (`/karyawan`)');
    expect(files[PROJECT_PATHS.architecture]).toContain('`/karyawan/produk/:id`');
    expect(files[PROJECT_PATHS.architecture]).toContain('### Halaman Umum / Root');
    expect(files[PROJECT_PATHS.agents]).toContain('Page Bounded Context & URL Routing');

    const boot = generateBootstrapPrompt(fullProject);
    const buildPage = generateBuildPagePrompt(fullProject, 'p_produk');
    const slice = generateFeatureSlicePrompt(fullProject, 's1');
    const nav = generatePageNavigationPrompt(fullProject, 'nav1');
    const design = generateDesignPrompt(fullProject, 'p_produk', 'html');
    const migrationSteps = generateStackMigrationSteps(fullProject, STATIC_STACK_PRESET);

    expect(boot).toContain('/karyawan');
    expect(boot).toContain('/admin');
    expect(buildPage).toContain('`/karyawan/produk`');
    expect(buildPage).toContain('src/app/karyawan/produk/page.tsx');
    expect(buildPage).toContain('src/app/karyawan/layout.tsx');
    expect(buildPage).toContain('Navigate to "Detail Produk" (Lihat Detail) -> `/karyawan/produk/:id`');
    expect(slice).toContain('Route: `/karyawan/produk`');
    expect(slice).not.toMatch(/\b(GET|POST|PUT|DELETE)\b/);
    expect(nav).toContain('Source Route: `/karyawan/produk`');
    expect(nav).toContain('Target Route: `/karyawan/produk/:id`');
    expect(design).toContain('Page URL / Area: `/karyawan/produk`');
    expect(migrationSteps.some((s) => s.prompt.includes('`/karyawan/produk`'))).toBe(true);

    for (const content of [
      ...Object.values(files),
      boot,
      buildPage,
      slice,
      nav,
      design,
      ...migrationSteps.map((s) => s.prompt),
    ]) {
      expect(content).not.toContain('super_secret_user');
      expect(content).not.toContain('SuperSecretPassword!99');
    }

    // Static mode keeps Page Bounded Context subfolders
    const staticProject = makeProject('id', STATIC_STACK_PRESET);
    const staticFiles = generateAllProjectFiles(staticProject);
    expect(staticFiles[PROJECT_PATHS.architecture]).toContain(
      '### Page Bounded Context: Karyawan (`/karyawan`)',
    );
    expect(staticFiles[PROJECT_PATHS.agents]).toContain('karyawan/produk.html');
    expect(generateStaticPagePrompt(staticProject, 'p_produk')).toContain('karyawan/produk.html');

    // History detects URL & prefix changes
    const renamedProject = makeProject('id', NEXTJS_PRISMA_PRESET);
    (renamedProject.nodes[0] as VcmNode<PageContextNodeData>).data.routePrefix = 'staff';
    const events = diffProjectHistoryEvents(fullProject, renamedProject, '2026-12-26T01:00:00Z');
    expect(events.some((e) => e.type === 'page_context.prefix_changed' && e.summary.includes('/karyawan -> /staff'))).toBe(true);
    expect(events.some((e) => e.type === 'page.route_changed' && e.summary.includes('/karyawan/produk -> /staff/produk'))).toBe(true);
  });

  it('supports page_to_page_context edge validation, store cleanup, sanitization, specs, and prompts', async () => {
    const store = useProjectStore.getState();
    useProjectStore.setState({
      folderPath: null,
      project: makeProject('id', NEXTJS_PRISMA_PRESET),
      selectedNodeId: null,
      selectedEdgeId: null,
    });

    // Connect Beranda (root) -> pc_karyawan
    const res = store.connectNodes('p_home', 'pc_karyawan');
    expect(res.ok).toBe(true);
    const createdEdgeId = useProjectStore.getState().selectedEdgeId!;
    expect(createdEdgeId).toBeTruthy();

    // Update label
    store.updatePageLink(createdEdgeId, 'Masuk Area Karyawan');
    const withEdge = useProjectStore.getState().project!;
    const createdEdge = withEdge.edges.find((e) => e.id === createdEdgeId);
    expect(createdEdge).toEqual({
      id: createdEdgeId,
      source: 'p_home',
      target: 'pc_karyawan',
      kind: 'page_to_page_context',
      label: 'Masuk Area Karyawan',
    });

    // Sanitizer round-trip preserves page_to_page_context and label
    const loaded = sanitizeLoadedProject(JSON.parse(JSON.stringify(withEdge)));
    expect(loaded).not.toBeNull();
    expect(loaded!.edges.find((e) => e.id === createdEdgeId)).toEqual(createdEdge);

    // Specs & prompts (Full-Stack)
    const fullFiles = generateAllProjectFiles(withEdge);
    expect(fullFiles[PROJECT_PATHS.architecture]).toContain('### Alur Navigasi Antar-Halaman');
    expect(fullFiles[PROJECT_PATHS.architecture]).toContain(
      '- `Beranda` -> **Konteks Halaman** `Karyawan` (Masuk Area Karyawan) [`/` -> `/karyawan`]',
    );
    expect(fullFiles[PROJECT_PATHS.architecture]).toContain('`/karyawan/produk`');

    const navPrompt = generatePageNavigationPrompt(withEdge, createdEdgeId);
    expect(navPrompt).toContain('kind="page_to_page_context"');
    expect(navPrompt).toContain('Target Route Prefix: `/karyawan`');
    expect(navPrompt).toContain('`/karyawan/produk`');
    expect(navPrompt).toContain('Masuk Area Karyawan');
    expect(navPrompt).toContain('Default Access:');

    const buildPrompt = generateBuildPagePrompt(withEdge, 'p_home');
    expect(buildPrompt).toContain(
      'Navigate to Page Bounded Context "Karyawan" (Masuk Area Karyawan) -> `/karyawan`',
    );
    expect(buildPrompt).toContain('child routes:');

    const migrationSteps = generateStackMigrationSteps(withEdge, STATIC_STACK_PRESET);
    expect(
      migrationSteps.some((s) =>
        s.prompt.includes(
          'Navigate to Page Bounded Context "Karyawan" (Masuk Area Karyawan) -> `/karyawan`',
        ),
      ),
    ).toBe(true);

    // Static mode keeps page_to_page_context in ARCHITECTURE.md and prompt
    const staticWithEdge: VcmProject = {
      ...withEdge,
      prd: { ...withEdge.prd, techStackPreset: STATIC_STACK_PRESET },
    };
    const staticFiles = generateAllProjectFiles(staticWithEdge);
    expect(staticFiles[PROJECT_PATHS.architecture]).toContain('## Alur Navigasi Antar-Halaman');
    expect(staticFiles[PROJECT_PATHS.architecture]).toContain(
      '**Konteks Halaman** `Karyawan`',
    );
    expect(generateStaticPagePrompt(staticWithEdge, 'p_home')).toContain(
      'Link to Page Bounded Context "Karyawan" (Masuk Area Karyawan) -> `/karyawan`',
    );
    const staticNavPrompt = generatePageNavigationPrompt(staticWithEdge, createdEdgeId);
    expect(staticNavPrompt).not.toContain('Default Access:');

    // Moving p_home inside pc_karyawan via updatePageData removes self-parent edge
    await store.updatePageData('p_home', { pageContextId: 'pc_karyawan' });
    expect(
      useProjectStore.getState().project!.edges.find((e) => e.id === createdEdgeId),
    ).toBeUndefined();

    // Moving another page inside pc_admin via commitNodeDrop removes self-parent edge
    const res2 = store.connectNodes('p_home', 'pc_admin');
    expect(res2.ok).toBe(true);
    const edge2Id = useProjectStore.getState().selectedEdgeId!;
    store.commitNodeDrop('p_home', { x: 60, y: 594 }, 'pc_admin');
    expect(
      useProjectStore.getState().project!.edges.find((e) => e.id === edge2Id),
    ).toBeUndefined();
  });
});
