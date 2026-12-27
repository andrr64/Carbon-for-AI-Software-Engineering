import { describe, expect, it } from 'vitest';
import {
  generateBuildEndpointPrompt,
  generateBuildPageContextPrompt,
  generateBuildPagePrompt,
  generateBuildServerContextPrompt,
  generateMultiNodePrompt,
} from '../src/shared/prompts';
import { NEXTJS_PRISMA_PRESET, STATIC_STACK_PRESET } from '../src/shared/stackMode';
import type { VcmProject } from '../src/shared/types';
import { createDefaultAccess } from '../src/shared/validation';

function buildSampleProject(preset = NEXTJS_PRISMA_PRESET): VcmProject {
  return {
    version: 2,
    createdAt: '2026-12-27T00:00:00.000Z',
    updatedAt: '2026-12-27T00:00:00.000Z',
    prd: {
      projectName: 'Toko Contoh',
      description: 'Aplikasi toko sederhana',
      language: 'id',
      techStackPreset: preset,
      techStackCustom: '',
      visualTheme: {
        primaryColor: '#2563eb',
        style: 'modern',
        mode: 'light',
        notes: '',
      },
      roles: [{ id: 'role_admin', name: 'Admin', description: 'Pengelola' }],
    },
    nodes: [
      {
        id: 'db_produk',
        type: 'database',
        position: { x: 1200, y: 80 },
        data: {
          kind: 'database',
          name: 'produk',
          description: 'Data produk',
          columns: [
            {
              id: 'c1',
              name: 'nama',
              type: 'text',
              required: true,
              notes: '',
            },
          ],
        },
      },
      {
        id: 'ctx_produk',
        type: 'bounded_context',
        position: { x: 600, y: 80 },
        size: { width: 520, height: 320 },
        data: {
          kind: 'bounded_context',
          name: 'Produk',
          routePrefix: 'produk',
          description: 'Modul katalog produk',
          color: '#4f46e5',
          defaultAccess: createDefaultAccess(),
        },
      },
      {
        id: 'ep_detail',
        type: 'endpoint',
        position: { x: 640, y: 150 },
        data: {
          kind: 'endpoint',
          name: 'Detail Produk',
          boundedContextId: 'ctx_produk',
          crud: ['read'],
          access: { visibility: 'private', allRoles: false, roleIds: ['role_admin'] },
          description: 'Ambil detail produk berdasarkan :id',
          validationRules: 'id wajib valid',
          expectedResult: 'Detail produk dikembalikan',
          params: [
            {
              id: 'p1',
              name: 'id',
              in: 'path',
              type: 'string',
              required: true,
              example: 'prod_1',
            },
          ],
        },
      },
      {
        id: 'ep_standalone',
        type: 'endpoint',
        position: { x: 640, y: 450 },
        data: {
          kind: 'endpoint',
          name: 'Cek Kesehatan',
          boundedContextId: null,
          crud: ['read'],
          access: createDefaultAccess(),
          description: 'Status server',
          validationRules: '',
          expectedResult: 'Mengembalikan ok',
        },
      },
      {
        id: 'pctx_admin',
        type: 'page_context',
        position: { x: 40, y: 80 },
        size: { width: 380, height: 320 },
        data: {
          kind: 'page_context',
          name: 'Admin',
          routePrefix: 'admin',
          description: 'Area admin',
          color: '#0369a1',
          defaultAccess: createDefaultAccess(),
        },
      },
      {
        id: 'pg_dashboard',
        type: 'page',
        position: { x: 60, y: 160 },
        data: {
          kind: 'page',
          name: 'Dashboard',
          slugCode: '101',
          pageContextId: 'pctx_admin',
          description: 'Ringkasan toko',
          sections: [],
          access: createDefaultAccess(),
          images: [],
        },
      },
      {
        id: 'pg_beranda',
        type: 'page',
        position: { x: 60, y: 460 },
        data: {
          kind: 'page',
          name: 'Beranda',
          slugCode: '102',
          description: 'Halaman utama publik',
          sections: [],
          access: createDefaultAccess(),
          images: [],
        },
      },
    ],
    edges: [
      {
        id: 'e1',
        source: 'pg_dashboard',
        target: 'ep_detail',
        kind: 'page_to_endpoint',
        status: 'todo',
      },
    ],
  };
}

describe('generateBuildEndpointPrompt', () => {
  it('includes path, params, Zod strict validation, and OWASP Top 10:2025', () => {
    const project = buildSampleProject();
    const prompt = generateBuildEndpointPrompt(project, 'ep_detail');

    expect(prompt).toContain('<TASK type="build_endpoint"');
    expect(prompt).toContain('/api/produk/detail-produk');
    expect(prompt).toContain(':id');
    expect(prompt).toContain('Zod `.strict()`');
    expect(prompt).toContain('OWASP Top 10:2025');
    expect(prompt).toContain('Dashboard');
  });

  it('returns empty string for non-endpoint id', () => {
    const project = buildSampleProject();
    expect(generateBuildEndpointPrompt(project, 'pg_beranda')).toBe('');
  });
});

describe('generateMultiNodePrompt', () => {
  it('orders Database -> Server -> Frontend and deduplicates selected children under selected contexts', () => {
    const project = buildSampleProject();
    // Pass intentionally reversed order + include child nodes alongside parent contexts
    const prompt = generateMultiNodePrompt(project, [
      'pg_beranda',
      'pg_dashboard',
      'pctx_admin',
      'ep_detail',
      'ep_standalone',
      'ctx_produk',
      'db_produk',
    ]);

    expect(prompt).toContain('<MULTI_TASK_EXECUTION_CONTRACT count="5"');
    expect(prompt).toContain('Deduplication Notes:');
    expect(prompt).toContain('Covered inside selected Server Bounded Context(s)');
    expect(prompt).toContain('"Detail Produk"');
    expect(prompt).toContain('Covered inside selected Page Bounded Context(s)');
    expect(prompt).toContain('"Dashboard"');

    const dbIdx = prompt.indexOf('STEP 1/5: Database Tables (produk)');
    const ctxIdx = prompt.indexOf('STEP 2/5: Server Bounded Context "Produk"');
    const epIdx = prompt.indexOf('STEP 3/5: Server Endpoint "Cek Kesehatan"');
    const pctxIdx = prompt.indexOf('STEP 4/5: Page Bounded Context "Admin"');
    const pgIdx = prompt.indexOf('STEP 5/5: Page "Beranda"');

    expect(dbIdx).toBeGreaterThan(-1);
    expect(ctxIdx).toBeGreaterThan(dbIdx);
    expect(epIdx).toBeGreaterThan(ctxIdx);
    expect(pctxIdx).toBeGreaterThan(epIdx);
    expect(pgIdx).toBeGreaterThan(pctxIdx);
  });

  it('excludes server and database nodes when project is in static mode', () => {
    const project = buildSampleProject(STATIC_STACK_PRESET);
    const prompt = generateMultiNodePrompt(project, [
      'db_produk',
      'ep_standalone',
      'pg_beranda',
    ]);

    expect(prompt).toContain('mode="static"');
    expect(prompt).toContain('count="1"');
    expect(prompt).toContain('Page "Beranda"');
    expect(prompt).not.toContain('Database Tables');
    expect(prompt).not.toContain('Cek Kesehatan');
  });

  it('hoists repeated global contracts and instructions to appear exactly once', () => {
    const project = buildSampleProject();
    const rawTotal =
      generateBuildServerContextPrompt(project, 'ctx_produk').length +
      generateBuildEndpointPrompt(project, 'ep_standalone').length +
      generateBuildPageContextPrompt(project, 'pctx_admin').length +
      generateBuildPagePrompt(project, 'pg_beranda').length;

    const prompt = generateMultiNodePrompt(project, [
      'ctx_produk',
      'ep_standalone',
      'pctx_admin',
      'pg_beranda',
    ]);

    expect(prompt).toContain('<SHARED_GLOBAL_CONTRACTS');

    const countOccurrences = (needle: string) => prompt.split(needle).length - 1;
    expect(countOccurrences('APP UI COPY LANGUAGE (MANDATORY):')).toBe(1);
    expect(countOccurrences('<SECURITY_BOUNDARY>')).toBe(1);
    expect(countOccurrences('<ACTIVE_STACK name=')).toBe(1);
    expect(countOccurrences('<BROWSER_SYSTEM_CONTRACT')).toBe(1);
    expect(countOccurrences('<MANDATORY_FRONTEND_SECURITY_AUDIT')).toBe(1);
    expect(countOccurrences('<MANDATORY_ANTISLOP_UI_HUMAN_COPYWRITING')).toBe(1);
    expect(countOccurrences('<MANDATORY_COLOR_THEORY_CONTRACT')).toBe(1);
    expect(countOccurrences('<CRITICAL_RULES_ANTI_HALLUCINATION>')).toBe(1);
    expect(countOccurrences('<FINAL_REPORT_FORMAT>')).toBe(1);
    expect(countOccurrences('<TASK ')).toBe(4);
    expect(countOccurrences('\n<SPEC_DATA>\n')).toBe(4);
    expect(countOccurrences('<EXACT_EXECUTION_STEPS>')).toBe(4);
    expect(prompt.length).toBeLessThan(rawTotal * 0.65);
  });
});
