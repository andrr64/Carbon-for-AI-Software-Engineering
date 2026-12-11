import { describe, expect, it } from 'vitest';
import { generateAllProjectFiles } from '../src/shared/generators';
import type { VcmProject } from '../src/shared/types';

function makeSampleProject(language: 'id' | 'en'): VcmProject {
  return {
    version: 1,
    createdAt: '2026-12-08T00:00:00Z',
    updatedAt: '2026-12-08T00:00:00Z',
    prd: {
      projectName: 'TokoKu',
      description: 'Point of sale application',
      language,
      techStackPreset: 'Next.js + Prisma',
      techStackCustom: '',
      visualTheme: {
        primaryColor: '#2563eb',
        style: 'Modern Minimalist',
        notes: 'High contrast buttons',
      },
      roles: [{ id: 'r_cashier', name: 'Cashier', description: 'Handles checkout' }],
      databaseConfig: {
        engine: 'postgresql',
        host: 'prod-db.internal',
        port: '5432',
        databaseName: 'tokoku_prod',
        username: 'secret_db_user',
        password: 'UltraSecretPassword123!',
        ssl: true,
        sqlitePath: './dev.db',
      },
    },
    nodes: [
      {
        id: 'p1',
        type: 'page',
        position: { x: 50, y: 80 },
        data: {
          kind: 'page',
          name: 'Cashier Page',
          slugCode: '482',
          description: 'Select products and checkout',
          access: { visibility: 'private', allRoles: false, roleIds: ['r_cashier'] },
          images: [{ id: 'i1', filename: 'cashier-page-482-01.png', order: 1 }],
        },
      },
      {
        id: 'bc1',
        type: 'bounded_context',
        position: { x: 560, y: 60 },
        data: { kind: 'bounded_context', name: 'Orders', description: 'Checkout', color: '#6366f1' },
      },
      {
        id: 'e1',
        type: 'endpoint',
        position: { x: 600, y: 120 },
        data: {
          kind: 'endpoint',
          name: 'Create Order',
          boundedContextId: 'bc1',
          crud: ['create', 'update'],
          access: { visibility: 'private', allRoles: false, roleIds: ['r_cashier'] },
          description: 'Create order and deduct stock',
          validationRules: 'Stock >= quantity',
          expectedResult: 'Order receipt',
        },
      },
      {
        id: 'e2',
        type: 'endpoint',
        position: { x: 600, y: 400 },
        data: {
          kind: 'endpoint',
          name: 'Health Check',
          boundedContextId: null,
          crud: ['read'],
          access: { visibility: 'public', allRoles: true, roleIds: [] },
          description: 'Return app health',
          validationRules: '',
          expectedResult: 'OK',
        },
      },
      {
        id: 'd1',
        type: 'database',
        position: { x: 1320, y: 80 },
        data: {
          kind: 'database',
          name: 'orders',
          description: 'Customer orders',
          columns: [
            { id: 'c1', name: 'total_amount', type: 'decimal', required: true, notes: '' },
          ],
        },
      },
      {
        id: 'd2',
        type: 'database',
        position: { x: 1320, y: 280 },
        data: {
          kind: 'database',
          name: 'products',
          description: 'Store items',
          columns: [{ id: 'c2', name: 'stock', type: 'number', required: true, notes: '' }],
        },
      },
    ],
    edges: [
      { id: 's1', source: 'p1', target: 'e1', kind: 'page_to_endpoint', status: 'done' },
      { id: 's2', source: 'p1', target: 'bc1', kind: 'page_to_context', status: 'in_progress' },
      {
        id: 'rel1',
        source: 'd1',
        target: 'd2',
        kind: 'database_relation',
        cardinality: 'many_to_many',
      },
    ],
  };
}

describe('markdown generators', () => {
  it('generates all 6 required files including DESIGN_SYSTEM.md, AGENTS.md, Bounded Context slices, and auto SCHEMA.md guidance', () => {
    const filesId = generateAllProjectFiles(makeSampleProject('id'));
    expect(Object.keys(filesId).sort()).toEqual([
      'AGENTS.md',
      'ARCHITECTURE.md',
      'DESIGN_SYSTEM.md',
      'GEMINI.md',
      'PRD.md',
      'SCHEMA.md',
    ]);

    for (const content of Object.values(filesId)) {
      expect(content.toLowerCase()).not.toContain('kementerian');
      expect(content).not.toContain('secret_db_user');
      expect(content).not.toContain('UltraSecretPassword123!');
    }

    expect(filesId['PRD.md']).toContain('DESIGN_SYSTEM.md');
    expect(filesId['DESIGN_SYSTEM.md']).toContain('Leveling Warna Utama');
    expect(filesId['DESIGN_SYSTEM.md']).toContain('--color-primary-600');
    expect(filesId['GEMINI.md']).toContain('DESIGN_SYSTEM.md');
    expect(filesId['GEMINI.md']).toContain('.env.example');
    expect(filesId['AGENTS.md']).toContain('DESIGN_SYSTEM.md');
    expect(filesId['AGENTS.md']).toContain('PostgreSQL');
    expect(filesId['SCHEMA.md']).toContain('DATABASE_URL');
    expect(filesId['ARCHITECTURE.md']).toContain('Bounded Context: Orders');
    expect(filesId['ARCHITECTURE.md']).toContain('Standalone / Di Luar Bounded Context');
    expect(filesId['ARCHITECTURE.md']).toContain('Create, Update');
    expect(filesId['ARCHITECTURE.md']).toContain('Auto DB via SCHEMA.md');
    expect(filesId['ARCHITECTURE.md']).toContain('**Bounded Context** `Orders`');
    expect(filesId['SCHEMA.md']).toContain('`id` *(auto)*');
    expect(filesId['SCHEMA.md']).toContain('`created_at` *(auto)*');
    expect(filesId['SCHEMA.md']).toContain('`updated_at` *(auto)*');
    expect(filesId['SCHEMA.md']).toContain('many_to_many');
  });

  it('switches output language to English when project language is en', () => {
    const filesEn = generateAllProjectFiles(makeSampleProject('en'));
    expect(filesEn['PRD.md']).toContain('## 1. Project Summary');
    expect(filesEn['DESIGN_SYSTEM.md']).toContain('## 2. Primary Color Leveling');
    expect(filesEn['GEMINI.md']).toContain('## 1. Mandatory Context Files');
    expect(filesEn['AGENTS.md']).toContain('AI Coding Agent Instructions');
    expect(filesEn['ARCHITECTURE.md']).toContain('## Layer 2: Server (Bounded Contexts & Endpoints)');
    expect(filesEn['SCHEMA.md']).toContain('Automatic System Columns');
  });
});
