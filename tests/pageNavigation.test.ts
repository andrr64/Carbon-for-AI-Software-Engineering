import { describe, expect, it } from 'vitest';
import { sanitizeLoadedProject } from '../electron/projectFs';
import { generateAllProjectFiles } from '../src/shared/generators';
import { generateStackMigrationSteps } from '../src/shared/migrationPrompts';
import {
  resolveNavItemTargetPage,
  resolveNavItemTargetPageWithMeta,
  sanitizeNavTargetUrl,
} from '../src/shared/pageNavigation';
import { diffProjectHistoryEvents } from '../src/shared/projectHistory';
import { PROJECT_PATHS } from '../src/shared/projectStructure';
import {
  generateBootstrapPrompt,
  generateBuildPageContextPrompt,
  generateBuildPagePrompt,
  generateBuildServerContextPrompt,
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

function makeFixtureProject(preset = NEXTJS_PRISMA_PRESET): VcmProject {
  const ctxOwner: VcmNode<PageContextNodeData> = {
    id: 'pc_owner',
    type: 'page_context',
    position: { x: 40, y: 80 },
    size: { width: 320, height: 480 },
    data: {
      kind: 'page_context',
      name: 'Owner',
      routePrefix: 'owner',
      description: 'Area khusus pemilik proyek',
      color: '#0369a1',
      defaultAccess: { visibility: 'private', allRoles: false, roleIds: ['r_owner'] },
      navigation: {
        type: 'sidebar',
        description: 'Logo di atas, profil di bawah, drawer di HP',
        items: [
          {
            id: 'm_dash',
            label: 'Dashboard',
            kind: 'page',
            targetPageId: 'p_dash',
          },
          {
            id: 'm_produk',
            label: 'Produk',
            kind: 'page',
            // intentionally omitted targetPageId to verify smart auto-match by name
          },
          {
            id: 'm_tambah',
            label: 'Tambah Unit',
            kind: 'modal',
            description: 'Popup form input unit rumah baru',
          },
          {
            id: 'm_docs',
            label: 'Panduan',
            kind: 'link',
            targetUrl: 'https://docs.contoh.id/owner',
            description: 'Buka di tab baru',
          },
          {
            id: 'm_logout',
            label: 'Keluar',
            kind: 'action',
            description: 'Logout lalu arahkan ke /login',
          },
        ],
      },
    },
  };

  const pDash: VcmNode<PageNodeData> = {
    id: 'p_dash',
    type: 'page',
    position: { x: 60, y: 154 },
    data: {
      kind: 'page',
      name: 'Dashboard',
      slugCode: '101',
      pageContextId: 'pc_owner',
      routePath: '/',
      description: 'Ringkasan metrik owner',
      access: { visibility: 'private', allRoles: false, roleIds: ['r_owner'] },
      images: [],
    },
  };

  const pProduk: VcmNode<PageNodeData> = {
    id: 'p_produk',
    type: 'page',
    position: { x: 60, y: 390 },
    data: {
      kind: 'page',
      name: 'Produk',
      slugCode: '102',
      pageContextId: 'pc_owner',
      description: 'Daftar produk aktif',
      access: { visibility: 'private', allRoles: false, roleIds: ['r_owner'] },
      images: [],
    },
  };

  const pHome: VcmNode<PageNodeData> = {
    id: 'p_home',
    type: 'page',
    position: { x: 40, y: 760 },
    data: {
      kind: 'page',
      name: 'Login',
      slugCode: '100',
      description: 'Halaman masuk',
      access: { visibility: 'public', allRoles: true, roleIds: [] },
      images: [],
    },
  };

  const epSummary: VcmNode<EndpointNodeData> = {
    id: 'ep_sum',
    type: 'endpoint',
    position: { x: 600, y: 120 },
    data: {
      kind: 'endpoint',
      name: 'Ringkasan',
      boundedContextId: null,
      crud: ['read'],
      access: { visibility: 'private', allRoles: false, roleIds: ['r_owner'] },
      description: 'Statistik dashboard',
      validationRules: '',
      expectedResult: 'JSON stats',
    },
  };

  return {
    version: 2,
    createdAt: '2026-12-27T00:00:00Z',
    updatedAt: '2026-12-27T00:00:00Z',
    prd: {
      projectName: 'OwnerSuite',
      description: 'Demo shared navigation shell',
      language: 'id',
      techStackPreset: preset,
      techStackCustom: '',
      visualTheme: { primaryColor: '#0369a1', style: 'minimal-saas', mode: 'both', notes: '' },
      roles: [{ id: 'r_owner', name: 'Owner', description: '' }],
    },
    nodes: [ctxOwner, pDash, pProduk, pHome, epSummary],
    edges: [
      { id: 's1', source: 'p_dash', target: 'ep_sum', kind: 'page_to_endpoint', status: 'todo' },
      {
        id: 'nav_login_owner',
        source: 'p_home',
        target: 'pc_owner',
        kind: 'page_to_page_context',
        label: 'Setelah login berhasil',
      },
    ],
  };
}

describe('pageNavigation resolver & safety', () => {
  it('sanitizes target URLs and blocks dangerous schemes', () => {
    expect(sanitizeNavTargetUrl('  JaVaScRiPt:alert(1)')).toBe('');
    expect(sanitizeNavTargetUrl('data:text/html,<script>alert(1)</script>')).toBe('');
    expect(sanitizeNavTargetUrl('vbscript:msgbox(1)')).toBe('');
    expect(sanitizeNavTargetUrl('https://docs.contoh.id/owner')).toBe('https://docs.contoh.id/owner');
    expect(sanitizeNavTargetUrl('/bantuan')).toBe('/bantuan');
    expect(sanitizeNavTargetUrl('mailto:help@contoh.id')).toBe('mailto:help@contoh.id');
  });

  it('resolves explicit targetPageId and auto-matches page names case-insensitively', () => {
    const project = makeFixtureProject();
    const ctx = project.nodes[0] as VcmNode<PageContextNodeData>;
    const items = ctx.data.navigation!.items;

    const explicit = resolveNavItemTargetPageWithMeta(items[0], ctx.id, project.nodes);
    expect(explicit.page?.id).toBe('p_dash');
    expect(explicit.matchedByName).toBe(false);

    const autoMatched = resolveNavItemTargetPageWithMeta(items[1], ctx.id, project.nodes);
    expect(autoMatched.page?.id).toBe('p_produk');
    expect(autoMatched.matchedByName).toBe(true);

    // Non-page items never resolve to a page node
    expect(resolveNavItemTargetPage(items[2], ctx.id, project.nodes)).toBeNull();
  });

  it('sanitizes loaded project navigation, clears dangling targetPageId on page delete, and logs history', async () => {
    const project = makeFixtureProject();
    const raw = JSON.parse(JSON.stringify(project)) as VcmProject;
    (raw.nodes[0] as VcmNode<PageContextNodeData>).data.navigation!.items[3].targetUrl =
      'javascript:alert(1)';

    const loaded = sanitizeLoadedProject(raw)!;
    const loadedCtx = loaded.nodes[0] as VcmNode<PageContextNodeData>;
    expect(loadedCtx.data.navigation?.type).toBe('sidebar');
    expect(loadedCtx.data.navigation?.items[3].targetUrl).toBeUndefined();
    expect(loadedCtx.data.navigation?.items).toHaveLength(5);

    // Delete p_dash -> targetPageId cleared without removing menu item
    useProjectStore.setState({
      folderPath: null,
      project,
      selectedNodeId: null,
      selectedEdgeId: null,
    });
    await useProjectStore.getState().deleteNode('p_dash');
    const updatedCtx = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === 'pc_owner') as VcmNode<PageContextNodeData>;
    const dashMenu = updatedCtx.data.navigation!.items.find((i) => i.id === 'm_dash')!;
    expect(dashMenu).toBeDefined();
    expect(dashMenu.targetPageId).toBeUndefined();

    // History records navigation updates
    const modified = makeFixtureProject();
    (modified.nodes[0] as VcmNode<PageContextNodeData>).data.navigation!.type = 'bottom_navbar';
    const events = diffProjectHistoryEvents(project, modified, '2026-12-27T02:00:00Z');
    expect(events.some((e) => e.type === 'page_context.navigation_updated')).toBe(true);
  });

  it('emits shared navigation shell and explicit item kinds across specs and all prompts', () => {
    const fullProject = makeFixtureProject(NEXTJS_PRISMA_PRESET);
    const files = generateAllProjectFiles(fullProject);

    expect(files[PROJECT_PATHS.architecture]).toContain('**Navigasi Bersama (Shell):** Sidebar');
    expect(files[PROJECT_PATHS.architecture]).toContain('[HALAMAN] "Dashboard" -> "Dashboard" (`/owner`)');
    expect(files[PROJECT_PATHS.architecture]).toContain('[HALAMAN] "Produk" -> "Produk" (`/owner/produk`)');
    expect(files[PROJECT_PATHS.architecture]).toContain('[MODAL] "Tambah Unit"');
    expect(files[PROJECT_PATHS.architecture]).toContain('[LINK] "Panduan" -> `https://docs.contoh.id/owner`');
    expect(files[PROJECT_PATHS.architecture]).toContain('[AKSI] "Keluar"');
    expect(files[PROJECT_PATHS.agents]).toContain('Shared Navigation Shell Rules');

    const boot = generateBootstrapPrompt(fullProject);
    const design = generateDesignPrompt(fullProject, 'p_dash', 'html');
    const buildPage = generateBuildPagePrompt(fullProject, 'p_dash');
    const slice = generateFeatureSlicePrompt(fullProject, 's1');
    const navPrompt = generatePageNavigationPrompt(fullProject, 'nav_login_owner');
    const migSteps = generateStackMigrationSteps(fullProject, STATIC_STACK_PRESET);

    for (const content of [boot, design, buildPage, slice, navPrompt]) {
      expect(content).toContain('Shared Navigation Shell for "Owner": **Sidebar**');
      expect(content).toContain('[MODAL] "Tambah Unit"');
      expect(content).toContain('[LINK] "Panduan"');
      expect(content).toContain('[ACTION] "Keluar"');
    }
    expect(slice).not.toMatch(/\b(GET|POST|PUT|DELETE)\b/);
    expect(migSteps.some((s) => s.prompt.includes('Shared Navigation Shell for "Owner": **Sidebar**'))).toBe(true);

    // Static mode also preserves shared navigation shell
    const staticProject = makeFixtureProject(STATIC_STACK_PRESET);
    const staticFiles = generateAllProjectFiles(staticProject);
    expect(staticFiles[PROJECT_PATHS.agents]).toContain('Shared Navigation Shell Rules');
    expect(staticFiles[PROJECT_PATHS.architecture]).toContain('**Navigasi Bersama (Shell):** Sidebar');
    expect(generateStaticPagePrompt(staticProject, 'p_dash')).toContain(
      'Shared Navigation Shell for "Owner": **Sidebar**',
    );
  });

  it('strictly isolates standalone Beranda and none-shell contexts from unrelated context menus', () => {
    const ctxOwner: VcmNode<PageContextNodeData> = {
      id: 'pc_owner',
      type: 'page_context',
      position: { x: 40, y: 360 },
      size: { width: 520, height: 480 },
      data: {
        kind: 'page_context',
        name: 'owner',
        routePrefix: 'owner',
        description: 'Area khusus owner',
        color: '#0369a1',
        navigation: {
          type: 'sidebar',
          description: '',
          items: [
            { id: 'm_dash', label: 'DASHBOARD', kind: 'page', targetPageId: 'p_dash' },
            { id: 'm_unit', label: 'UNIT RUMAH', kind: 'page', targetPageId: 'p_unit' },
          ],
        },
      },
    };
    const ctxPublik: VcmNode<PageContextNodeData> = {
      id: 'pc_publik',
      type: 'page_context',
      position: { x: 640, y: 360 },
      size: { width: 320, height: 240 },
      data: {
        kind: 'page_context',
        name: 'publik',
        routePrefix: 'publik',
        description: 'Area publik tanpa menu bersama',
        color: '#0f766e',
        navigation: {
          type: 'none',
          description: '',
          items: [],
        },
      },
    };
    const pBeranda: VcmNode<PageNodeData> = {
      id: 'p_beranda',
      type: 'page',
      position: { x: 40, y: 40 },
      data: {
        kind: 'page',
        name: 'Beranda',
        slugCode: '100',
        description: 'Landing page perumahan',
        access: { visibility: 'public', allRoles: true, roleIds: [] },
        images: [],
      },
    };
    const pDash: VcmNode<PageNodeData> = {
      id: 'p_dash',
      type: 'page',
      position: { x: 60, y: 430 },
      data: {
        kind: 'page',
        name: 'DASHBOARD',
        slugCode: '201',
        pageContextId: 'pc_owner',
        description: 'Status unit rumah',
        access: { visibility: 'public', allRoles: true, roleIds: [] },
        images: [],
      },
    };
    const pUnit: VcmNode<PageNodeData> = {
      id: 'p_unit',
      type: 'page',
      position: { x: 60, y: 620 },
      data: {
        kind: 'page',
        name: 'UNIT RUMAH',
        slugCode: '202',
        pageContextId: 'pc_owner',
        description: 'Daftar unit rumah',
        access: { visibility: 'public', allRoles: true, roleIds: [] },
        images: [],
      },
    };
    const pTambahUnit: VcmNode<PageNodeData> = {
      id: 'p_tambah_unit',
      type: 'page',
      position: { x: 360, y: 620 },
      data: {
        kind: 'page',
        name: 'TAMBAH UNIT RUMAH',
        slugCode: '203',
        pageContextId: 'pc_owner',
        parentPageId: 'p_unit',
        description: 'Form tambah unit rumah',
        access: { visibility: 'public', allRoles: true, roleIds: [] },
        images: [],
      },
    };
    const pTentang: VcmNode<PageNodeData> = {
      id: 'p_tentang',
      type: 'page',
      position: { x: 660, y: 430 },
      data: {
        kind: 'page',
        name: 'Tentang',
        slugCode: '301',
        pageContextId: 'pc_publik',
        description: 'Tentang pengembang',
        access: { visibility: 'public', allRoles: true, roleIds: [] },
        images: [],
      },
    };
    const epPromo: VcmNode<EndpointNodeData> = {
      id: 'ep_promo',
      type: 'endpoint',
      position: { x: 960, y: 80 },
      data: {
        kind: 'endpoint',
        name: 'Ambil Promo',
        boundedContextId: null,
        crud: ['read'],
        access: { visibility: 'public', allRoles: true, roleIds: [] },
        description: 'Daftar promo beranda',
        validationRules: '',
        expectedResult: 'JSON promo',
      },
    };

    const project: VcmProject = {
      version: 2,
      createdAt: '2026-12-27T00:00:00Z',
      updatedAt: '2026-12-27T00:00:00Z',
      prd: {
        projectName: 'Perumahan Asri',
        description: 'Web promosi dan dashboard owner',
        language: 'id',
        techStackPreset: NEXTJS_PRISMA_PRESET,
        techStackCustom: '',
        visualTheme: { primaryColor: '#0369a1', style: 'Clean Corporate Dashboard', mode: 'both', notes: '' },
        roles: [{ id: 'r_owner', name: 'Owner', description: '' }],
      },
      nodes: [ctxOwner, ctxPublik, pBeranda, pDash, pUnit, pTambahUnit, pTentang, epPromo],
      edges: [
        { id: 's_beranda', source: 'p_beranda', target: 'ep_promo', kind: 'page_to_endpoint', status: 'todo' },
        { id: 'sub_unit', source: 'p_unit', target: 'p_tambah_unit', kind: 'page_to_page', isChildRoute: true },
      ],
    };

    const migSteps = generateStackMigrationSteps(project, STATIC_STACK_PRESET);
    const berandaMig = migSteps.find((s) => s.pageId === 'p_beranda');
    expect(berandaMig).toBeDefined();

    const berandaPrompts = [
      generateBuildPagePrompt(project, 'p_beranda'),
      generateStaticPagePrompt(project, 'p_beranda'),
      generateDesignPrompt(project, 'p_beranda', 'html'),
      generateDesignPrompt(project, 'p_beranda', 'png'),
      berandaMig!.prompt,
    ];
    for (const content of berandaPrompts) {
      expect(content).toContain('STANDALONE / ROOT PAGE');
      expect(content).toContain('Shared Navigation Shell: **NONE**');
      expect(content).toContain('Outgoing Page Links: **NONE**');
      expect(content).not.toContain('Shared Navigation Shell for "owner"');
      expect(content).not.toContain('DASHBOARD');
      expect(content).not.toContain('UNIT RUMAH');
    }

    const tentangBuild = generateBuildPagePrompt(project, 'p_tentang');
    expect(tentangBuild).toContain('Shared Navigation Shell for "publik" (`/publik`): **NONE**');
    expect(tentangBuild).toContain('STRICT NO-NAVBAR RULE');
    expect(tentangBuild).not.toContain('Shared Navigation Shell for "owner"');
    expect(tentangBuild).not.toContain('DASHBOARD');
    expect(tentangBuild).not.toContain('UNIT RUMAH');

    const boot = generateBootstrapPrompt(project);
    expect(boot).toContain('BARE');
    expect(boot).toContain('NO global navbar, NO global sidebar');
    expect(boot).toContain('EXCLUSIVELY inside `/owner` layout');

    const files = generateAllProjectFiles(project);
    expect(files[PROJECT_PATHS.agents]).toContain('Strict Navigation & Layout Isolation');
    expect(files[PROJECT_PATHS.architecture]).toContain('Aturan Isolasi Layout');
    expect(files[PROJECT_PATHS.architecture]).toContain('Tidak ada (DILARANG menambah navbar/sidebar bersama di area `/publik`');
    expect(files[PROJECT_PATHS.designSystem]).toContain('sidebar ONLY on Page Bounded Contexts that enable a Sidebar shell');

    const berandaSlice = generateFeatureSlicePrompt(project, 's_beranda');
    expect(berandaSlice).toContain('STANDALONE / ROOT PAGE');
    expect(berandaSlice).toContain('Shared Navigation Shell: **NONE**');
    expect(berandaSlice).not.toContain('DASHBOARD');
    expect(berandaSlice).not.toContain('UNIT RUMAH');
    expect(berandaSlice).not.toMatch(/\b(GET|POST|PUT|DELETE)\b/);
  });

  it('supports optional page-own navbar (default none) without leaking to root layout or other pages', async () => {
    const project = makeFixtureProject(NEXTJS_PRISMA_PRESET);
    const pHome = project.nodes.find((n) => n.id === 'p_home') as VcmNode<PageNodeData>;
    pHome.data.navigation = {
      type: 'navbar',
      description: 'Logo kiri, menu kanan',
      items: [
        { id: 'hn1', label: 'Produk', kind: 'page', targetPageId: 'p_produk' },
        { id: 'hn2', label: 'Hubungi', kind: 'modal', description: 'Popup form kontak' },
        { id: 'hn3', label: 'Brosur', kind: 'link', targetUrl: 'javascript:alert(1)' },
      ],
    };

    const sanitized = sanitizeLoadedProject(JSON.parse(JSON.stringify(project)))!;
    const loadedHome = sanitized.nodes.find((n) => n.id === 'p_home') as VcmNode<PageNodeData>;
    expect(loadedHome.data.navigation?.type).toBe('navbar');
    expect(loadedHome.data.navigation?.items[2].targetUrl).toBeUndefined();

    const files = generateAllProjectFiles(sanitized);
    expect(files[PROJECT_PATHS.prd]).toContain('**Navigasi Khusus Halaman:** Navbar Atas');
    expect(files[PROJECT_PATHS.architecture]).toContain('**Navigasi Khusus Halaman:** Navbar Atas');
    expect(files[PROJECT_PATHS.agents]).toContain('Page-Own Navigation');

    const homeBuild = generateBuildPagePrompt(sanitized, 'p_home');
    expect(homeBuild).toContain('STANDALONE / ROOT PAGE');
    expect(homeBuild).toContain('Page-Own Navigation for "Login": **Top Navbar**');
    expect(homeBuild).toContain('[MODAL] "Hubungi"');
    expect(homeBuild).toContain('Keep the root layout BARE');
    expect(homeBuild).not.toContain('Shared Navigation Shell for "Owner"');

    const homeDesign = generateDesignPrompt(sanitized, 'p_home', 'html');
    expect(homeDesign).toContain('Page-Own Navigation for "Login": **Top Navbar**');

    const dashBuild = generateBuildPagePrompt(sanitized, 'p_dash');
    expect(dashBuild).not.toContain('Page-Own Navigation for "Login"');

    const staticProject: VcmProject = {
      ...sanitized,
      prd: { ...sanitized.prd, techStackPreset: STATIC_STACK_PRESET },
    };
    expect(generateStaticPagePrompt(staticProject, 'p_home')).toContain(
      'Page-Own Navigation for "Login": **Top Navbar**',
    );

    // History records page.navigation_updated
    const baseProject = makeFixtureProject(NEXTJS_PRISMA_PRESET);
    const events = diffProjectHistoryEvents(baseProject, sanitized, '2026-12-27T03:00:00Z');
    expect(events.some((e) => e.type === 'page.navigation_updated')).toBe(true);

    // Deleting target page clears dangling targetPageId inside page-own navigation
    useProjectStore.setState({
      folderPath: null,
      project: sanitized,
      selectedNodeId: null,
      selectedEdgeId: null,
    });
    await useProjectStore.getState().deleteNode('p_produk');
    const updatedHome = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === 'p_home') as VcmNode<PageNodeData>;
    expect(updatedHome.data.navigation?.items[0].targetPageId).toBeUndefined();
  });

  it('generates topological build prompts for Page and Server Bounded Contexts without leaking secrets', () => {
    const project = makeFixtureProject(NEXTJS_PRISMA_PRESET);
    project.prd.databaseConfig = {
      engine: 'postgresql',
      host: 'localhost',
      port: '5432',
      databaseName: 'suite_db',
      username: 'secret_owner_user',
      password: 'TopSecretPassword#9',
      ssl: false,
      sqlitePath: './dev.db',
    };

    const pProduk = project.nodes.find((n) => n.id === 'p_produk') as VcmNode<PageNodeData>;
    pProduk.data.parentPageId = 'p_dash';
    pProduk.position = { x: 60, y: 120 }; // deliberately placed above parent to verify topological sort!
    pProduk.data.access = { visibility: 'public', allRoles: true, roleIds: [] }; // manual override

    const bcOrders = {
      id: 'bc_orders',
      type: 'bounded_context' as const,
      position: { x: 600, y: 80 },
      data: {
        kind: 'bounded_context' as const,
        name: 'Orders',
        routePrefix: 'orders',
        description: 'Mengelola pesanan unit',
        color: '#4f46e5',
        defaultAccess: { visibility: 'private' as const, allRoles: false, roleIds: ['r_owner'] },
      },
    };
    const epList: VcmNode<EndpointNodeData> = {
      id: 'ep_list',
      type: 'endpoint',
      position: { x: 620, y: 260 },
      data: {
        kind: 'endpoint',
        name: 'Daftar Order',
        boundedContextId: 'bc_orders',
        crud: ['read'],
        access: { visibility: 'private', allRoles: false, roleIds: ['r_owner'] },
        description: 'Ambil semua order',
        validationRules: '',
        expectedResult: 'Array order',
      },
    };
    const epDetail: VcmNode<EndpointNodeData> = {
      id: 'ep_detail',
      type: 'endpoint',
      position: { x: 620, y: 100 }, // above parent to verify topological sort
      data: {
        kind: 'endpoint',
        name: 'Detail Order',
        boundedContextId: 'bc_orders',
        parentEndpointId: 'ep_list',
        routePath: ':id',
        crud: ['read', 'update'],
        access: { visibility: 'public', allRoles: true, roleIds: [] },
        description: 'Detail order berdasarkan :id',
        validationRules: 'ID valid',
        expectedResult: 'JSON order',
        params: [
          { id: 'prm1', name: 'id', in: 'path', type: 'string', required: true, example: '12' },
        ],
      },
    };
    project.nodes.push(bcOrders, epList, epDetail);

    const pageCtxPrompt = generateBuildPageContextPrompt(project, 'pc_owner');
    expect(pageCtxPrompt).toContain('<TASK type="build_page_context" context="Owner"');
    expect(pageCtxPrompt).toContain('Shared Navigation Shell for "Owner": **Sidebar**');
    expect(pageCtxPrompt).toContain('STRICT ROOT ISOLATION');
    expect(pageCtxPrompt).toContain('[CUSTOM OVERRIDE - differs from area default]');
    expect(pageCtxPrompt).toContain('<MANDATORY_SECURITY_AUDIT');
    expect(pageCtxPrompt.indexOf('Page "Dashboard"')).toBeLessThan(
      pageCtxPrompt.indexOf('Page "Produk"'),
    );
    expect(pageCtxPrompt).not.toContain('secret_owner_user');
    expect(pageCtxPrompt).not.toContain('TopSecretPassword#9');

    const staticProject: VcmProject = {
      ...project,
      prd: { ...project.prd, techStackPreset: STATIC_STACK_PRESET },
    };
    const staticCtxPrompt = generateBuildPageContextPrompt(staticProject, 'pc_owner');
    expect(staticCtxPrompt).toContain('NO backend server, NO database');
    expect(staticCtxPrompt).not.toContain('<MANDATORY_SECURITY_AUDIT');

    const serverCtxPrompt = generateBuildServerContextPrompt(project, 'bc_orders');
    expect(serverCtxPrompt).toContain('<TASK type="build_server_context" context="Orders"');
    expect(serverCtxPrompt).toContain('API Prefix: `/api/orders`');
    expect(serverCtxPrompt).toContain('Default Access Control: Private (Owner)');
    expect(serverCtxPrompt).toContain('[CUSTOM OVERRIDE - differs from context default]');
    expect(serverCtxPrompt).toContain('<MANDATORY_SECURITY_AUDIT');
    expect(serverCtxPrompt.indexOf('Endpoint "Daftar Order"')).toBeLessThan(
      serverCtxPrompt.indexOf('Endpoint "Detail Order"'),
    );
    expect(serverCtxPrompt).not.toContain('secret_owner_user');
    expect(serverCtxPrompt).not.toContain('TopSecretPassword#9');
  });

  it('defaults Bounded Context roles to Public and cascades Context/Parent changes while keeping manual child overrides', async () => {
    const baseProject = makeFixtureProject(NEXTJS_PRISMA_PRESET);
    baseProject.prd.roles.push({ id: 'r_staff', name: 'Staff', description: '' });

    useProjectStore.setState({
      folderPath: null,
      project: baseProject,
      selectedNodeId: null,
      selectedEdgeId: null,
    });
    const store = useProjectStore.getState();

    // New page_context & bounded_context default to Public
    store.addNode('page_context');
    const newPageCtxId = useProjectStore.getState().selectedNodeId!;
    const newPageCtx = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === newPageCtxId) as VcmNode<PageContextNodeData>;
    expect(newPageCtx.data.defaultAccess?.visibility).toBe('public');

    store.addNode('bounded_context');
    const newServerCtxId = useProjectStore.getState().selectedNodeId!;
    const newServerCtx = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === newServerCtxId) as VcmNode<BoundedContextNodeData>;
    expect(newServerCtx.data.defaultAccess?.visibility).toBe('public');

    // Add 3-level hierarchy under newPageCtx: p1 -> p2 -> p3
    store.addPageToContext(newPageCtxId);
    const p1Id = useProjectStore.getState().selectedNodeId!;
    store.addPageToContext(newPageCtxId);
    const p2Id = useProjectStore.getState().selectedNodeId!;
    store.addPageToContext(newPageCtxId);
    const p3Id = useProjectStore.getState().selectedNodeId!;
    await store.updatePageData(p2Id, { parentPageId: p1Id });
    await store.updatePageData(p3Id, { parentPageId: p2Id });

    // Changing PageContext defaultAccess auto-cascades to all children + grandchildren
    store.updatePageContextData(newPageCtxId, {
      defaultAccess: { visibility: 'private', allRoles: false, roleIds: ['r_owner'] },
    });
    for (const pid of [p1Id, p2Id, p3Id]) {
      const pg = useProjectStore
        .getState()
        .project!.nodes.find((n) => n.id === pid) as VcmNode<PageNodeData>;
      expect(pg.data.access).toEqual({
        visibility: 'private',
        allRoles: false,
        roleIds: ['r_owner'],
      });
    }

    // Changing Parent Page access cascades down to p2 & p3
    await store.updatePageData(p1Id, {
      access: { visibility: 'private', allRoles: false, roleIds: ['r_staff'] },
    });
    const p2After = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === p2Id) as VcmNode<PageNodeData>;
    const p3After = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === p3Id) as VcmNode<PageNodeData>;
    expect(p2After.data.access.roleIds).toEqual(['r_staff']);
    expect(p3After.data.access.roleIds).toEqual(['r_staff']);

    // Manual override on child p3 does NOT affect parent p1 or p2
    await store.updatePageData(p3Id, {
      access: { visibility: 'public', allRoles: true, roleIds: [] },
    });
    const p1Check = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === p1Id) as VcmNode<PageNodeData>;
    const p2Check = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === p2Id) as VcmNode<PageNodeData>;
    const p3Check = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === p3Id) as VcmNode<PageNodeData>;
    expect(p1Check.data.access.roleIds).toEqual(['r_staff']);
    expect(p2Check.data.access.roleIds).toEqual(['r_staff']);
    expect(p3Check.data.access.visibility).toBe('public');

    // Moving standalone page p_home into private page context inherits access
    await store.updatePageData('p_home', { pageContextId: newPageCtxId });
    const movedHome = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === 'p_home') as VcmNode<PageNodeData>;
    expect(movedHome.data.access).toEqual({
      visibility: 'private',
      allRoles: false,
      roleIds: ['r_owner'],
    });

    // Server Bounded Context: add ep1 -> ep2 -> ep3 and verify auto-cascade + override + role cleanup
    store.addEndpointToContext(newServerCtxId);
    const ep1Id = useProjectStore.getState().selectedNodeId!;
    store.addEndpointToContext(newServerCtxId);
    const ep2Id = useProjectStore.getState().selectedNodeId!;
    store.addEndpointToContext(newServerCtxId);
    const ep3Id = useProjectStore.getState().selectedNodeId!;
    store.updateEndpointData(ep2Id, { parentEndpointId: ep1Id });
    store.updateEndpointData(ep3Id, { parentEndpointId: ep2Id });

    const beforeCtxSnap = JSON.parse(JSON.stringify(useProjectStore.getState().project!)) as VcmProject;
    store.updateBoundedContextData(newServerCtxId, {
      defaultAccess: { visibility: 'private', allRoles: false, roleIds: ['r_owner'] },
    });
    for (const eid of [ep1Id, ep2Id, ep3Id]) {
      const ep = useProjectStore
        .getState()
        .project!.nodes.find((n) => n.id === eid) as VcmNode<EndpointNodeData>;
      expect(ep.data.access).toEqual({
        visibility: 'private',
        allRoles: false,
        roleIds: ['r_owner'],
      });
    }

    const histEvents = diffProjectHistoryEvents(
      beforeCtxSnap,
      useProjectStore.getState().project!,
      '2026-12-27T04:00:00Z',
    );
    expect(histEvents.some((e) => e.type === 'bounded_context.access_changed')).toBe(true);

    // Parent endpoint change cascades to ep2 & ep3; child override stays isolated
    store.updateEndpointData(ep1Id, {
      access: { visibility: 'private', allRoles: false, roleIds: ['r_staff'] },
    });
    expect(
      (
        useProjectStore
          .getState()
          .project!.nodes.find((n) => n.id === ep3Id) as VcmNode<EndpointNodeData>
      ).data.access.roleIds,
    ).toEqual(['r_staff']);

    store.updateEndpointData(ep3Id, {
      access: { visibility: 'public', allRoles: true, roleIds: [] },
    });
    expect(
      (
        useProjectStore
          .getState()
          .project!.nodes.find((n) => n.id === ep1Id) as VcmNode<EndpointNodeData>
      ).data.access.roleIds,
    ).toEqual(['r_staff']);

    // Role deletion cleans bounded_context.defaultAccess as well
    expect(store.getRoleAffectedCount('r_owner')).toBeGreaterThan(0);
    store.deleteRole('r_owner');
    const cleanedServerCtx = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === newServerCtxId) as VcmNode<BoundedContextNodeData>;
    expect(cleanedServerCtx.data.defaultAccess?.roleIds).toEqual([]);
  });

  it('makes single-page prompts inside a Bounded Context fully aware of context, parent breadcrumb, siblings, children, and entry points', () => {
    const ctxOwner: VcmNode<PageContextNodeData> = {
      id: 'pc_owner',
      type: 'page_context',
      position: { x: 40, y: 360 },
      data: {
        kind: 'page_context',
        name: 'owner',
        routePrefix: 'owner',
        description: 'Area khusus owner',
        color: '#0369a1',
        defaultAccess: { visibility: 'private', allRoles: false, roleIds: ['r_owner'] },
        navigation: {
          type: 'sidebar',
          description: '',
          items: [
            { id: 'm_dash', label: 'DASHBOARD', kind: 'page', targetPageId: 'p_dash' },
            { id: 'm_unit', label: 'UNIT RUMAH', kind: 'page', targetPageId: 'p_unit' },
          ],
        },
      },
    };
    const pBeranda: VcmNode<PageNodeData> = {
      id: 'p_beranda',
      type: 'page',
      position: { x: 40, y: 40 },
      data: {
        kind: 'page',
        name: 'Beranda',
        slugCode: '100',
        description: 'Halaman utama publik',
        access: { visibility: 'public', allRoles: true, roleIds: [] },
        images: [],
      },
    };
    const pDash: VcmNode<PageNodeData> = {
      id: 'p_dash',
      type: 'page',
      position: { x: 60, y: 430 },
      data: {
        kind: 'page',
        name: 'DASHBOARD',
        slugCode: '201',
        pageContextId: 'pc_owner',
        description: 'Statistik owner',
        access: { visibility: 'private', allRoles: false, roleIds: ['r_owner'] },
        images: [],
      },
    };
    const pUnit: VcmNode<PageNodeData> = {
      id: 'p_unit',
      type: 'page',
      position: { x: 60, y: 620 },
      data: {
        kind: 'page',
        name: 'UNIT RUMAH',
        slugCode: '202',
        pageContextId: 'pc_owner',
        description: 'Daftar unit rumah',
        access: { visibility: 'private', allRoles: false, roleIds: ['r_owner'] },
        images: [],
      },
    };
    const pTambahUnit: VcmNode<PageNodeData> = {
      id: 'p_tambah_unit',
      type: 'page',
      position: { x: 380, y: 620 },
      data: {
        kind: 'page',
        name: 'TAMBAH UNIT RUMAH',
        slugCode: '203',
        pageContextId: 'pc_owner',
        parentPageId: 'p_unit',
        description: 'Form tambah unit rumah',
        access: { visibility: 'private', allRoles: false, roleIds: ['r_owner'] },
        images: [],
      },
    };
    const epAddUnit: VcmNode<EndpointNodeData> = {
      id: 'ep_add_unit',
      type: 'endpoint',
      position: { x: 800, y: 620 },
      data: {
        kind: 'endpoint',
        name: 'Simpan Unit',
        boundedContextId: null,
        crud: ['create'],
        access: { visibility: 'private', allRoles: false, roleIds: ['r_owner'] },
        description: 'Tambah unit rumah baru',
        validationRules: 'Harga > 0',
        expectedResult: 'Unit tersimpan',
      },
    };

    const project: VcmProject = {
      version: 2,
      createdAt: '2026-12-27T00:00:00Z',
      updatedAt: '2026-12-27T00:00:00Z',
      prd: {
        projectName: 'Perumahan Asri',
        description: 'Demo parent awareness',
        language: 'id',
        techStackPreset: NEXTJS_PRISMA_PRESET,
        techStackCustom: '',
        visualTheme: { primaryColor: '#0369a1', style: 'minimal-saas', mode: 'both', notes: '' },
        roles: [{ id: 'r_owner', name: 'Owner', description: '' }],
      },
      nodes: [ctxOwner, pBeranda, pDash, pUnit, pTambahUnit, epAddUnit],
      edges: [
        {
          id: 'sub_unit',
          source: 'p_unit',
          target: 'p_tambah_unit',
          kind: 'page_to_page',
          isChildRoute: true,
        },
        {
          id: 'slice_add_unit',
          source: 'p_tambah_unit',
          target: 'ep_add_unit',
          kind: 'page_to_endpoint',
          status: 'todo',
        },
      ],
    };

    const staticProject: VcmProject = {
      ...project,
      prd: { ...project.prd, techStackPreset: STATIC_STACK_PRESET },
    };
    const migSteps = generateStackMigrationSteps(project, STATIC_STACK_PRESET);
    const migTambahUnit = migSteps.find((s) => s.pageId === 'p_tambah_unit')!;
    const slicePrompt = generateFeatureSlicePrompt(project, 'slice_add_unit');

    for (const content of [
      generateBuildPagePrompt(project, 'p_tambah_unit'),
      generateStaticPagePrompt(staticProject, 'p_tambah_unit'),
      generateDesignPrompt(project, 'p_tambah_unit', 'html'),
      slicePrompt,
      migTambahUnit.prompt,
    ]) {
      expect(content).toContain('CONTEXT INTEGRATION (NOT A STANDALONE PAGE)');
      expect(content).toContain('Direct Parent Page: "UNIT RUMAH" (`/owner/unit-rumah`)');
      expect(content).toContain(
        'Hierarchy / Breadcrumb Path: Area "owner" (`/owner`) -> "UNIT RUMAH" (`/owner/unit-rumah`) -> "TAMBAH UNIT RUMAH" (`/owner/unit-rumah/tambah-unit-rumah`)',
      );
      expect(content).toContain('Other Pages in "owner"');
      expect(content).toContain('"DASHBOARD" (`/owner/dashboard`)');
      expect(content).toContain('INCOMING ENTRY POINTS');
      expect(content).toContain('DO NOT duplicate the area\'s Shared Navigation Shell inside this page file');
    }
    expect(slicePrompt).not.toMatch(/\b(GET|POST|PUT|DELETE)\b/);

    // Parent page lists child sub-pages
    const parentBuild = generateBuildPagePrompt(project, 'p_unit');
    expect(parentBuild).toContain(
      'CHILD SUB-PAGES UNDER THIS PAGE: "TAMBAH UNIT RUMAH" (`/owner/unit-rumah/tambah-unit-rumah`)',
    );

    // Standalone Beranda stays completely isolated (no false context leak)
    const berandaBuild = generateBuildPagePrompt(project, 'p_beranda');
    expect(berandaBuild).not.toContain('CONTEXT INTEGRATION');
    expect(berandaBuild).not.toContain('Bounded Context "owner"');
    expect(berandaBuild).not.toContain('`/owner');
    expect(berandaBuild).not.toContain('DASHBOARD');
    expect(berandaBuild).not.toContain('UNIT RUMAH');
  });
});
