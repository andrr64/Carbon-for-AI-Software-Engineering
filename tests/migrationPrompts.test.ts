import { describe, expect, it } from 'vitest';
import { generateStackMigrationSteps } from '../src/shared/migrationPrompts';
import { generateBootstrapPrompt } from '../src/shared/prompts';
import { STATIC_STACK_PRESET } from '../src/shared/stackMode';
import type { VcmProject } from '../src/shared/types';

function makeMigrationProject(language: 'id' | 'en'): VcmProject {
  return {
    version: 2,
    createdAt: '2026-12-21T00:00:00Z',
    updatedAt: '2026-12-21T00:00:00Z',
    stackMigration: {
      fromStack: STATIC_STACK_PRESET,
      toStack: 'Next.js + TypeScript + Tailwind + PostgreSQL (Prisma)',
      startedAt: '2026-12-21T00:00:00Z',
      completedStepIds: [],
    },
    prd: {
      projectName: 'TokoStatic',
      description: 'Converted from static landing and catalog site',
      language,
      techStackPreset: 'Next.js + TypeScript + Tailwind + PostgreSQL (Prisma)',
      techStackCustom: '',
      visualTheme: {
        primaryColor: '#2563eb',
        style: 'Modern Minimalist',
        mode: 'light',
        notes: '',
      },
      roles: [{ id: 'r_admin', name: 'Admin', description: '' }],
      databaseConfig: {
        engine: 'postgresql',
        host: 'secret.db.local',
        port: '5432',
        databaseName: 'tokostatic_db',
        username: 'super_secret_user',
        password: 'SuperSecretPassword!99',
        ssl: false,
        sqlitePath: './dev.db',
      },
    },
    nodes: [
      {
        id: 'p_orders',
        type: 'page',
        position: { x: 40, y: 260 },
        data: {
          kind: 'page',
          name: 'Orders Page',
          slugCode: '200',
          description: 'Manage customer orders',
          access: { visibility: 'private', allRoles: false, roleIds: ['r_admin'] },
          images: [],
        },
      },
      {
        id: 'p_landing',
        type: 'page',
        position: { x: 40, y: 60 },
        data: {
          kind: 'page',
          name: 'Landing Page',
          slugCode: '100',
          description: 'Hero + featured catalog using dummy data or external API',
          access: { visibility: 'public', allRoles: true, roleIds: [] },
          images: [{ id: 'i1', filename: 'landing-100-01.png', order: 1 }],
        },
      },
      {
        id: 'ep1',
        type: 'endpoint',
        position: { x: 520, y: 260 },
        data: {
          kind: 'endpoint',
          name: 'List Orders',
          boundedContextId: null,
          crud: ['read'],
          access: { visibility: 'private', allRoles: false, roleIds: ['r_admin'] },
          description: 'Fetch orders for admin dashboard',
          validationRules: '',
          expectedResult: 'Order list',
        },
      },
    ],
    edges: [
      { id: 's1', source: 'p_orders', target: 'ep1', kind: 'page_to_endpoint', status: 'todo' },
      { id: 'nav1', source: 'p_landing', target: 'p_orders', kind: 'page_to_page', label: 'Dashboard' },
    ],
  };
}

describe('stack migration prompts & migration-aware bootstrap', () => {
  it('generates ordered 1-by-1 migration steps preserving dummy data, external APIs, and UI layout in id and en', () => {
    const projectId = makeMigrationProject('id');
    const stepsId = generateStackMigrationSteps(projectId, STATIC_STACK_PRESET);

    expect(stepsId.map((s) => s.id)).toEqual([
      'teardown',
      'scaffold',
      'page:p_landing',
      'page:p_orders',
      'cleanup',
    ]);

    for (const step of stepsId) {
      expect(step.prompt).toContain('<SECURITY_BOUNDARY>');
      expect(step.prompt).toContain('<EXACT_EXECUTION_STEPS>');
      expect(step.prompt).toContain('<FINAL_REPORT_FORMAT>');
      expect(step.prompt).not.toContain('super_secret_user');
      expect(step.prompt).not.toContain('SuperSecretPassword!99');
    }

    expect(stepsId[0].prompt).toContain('.carbon-migration-backup/');
    expect(stepsId[0].prompt).toContain('INVENTORY.md');
    expect(stepsId[0].prompt).toContain('.carbon/');
    expect(stepsId[1].prompt).toContain('docs/specs/SCHEMA.md');
    expect(stepsId[1].prompt).toContain('.env.example');
    expect(stepsId[1].prompt).toContain('natural Bahasa Indonesia');

    // Page without internal endpoints keeps dummy data / external APIs
    expect(stepsId[2].badge).toBe('Dummy / API Eksternal');
    expect(stepsId[2].prompt).toContain('external APIs');
    expect(stepsId[2].prompt).toContain('local dummy/mock data');
    expect(stepsId[2].prompt).toContain('docs/designs/landing-100-01.png');
    expect(stepsId[2].prompt).toContain('Navigate to "Orders Page" (Dashboard)');

    // Page with internal endpoint wires backend while preserving UI
    expect(stepsId[3].badge).toBe('1 Endpoint');
    expect(stepsId[3].prompt).toContain('Endpoint "List Orders"');
    expect(stepsId[3].prompt).toContain('Private (Admin)');

    expect(stepsId[4].prompt).toContain('delete `.carbon-migration-backup/`');

    const projectEn = makeMigrationProject('en');
    const stepsEn = generateStackMigrationSteps(projectEn, STATIC_STACK_PRESET);
    expect(stepsEn[0].prompt).toContain('<SECURITY_BOUNDARY>');
    expect(stepsEn[2].badge).toBe('Dummy / External API');
    expect(stepsEn[2].prompt).toContain('external APIs');
    expect(stepsEn[2].prompt).toContain('local dummy/mock data');
    expect(stepsEn[4].prompt).toContain('delete `.carbon-migration-backup/`');
  });

  it('makes generateBootstrapPrompt migration-aware when stackMigration is active without leaking secrets', () => {
    const project = makeMigrationProject('id');
    const bootId = generateBootstrapPrompt(project);
    expect(bootId).toContain('<ACTIVE_STACK_MIGRATION');
    expect(bootId).toContain('.carbon-migration-backup/');
    expect(bootId).toContain('Migrate Prompts');
    expect(bootId).not.toContain('SuperSecretPassword!99');

    project.prd.language = 'en';
    const bootEn = generateBootstrapPrompt(project);
    expect(bootEn).toContain('<ACTIVE_STACK_MIGRATION');
    expect(bootEn).toContain('.carbon-migration-backup/');

    delete project.stackMigration;
    const normalBoot = generateBootstrapPrompt(project);
    expect(normalBoot).not.toContain('<ACTIVE_STACK_MIGRATION');
  });
});
