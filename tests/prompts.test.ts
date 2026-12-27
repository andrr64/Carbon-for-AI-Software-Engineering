import { describe, expect, it } from 'vitest';
import { generateAgentInstructionsMarkdown } from '../src/shared/generators';
import {
  generateBootstrapPrompt,
  generateBrowserAuthGatePrompt,
  generateBrowserNotifierPrompt,
  generateBuildEndpointPrompt,
  generateBuildPageContextPrompt,
  generateBuildPagePrompt,
  generateBuildServerContextPrompt,
  generateDesignPrompt,
  generateFeatureSlicePrompt,
  generatePageNavigationPrompt,
  generateStaticPagePrompt,
} from '../src/shared/prompts';
import { STATIC_STACK_PRESET } from '../src/shared/stackMode';
import type { VcmProject } from '../src/shared/types';

function createPromptProject(): VcmProject {
  return {
    version: 1,
    createdAt: '',
    updatedAt: '',
    prd: {
      projectName: 'TokoKu',
      description: 'POS app',
      language: 'id',
      techStackPreset: 'Next.js',
      techStackCustom: '',
      visualTheme: { primaryColor: '#2563eb', style: 'Modern', notes: '' },
      roles: [{ id: 'r1', name: 'Kasir', description: '' }],
      databaseConfig: {
        engine: 'postgresql',
        host: 'secret.db.host',
        port: '5432',
        databaseName: 'tokoku_secret',
        username: 'private_admin_user',
        password: 'DoNotLeakPassword!99',
        ssl: false,
        sqlitePath: './dev.db',
      },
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
          description: 'Pilih item dan bayar',
          access: { visibility: 'private', allRoles: false, roleIds: ['r1'] },
          images: [
            { id: 'i2', filename: 'halaman-kasir-482-02.png', order: 2 },
            { id: 'i1', filename: 'halaman-kasir-482-01.png', order: 1 },
          ],
        },
      },
      {
        id: 'p_static',
        type: 'page',
        position: { x: 0, y: 200 },
        data: {
          kind: 'page',
          name: 'Tentang Kami',
          slugCode: '215',
          description: 'Halaman informasi publik',
          access: { visibility: 'public', allRoles: true, roleIds: [] },
          images: [],
        },
      },
      {
        id: 'bc1',
        type: 'bounded_context',
        position: { x: 560, y: 0 },
        data: {
          kind: 'bounded_context',
          name: 'Transaksi',
          description: 'Mengurus checkout & pembayaran',
          color: '#6366f1',
        },
      },
      {
        id: 'bc_auto',
        type: 'bounded_context',
        position: { x: 560, y: 380 },
        data: {
          kind: 'bounded_context',
          name: 'Laporan',
          description: 'Rekap penjualan harian',
          color: '#10b981',
        },
      },
      {
        id: 'e1',
        type: 'endpoint',
        position: { x: 600, y: 40 },
        data: {
          kind: 'endpoint',
          name: 'Buat Transaksi',
          boundedContextId: 'bc1',
          crud: ['create', 'update'],
          access: { visibility: 'private', allRoles: false, roleIds: ['r1'] },
          description: 'Simpan transaksi dan kurangi stok',
          validationRules: 'Stok cukup',
          expectedResult: 'Struk transaksi',
        },
      },
      {
        id: 'd1',
        type: 'database',
        position: { x: 1300, y: 0 },
        data: { kind: 'database', name: 'orders', description: '', columns: [] },
      },
      {
        id: 'd2',
        type: 'database',
        position: { x: 1300, y: 180 },
        data: { kind: 'database', name: 'products', description: '', columns: [] },
      },
    ],
    edges: [
      { id: 's1', source: 'p1', target: 'e1', kind: 'page_to_endpoint', status: 'todo' },
      { id: 's_ctx', source: 'p1', target: 'bc_auto', kind: 'page_to_context', status: 'todo' },
    ],
  };
}

describe('prompt generators', () => {
  it('generates English directive PNG and HTML design prompts preserving Indonesian app copy rule when language=id', () => {
    const project = createPromptProject();
    project.prd.uiDesignSystem = {
      templateId: 'glass-modern',
      primaryColor: '#7c3aed',
      colorPresetId: 'violet',
      mode: 'dark',
      iconLibrary: 'lucide',
      iconStyle: 'outline',
      notes: 'Smooth blur cards',
    };
    const pngPrompt = generateDesignPrompt(project, 'p_static', 'png');
    expect(pngPrompt).toContain('<TASK type="ui_design" format="png">');
    expect(pngPrompt).toContain('full-page vertical web UI mockup');
    expect(pngPrompt).toContain('Tentang Kami');
    expect(pngPrompt).toContain('Modern Glass & AI');
    expect(pngPrompt).toContain('Primary Color Scale (50-900)');
    expect(pngPrompt).toContain('Lucide Icons');
    expect(pngPrompt).toContain('natural Bahasa Indonesia');

    const htmlPrompt = generateDesignPrompt(project, 'p1', 'html');
    expect(htmlPrompt).toContain('HTML + Tailwind CSS');
    expect(htmlPrompt).toContain('Buat Transaksi');
    expect(htmlPrompt).toContain('Bounded Context "Laporan"');
  });

  it('generates structured English Bootstrap prompt referencing specs and .env.example without leaking real secrets', () => {
    const prompt = generateBootstrapPrompt(createPromptProject());
    expect(prompt).toContain('<TASK type="bootstrap_fullstack"');
    expect(prompt).toContain('<TECH_STACK_CONTRACT');
    expect(prompt).toContain('<EXACT_EXECUTION_STEPS>');
    expect(prompt).toContain('<FINAL_REPORT_FORMAT>');
    expect(prompt).toContain('GEMINI.md');
    expect(prompt).toContain('AGENTS.md');
    expect(prompt).toContain('DESIGN_SYSTEM.md');
    expect(prompt).toContain('Bounded Context');
    expect(prompt).toContain('SCHEMA.md');
    expect(prompt).toContain('.env.example');
    expect(prompt).toContain('DB_USER="your_db_username"');
    expect(prompt).toContain('DATABASE_URL="postgresql://your_db_username:your_db_password@localhost:5432/your_database_name"');
    expect(prompt).toContain('natural Bahasa Indonesia');
    expect(prompt).not.toContain('private_admin_user');
    expect(prompt).not.toContain('DoNotLeakPassword!99');
    expect(prompt).not.toContain('secret.db.host');
  });

  it('generates vertical slice feature prompt for Page -> Endpoint with auto SCHEMA.md mapping and no HTTP verbs', () => {
    const prompt = generateFeatureSlicePrompt(createPromptProject(), 's1');
    expect(prompt).toContain('<TASK type="vertical_slice" kind="page_to_endpoint"');
    expect(prompt).toContain('DESIGN_SYSTEM.md');
    expect(prompt).toContain(
      'docs/designs/halaman-kasir-482-01.png, docs/designs/halaman-kasir-482-02.png',
    );
    expect(prompt).toContain('Bounded Context "Transaksi"');
    expect(prompt).toContain('create, update');
    expect(prompt).toContain('auto-mapped from docs/specs/SCHEMA.md');
    expect(prompt).toContain('orders, products');
    expect(prompt).not.toMatch(/\b(GET|POST|PUT|DELETE)\b/);
  });

  it('generates vertical slice feature prompt for direct Page -> Bounded Context connections', () => {
    const prompt = generateFeatureSlicePrompt(createPromptProject(), 's_ctx');
    expect(prompt).toContain('<TASK type="vertical_slice" kind="page_to_context"');
    expect(prompt).toContain('Bounded Context "Laporan"');
    expect(prompt).toContain('Design and implement ALL required endpoints/CRUD operations');
    expect(prompt).toContain('auto-mapped from docs/specs/SCHEMA.md');
  });

  it('generates Build Page prompts in directive English for full-stack and static stacks', () => {
    const project = createPromptProject();
    const p1 = project.nodes.find((n) => n.id === 'p1');
    if (p1?.type === 'page') {
      p1.data.sections = [
        {
          id: 'sec1',
          title: 'Katalog',
          content: 'Daftar barang cepat',
          grid: {
            columns: 2,
            items: [{ id: 'gi1', title: 'Produk', content: 'Kartu harga' }],
          },
        },
      ];
    }
    project.edges.push({
      id: 'nav1',
      source: 'p1',
      target: 'p_static',
      kind: 'page_to_page',
      label: 'Info Toko',
    });

    const fullId = generateBuildPagePrompt(project, 'p1');
    expect(fullId).toContain('<TASK type="build_page" page="Halaman Kasir"');
    expect(fullId).toContain('SCHEMA.md');
    expect(fullId).toContain('Private (Kasir)');
    expect(fullId).toContain('SECTION 1 (Katalog)');
    expect(fullId).toContain('Grid Layout (2 columns):');
    expect(fullId).toContain('docs/designs/halaman-kasir-482-01.png');
    expect(fullId).toContain('Endpoint "Buat Transaksi"');
    expect(fullId).toContain('Bounded Context "Laporan"');
    expect(fullId).toContain('Navigate to "Tentang Kami" (Info Toko)');
    expect(fullId).toContain('natural Bahasa Indonesia');

    project.prd.language = 'en';
    const fullEn = generateBuildPagePrompt(project, 'p1');
    expect(fullEn).toContain('Build the "Halaman Kasir" page');
    expect(fullEn).toContain('Connected Server Capabilities:');
    expect(fullEn).toContain('Grid Layout (2 columns):');
    expect(fullEn).toContain('in clear English');

    project.prd.techStackPreset = STATIC_STACK_PRESET;
    const staticEn = generateBuildPagePrompt(project, 'p1');
    expect(staticEn).toContain('Build the static page "Halaman Kasir" using semantic HTML5');
    expect(staticEn).not.toContain('SCHEMA.md');
  });

  it('includes <SECURITY_BOUNDARY> guardrails and docs/specs/ paths in all prompts regardless of app language', () => {
    for (const language of ['id', 'en'] as const) {
      const project = createPromptProject();
      project.prd.language = language;
      expect(generateBootstrapPrompt(project)).toContain('<SECURITY_BOUNDARY>');
      expect(generateBootstrapPrompt(project)).toContain('docs/specs/SCHEMA.md');
      expect(generateFeatureSlicePrompt(project, 's1')).toContain('<SECURITY_BOUNDARY>');
      expect(generateBuildPagePrompt(project, 'p1')).toContain('<SECURITY_BOUNDARY>');
      expect(generateDesignPrompt(project, 'p1', 'html')).toContain('<SECURITY_BOUNDARY>');
    }
  });

  it('includes strict Zod server validation and PASSWORD_HASH_CONTRACT rules across server prompts without HTTP verb leakage', () => {
    const project = createPromptProject();
    const userTable = project.nodes.find((n) => n.id === 'd1');
    if (userTable?.type === 'database') {
      userTable.data.columns.push({
        id: 'pw1',
        name: 'password_hash',
        type: 'password_hash',
        passwordHash: {
          algorithm: 'md5',
          useRandomSalt: false,
        },
        required: true,
        notes: '',
      });
    }

    const bootstrap = generateBootstrapPrompt(project);
    const slice = generateFeatureSlicePrompt(project, 's1');
    const endpoint = generateBuildEndpointPrompt(project, 'e1');
    const serverCtx = generateBuildServerContextPrompt(project, 'bc1');

    for (const prompt of [bootstrap, slice, endpoint, serverCtx]) {
      expect(prompt).toContain('<MANDATORY_ZOD_SERVER_VALIDATION library="zod">');
      expect(prompt).toContain('.strict()');
      expect(prompt).toContain('.safeParse()');
      expect(prompt).toContain('z.infer');
      expect(prompt).toContain('<PASSWORD_HASH_CONTRACT>');
      expect(prompt).toContain('orders.password_hash');
      expect(prompt).toContain('md5 (unsalted, INSECURE)');
      expect(prompt).toContain('SECURITY WARNING');
    }

    expect(slice).not.toMatch(/\b(GET|POST|PUT|DELETE)\b/);
  });

  it('embeds antislop-ui, antislop-human, and antislop-copywriting contracts in every prompt and AGENTS.md', () => {
    const project = createPromptProject();
    project.nodes.push({
      id: 'pc_1',
      type: 'page_context',
      position: { x: 0, y: 0 },
      data: {
        kind: 'page_context',
        name: 'Area Kasir',
        description: 'Operasional kasir',
        color: '#0369a1',
      },
    });
    project.nodes.push({
      id: 'p_2',
      type: 'page',
      position: { x: 40, y: 200 },
      data: {
        kind: 'page',
        name: 'Riwayat',
        slugCode: 'riwayat',
        pageContextId: 'pc_1',
        description: 'Daftar transaksi',
        access: { visibility: 'private', allRoles: true, roleIds: [] },
        images: [],
      },
    });
    project.edges.push({
      id: 'e_nav',
      kind: 'page_to_page',
      source: 'p1',
      target: 'p_2',
      label: 'Lihat Riwayat',
    });

    const fullPrompts = [
      generateDesignPrompt(project, 'p1', 'png'),
      generateDesignPrompt(project, 'p1', 'html'),
      generateBootstrapPrompt(project),
      generateFeatureSlicePrompt(project, 's1'),
      generateFeatureSlicePrompt(project, 's_ctx'),
      generatePageNavigationPrompt(project, 'e_nav'),
      generateBuildPagePrompt(project, 'p1'),
      generateBuildPageContextPrompt(project, 'pc_1'),
      generateBrowserNotifierPrompt(project),
      generateBrowserAuthGatePrompt(project),
    ];

    for (const text of fullPrompts) {
      expect(text).toContain(
        '<MANDATORY_ANTISLOP_UI_HUMAN_COPYWRITING skills="antislop-ui, antislop-human, antislop-copywriting">',
      );
      expect(text).toContain('[ANTISLOP-UI');
      expect(text).toContain('[ANTISLOP-HUMAN');
      expect(text).toContain('[ANTISLOP-COPYWRITING');
      expect(text).toContain('<MANDATORY_COLOR_THEORY_CONTRACT');
    }

    const staticProject: VcmProject = {
      ...project,
      prd: { ...project.prd, techStackPreset: STATIC_STACK_PRESET },
    };
    expect(generateBootstrapPrompt(staticProject)).toContain(
      '<MANDATORY_ANTISLOP_UI_HUMAN_COPYWRITING',
    );
    expect(generateStaticPagePrompt(staticProject, 'p1')).toContain(
      '<MANDATORY_ANTISLOP_UI_HUMAN_COPYWRITING',
    );
    expect(generateAgentInstructionsMarkdown(staticProject, 'AGENTS.md')).toContain(
      'Mandatory Antislop UI, Human Accessibility & Copywriting Rules',
    );
    expect(generateAgentInstructionsMarkdown(staticProject, 'AGENTS.md')).toContain(
      'Mandatory Color Theory & WCAG AA Polarity Rules',
    );
    expect(generateAgentInstructionsMarkdown(project, 'AGENTS.md')).toContain(
      'Mandatory Antislop UI, Human Accessibility & Copywriting Rules',
    );
    expect(generateAgentInstructionsMarkdown(project, 'AGENTS.md')).toContain(
      'Mandatory Color Theory & WCAG AA Polarity Rules',
    );

    const backendPrompts = [
      generateBuildServerContextPrompt(project, 'bc1'),
      generateBuildEndpointPrompt(project, 'e1'),
    ];
    for (const text of backendPrompts) {
      expect(text).toContain('<MANDATORY_ANTISLOP_COPYWRITING scope="api_messages">');
    }
  });
});
