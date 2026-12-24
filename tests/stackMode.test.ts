import { describe, expect, it } from 'vitest';
import { generateAllProjectFiles } from '../src/shared/generators';
import { generateStackMigrationSteps } from '../src/shared/migrationPrompts';
import {
  generateBootstrapPrompt,
  generateBuildPagePrompt,
  generateFeatureSlicePrompt,
} from '../src/shared/prompts';
import {
  NEXTJS_PRISMA_PRESET,
  REACT_EXPRESS_PRISMA_PRESET,
  STATIC_STACK_PRESET,
  TECH_STACK_PRESETS,
  TECH_STACK_PROFILES,
  getPrismaProvider,
  resolveTechStackProfile,
} from '../src/shared/stackMode';
import type { VcmProject } from '../src/shared/types';

function makeProject(overrides?: {
  language?: 'id' | 'en';
  techStackPreset?: string;
  techStackCustom?: string;
  useDocker?: boolean;
  dbEngine?: 'postgresql' | 'mysql' | 'sqlite' | 'mariadb' | 'mongodb';
}): VcmProject {
  return {
    version: 2,
    createdAt: '2026-12-21T00:00:00Z',
    updatedAt: '2026-12-21T00:00:00Z',
    prd: {
      projectName: 'StackTestApp',
      description: 'Locked TypeScript stack test',
      language: overrides?.language ?? 'id',
      techStackPreset: overrides?.techStackPreset ?? NEXTJS_PRISMA_PRESET,
      techStackCustom: overrides?.techStackCustom ?? '',
      useDocker: overrides?.useDocker ?? false,
      visualTheme: {
        primaryColor: '#2563eb',
        style: 'Modern Minimalist',
        mode: 'light',
        notes: '',
      },
      roles: [{ id: 'r_admin', name: 'Admin', description: 'Admin role' }],
      databaseConfig: {
        engine: overrides?.dbEngine ?? 'postgresql',
        host: 'secret.db.internal',
        port: '5432',
        databaseName: 'stack_db',
        username: 'secret_stack_user',
        password: 'SuperSecretStackPassword!1',
        ssl: false,
        sqlitePath: './dev.db',
      },
    },
    nodes: [
      {
        id: 'p1',
        type: 'page',
        position: { x: 40, y: 80 },
        data: {
          kind: 'page',
          name: 'Dashboard',
          slugCode: '100',
          description: 'Main dashboard',
          access: { visibility: 'private', allRoles: false, roleIds: ['r_admin'] },
          images: [],
        },
      },
      {
        id: 'ep1',
        type: 'endpoint',
        position: { x: 520, y: 80 },
        data: {
          kind: 'endpoint',
          name: 'Get Summary',
          boundedContextId: null,
          crud: ['read'],
          access: { visibility: 'private', allRoles: false, roleIds: ['r_admin'] },
          description: 'Fetch KPI summary',
          validationRules: '',
          expectedResult: 'JSON KPI',
        },
      },
    ],
    edges: [{ id: 's1', source: 'p1', target: 'ep1', kind: 'page_to_endpoint', status: 'todo' }],
  };
}

describe('locked TypeScript + Prisma stack profiles', () => {
  it('excludes custom stack presets and only ships the 3 locked profiles', () => {
    expect(TECH_STACK_PROFILES.map((p) => p.id)).toEqual([
      'static',
      'nextjs-prisma',
      'react-express-prisma',
    ]);
    for (const preset of TECH_STACK_PRESETS) {
      expect(preset.toLowerCase()).not.toContain('kustom');
      expect(preset.toLowerCase()).not.toContain('custom');
    }
  });

  it('normalizes legacy and ambiguous stack strings deterministically', () => {
    expect(resolveTechStackProfile(STATIC_STACK_PRESET).id).toBe('static');
    expect(resolveTechStackProfile('static (html+css+js)').id).toBe('static');
    expect(resolveTechStackProfile(NEXTJS_PRISMA_PRESET).id).toBe('nextjs-prisma');
    expect(resolveTechStackProfile(REACT_EXPRESS_PRISMA_PRESET).id).toBe('react-express-prisma');
    expect(resolveTechStackProfile('React (Vite) + Express + PostgreSQL (Drizzle)').id).toBe(
      'react-express-prisma',
    );
    expect(resolveTechStackProfile('Laravel + Blade/Inertia + MySQL').id).toBe('nextjs-prisma');
    expect(resolveTechStackProfile('Kustom (tulis catatan di samping)').id).toBe('nextjs-prisma');
    expect(resolveTechStackProfile('').id).toBe('nextjs-prisma');
  });

  it('maps database engines to valid Prisma datasource providers', () => {
    expect(getPrismaProvider('postgresql')).toBe('postgresql');
    expect(getPrismaProvider('mysql')).toBe('mysql');
    expect(getPrismaProvider('mariadb')).toBe('mysql');
    expect(getPrismaProvider('sqlite')).toBe('sqlite');
    expect(getPrismaProvider('mongodb')).toBe('mongodb');
  });

  it('injects stack-specific contracts, Prisma provider, and suppresses legacy techStackCustom', () => {
    const legacyCustom = 'FORBIDDEN_CUSTOM_DRIZZLE_MONGO_XYZ';
    const nextProject = makeProject({
      techStackPreset: NEXTJS_PRISMA_PRESET,
      techStackCustom: legacyCustom,
      dbEngine: 'mariadb',
      useDocker: false,
    });
    const nextFiles = generateAllProjectFiles(nextProject);
    const nextAgents = nextFiles['AGENTS.md'];
    const nextBoot = generateBootstrapPrompt(nextProject);
    const nextPage = generateBuildPagePrompt(nextProject, 'p1');
    const nextSlice = generateFeatureSlicePrompt(nextProject, 's1');

    for (const text of [nextAgents, nextBoot, nextPage, nextSlice]) {
      expect(text).toContain('Prisma ORM');
      expect(text).toContain('provider');
      expect(text).toContain('mysql');
      expect(text).not.toContain(legacyCustom);
      expect(text).not.toContain('SuperSecretStackPassword!1');
    }
    expect(nextBoot).toContain('src/app/api/<context>/route.ts');
    expect(nextBoot).toContain('Do NOT create `Dockerfile`, `.dockerignore`, or `docker-compose.yml`');

    const expressProject = makeProject({
      language: 'en',
      techStackPreset: REACT_EXPRESS_PRISMA_PRESET,
      techStackCustom: legacyCustom,
      dbEngine: 'sqlite',
      useDocker: true,
    });
    const expressFiles = generateAllProjectFiles(expressProject);
    const expressBoot = generateBootstrapPrompt(expressProject);
    const expressSteps = generateStackMigrationSteps(expressProject, STATIC_STACK_PRESET);

    expect(expressFiles['AGENTS.md']).toContain('Express.js + TypeScript');
    expect(expressFiles['AGENTS.md']).toContain('server/prisma/schema.prisma');
    expect(expressFiles['AGENTS.md']).toContain('docker-compose.yml');
    expect(expressFiles['AGENTS.md']).not.toContain(legacyCustom);

    expect(expressBoot).toContain('client/src/pages/');
    expect(expressBoot).toContain('server/src/modules/<context>/');
    expect(expressBoot).toContain('Dockerfile');
    expect(expressBoot).toContain('docker compose config');
    expect(expressBoot).toContain('SQLite');
    expect(expressBoot).not.toContain('SuperSecretStackPassword!1');

    expect(expressSteps[1].prompt).toContain('server/prisma/schema.prisma');
    expect(expressSteps[1].prompt).toContain('Dockerfile');
    expect(expressSteps[expressSteps.length - 1].prompt).toContain('docker compose config');
  });

  it('includes mandatory anti-hallucination guardrails in directive English across AGENTS.md, bootstrap, page, slice, and migration prompts', () => {
    const idProject = makeProject({ language: 'id', useDocker: true });
    const idAgents = generateAllProjectFiles(idProject)['AGENTS.md'];
    const idBoot = generateBootstrapPrompt(idProject);
    const idPage = generateBuildPagePrompt(idProject, 'p1');
    const idSlice = generateFeatureSlicePrompt(idProject, 's1');
    const idMig = generateStackMigrationSteps(idProject, STATIC_STACK_PRESET);

    expect(idAgents).toContain('## 4. Anti-Hallucination Guardrails (Mandatory)');
    for (const text of [idAgents, idBoot, idPage, idSlice, idMig[1].prompt, idMig[2].prompt]) {
      expect(text).toContain('INSPECT BEFORE EDITING');
      expect(text).toContain('OBEY THE SPEC STRICTLY');
      expect(text).toContain('NO FAKE OR INCOMPLETE CODE');
      expect(text).toContain('REAL VERIFICATION ONLY');
    }

    const enStatic = makeProject({
      language: 'en',
      techStackPreset: STATIC_STACK_PRESET,
    });
    const enAgents = generateAllProjectFiles(enStatic)['AGENTS.md'];
    const enBoot = generateBootstrapPrompt(enStatic);
    const enPage = generateBuildPagePrompt(enStatic, 'p1');

    expect(enAgents).toContain('## 4. Anti-Hallucination Guardrails (Mandatory)');
    for (const text of [enAgents, enBoot, enPage]) {
      expect(text).toContain('INSPECT BEFORE EDITING');
      expect(text).toContain('OBEY THE SPEC STRICTLY');
      expect(text).toContain('NO FAKE OR INCOMPLETE CODE');
      expect(text).toContain('REAL VERIFICATION ONLY');
    }
  });

  it('includes optional endpoint path/query params across ARCHITECTURE.md, slice/page prompts, and migration prompts', () => {
    const proj = makeProject({ language: 'id' });
    const ep = proj.nodes.find((n) => n.type === 'endpoint');
    if (ep && ep.type === 'endpoint') {
      ep.data.params = [
        { id: 'prm1', name: 'id', in: 'path', type: 'string', required: true, example: '42' },
        { id: 'prm2', name: 'cari', in: 'query', type: 'string', required: false, example: 'kopi' },
      ];
    }

    const arch = generateAllProjectFiles(proj)['docs/specs/ARCHITECTURE.md'];
    const slice = generateFeatureSlicePrompt(proj, 's1');
    const page = generateBuildPagePrompt(proj, 'p1');
    const mig = generateStackMigrationSteps(proj, STATIC_STACK_PRESET);

    // ARCHITECTURE.md keeps localized labels (id), while AI prompts are pure directive English
    expect(arch).toContain('`:id` (path, string, wajib, contoh: 42)');
    expect(arch).toContain('`?cari` (query, string, opsional, contoh: kopi)');
    for (const text of [slice, page, mig[2].prompt]) {
      expect(text).toContain('`:id` (path, string, required, example: 42)');
      expect(text).toContain('`?cari` (query, string, optional, example: kopi)');
    }

    // Mandatory OWASP Top 10:2025 & Basic Security audit in all endpoint prompts + AGENTS.md
    const agentsId = generateAllProjectFiles(proj)['AGENTS.md'];
    for (const text of [agentsId, slice, page, mig[2].prompt]) {
      expect(text).toContain('OWASP Top 10:2025');
      expect(text).toContain('Basic Security');
      expect(text).toContain('A01 Access Control & Anti-IDOR');
      expect(text).toContain('A05 Input Validation & Anti-Injection');
    }

    const projEn = makeProject({ language: 'en' });
    const agentsEn = generateAllProjectFiles(projEn)['AGENTS.md'];
    const sliceEn = generateFeatureSlicePrompt(projEn, 's1');
    for (const text of [agentsEn, sliceEn]) {
      expect(text).toContain('OWASP Top 10:2025');
      expect(text).toContain('A01 Access Control & Anti-IDOR');
      expect(text).toContain('Basic Security Hygiene');
    }
  });
});
