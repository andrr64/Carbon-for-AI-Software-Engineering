import { describe, expect, it } from 'vitest';
import {
  generateBootstrapPrompt,
  generateDesignPrompt,
  generateFeatureSlicePrompt,
} from '../src/shared/prompts';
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
  it('generates PNG and HTML design prompts including UI design system leveling, optional icons, and connected Endpoints / Bounded Contexts', () => {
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
    expect(pngPrompt).toContain('full-page vertikal');
    expect(pngPrompt).toContain('Tentang Kami');
    expect(pngPrompt).toContain('Modern Glass & AI');
    expect(pngPrompt).toContain('Leveling Warna Utama');
    expect(pngPrompt).toContain('Lucide Icons');

    const htmlPrompt = generateDesignPrompt(project, 'p1', 'html');
    expect(htmlPrompt).toContain('HTML + Tailwind CSS');
    expect(htmlPrompt).toContain('Buat Transaksi');
    expect(htmlPrompt).toContain('Bounded Context "Laporan"');
  });

  it('generates Bootstrap prompt referencing DESIGN_SYSTEM.md, Bounded Context, GEMINI.md, AGENTS.md, SCHEMA.md, and .env.example structure without leaking real .env secrets', () => {
    const prompt = generateBootstrapPrompt(createPromptProject());
    expect(prompt).toContain('GEMINI.md');
    expect(prompt).toContain('AGENTS.md');
    expect(prompt).toContain('DESIGN_SYSTEM.md');
    expect(prompt).toContain('Bounded Context');
    expect(prompt).toContain('SCHEMA.md');
    expect(prompt).toContain('.env.example');
    expect(prompt).toContain('DB_USER="your_db_username"');
    expect(prompt).toContain('DATABASE_URL="postgresql://your_db_username:your_db_password@localhost:5432/your_database_name"');
    expect(prompt).not.toContain('private_admin_user');
    expect(prompt).not.toContain('DoNotLeakPassword!99');
    expect(prompt).not.toContain('secret.db.host');
  });

  it('generates vertical slice feature prompt for Page -> Endpoint with DESIGN_SYSTEM.md, auto SCHEMA.md mapping and no HTTP verbs', () => {
    const prompt = generateFeatureSlicePrompt(createPromptProject(), 's1');
    expect(prompt).toContain('DESIGN_SYSTEM.md');
    expect(prompt).toContain(
      'docs/designs/halaman-kasir-482-01.png, docs/designs/halaman-kasir-482-02.png',
    );
    expect(prompt).toContain('Bounded Context "Transaksi"');
    expect(prompt).toContain('create, update');
    expect(prompt).toContain('Otomatis oleh AI dari SCHEMA.md');
    expect(prompt).toContain('orders, products');
    expect(prompt).not.toMatch(/\b(GET|POST|PUT|DELETE)\b/);
  });

  it('generates vertical slice feature prompt for direct Page -> Bounded Context connections', () => {
    const prompt = generateFeatureSlicePrompt(createPromptProject(), 's_ctx');
    expect(prompt).toContain('Bounded Context "Laporan"');
    expect(prompt).toContain('Rancang dan implementasikan sendiri seluruh endpoint/CRUD');
    expect(prompt).toContain('Otomatis oleh AI dari SCHEMA.md');
  });
});
