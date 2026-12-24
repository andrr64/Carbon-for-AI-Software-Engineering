import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openOrInitProject, syncProjectFiles } from '../electron/projectFs';
import { generateAllProjectFiles } from '../src/shared/generators';
import { PROJECT_PATHS } from '../src/shared/projectStructure';
import {
  generateBootstrapPrompt,
  generateDesignPrompt,
  generatePageNavigationPrompt,
  generateStaticPagePrompt,
} from '../src/shared/prompts';
import { STATIC_STACK_PRESET, isStaticStack } from '../src/shared/stackMode';
import type { VcmProject } from '../src/shared/types';

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'carbon-static-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

function makeStaticProject(language: 'id' | 'en'): VcmProject {
  return {
    version: 1,
    createdAt: '2026-12-11T00:00:00Z',
    updatedAt: '2026-12-11T00:00:00Z',
    prd: {
      projectName: 'LandingStudio',
      description: 'Portfolio & company profile static website',
      language,
      techStackPreset: STATIC_STACK_PRESET,
      techStackCustom: 'Tailwind CDN optional',
      visualTheme: {
        primaryColor: '#2563eb',
        style: 'Modern Minimalist',
        mode: 'light',
        notes: 'Smooth scroll sections',
      },
      roles: [{ id: 'r1', name: 'Admin', description: 'Should be ignored in static mode' }],
    },
    nodes: [
      {
        id: 'p1',
        type: 'page',
        position: { x: 80, y: 80 },
        data: {
          kind: 'page',
          name: 'Home Page',
          slugCode: '101',
          description: 'Hero, features, pricing, and contact form',
          access: { visibility: 'private', allRoles: false, roleIds: ['r1'] },
          images: [{ id: 'img1', filename: 'home-page-101-01.png', order: 1 }],
        },
      },
      {
        id: 'p2',
        type: 'page',
        position: { x: 360, y: 80 },
        data: {
          kind: 'page',
          name: 'Pricing Page',
          slugCode: '102',
          description: 'Plans comparison table',
          access: { visibility: 'public', allRoles: true, roleIds: [] },
          images: [],
        },
      },
    ],
    edges: [
      { id: 'nav1', source: 'p1', target: 'p2', kind: 'page_to_page', label: 'Lihat Harga' },
    ],
  };
}

describe('Static (HTML + CSS + JS) stack mode', () => {
  it('detects static stack preset accurately', () => {
    expect(isStaticStack(STATIC_STACK_PRESET)).toBe(true);
    expect(isStaticStack('static (html+css+js)')).toBe(true);
    expect(isStaticStack({ techStackPreset: STATIC_STACK_PRESET })).toBe(true);
    expect(isStaticStack('Next.js + TypeScript + Tailwind + PostgreSQL (Prisma)')).toBe(false);
    expect(isStaticStack(undefined)).toBe(false);
  });

  it('omits SCHEMA.md, roles, endpoints, and .env.example from generated markdown files in both languages', () => {
    const filesId = generateAllProjectFiles(makeStaticProject('id'));
    expect(Object.keys(filesId).sort()).toEqual([
      'AGENTS.md',
      'GEMINI.md',
      'docs/specs/ARCHITECTURE.md',
      'docs/specs/DESIGN_SYSTEM.md',
      'docs/specs/PRD.md',
    ]);
    expect(filesId[PROJECT_PATHS.prd]).toContain('Daftar Halaman Statis');
    expect(filesId[PROJECT_PATHS.prd]).not.toContain('Daftar Role');
    expect(filesId[PROJECT_PATHS.prd]).not.toContain('Hak Akses');
    expect(filesId[PROJECT_PATHS.prd]).not.toContain('Endpoint');
    expect(filesId[PROJECT_PATHS.agents]).toContain('Static Website');
    expect(filesId[PROJECT_PATHS.agents]).not.toContain('SCHEMA.md');
    expect(filesId[PROJECT_PATHS.agents]).not.toContain('.env.example');
    expect(filesId[PROJECT_PATHS.gemini]).toContain('AGENTS.md');
    expect(filesId[PROJECT_PATHS.gemini]).toContain('Static Website');
    expect(filesId[PROJECT_PATHS.architecture]).toContain('Arsitektur 1 lapis');
    expect(filesId[PROJECT_PATHS.architecture]).toContain('Alur Navigasi Antar-Halaman');
    expect(filesId[PROJECT_PATHS.architecture]).toContain('`Home Page` -> `Pricing Page` (Lihat Harga)');
    expect(filesId[PROJECT_PATHS.architecture]).not.toContain('Lapis 2');

    const filesEn = generateAllProjectFiles(makeStaticProject('en'));
    expect(Object.keys(filesEn).sort()).toEqual([
      'AGENTS.md',
      'GEMINI.md',
      'docs/specs/ARCHITECTURE.md',
      'docs/specs/DESIGN_SYSTEM.md',
      'docs/specs/PRD.md',
    ]);
    expect(filesEn[PROJECT_PATHS.prd]).toContain('Static Pages (Browser)');
    expect(filesEn[PROJECT_PATHS.prd]).not.toContain('Target Project Roles');
    expect(filesEn[PROJECT_PATHS.agents]).toContain('No Backend, No Database, No `.env`, No Roles');
    expect(filesEn[PROJECT_PATHS.agents]).not.toContain('SCHEMA.md');
    expect(filesEn[PROJECT_PATHS.architecture]).toContain('1-Layer Architecture');
    expect(filesEn[PROJECT_PATHS.architecture]).toContain('Page Navigation Flow');
    expect(filesEn[PROJECT_PATHS.architecture]).toContain('`Home Page` -> `Pricing Page` (Lihat Harga)');
  });

  it('generates static bootstrap, design, and static-page build prompts without backend/DB/roles', () => {
    const projectId = makeStaticProject('id');
    const bootId = generateBootstrapPrompt(projectId);
    expect(bootId).toContain('HTML + CSS + JS');
    expect(bootId).toContain('DESIGN_SYSTEM.md');
    expect(bootId).not.toContain('SCHEMA.md');
    expect(bootId).not.toContain('.env.example');

    const designId = generateDesignPrompt(projectId, 'p1', 'png');
    expect(designId).toContain('Home Page');
    expect(designId).toContain('Navigate to "Pricing Page" (trigger: Lihat Harga)');
    expect(designId).not.toContain('Private');
    expect(designId).not.toContain('Admin');

    const pagePromptId = generateStaticPagePrompt(projectId, 'p1');
    expect(pagePromptId).toContain('HTML5 + modular CSS + Vanilla JS');
    expect(pagePromptId).toContain('docs/designs/home-page-101-01.png');
    expect(pagePromptId).toContain('DESIGN_SYSTEM.md');
    expect(pagePromptId).toContain('Link to "Pricing Page" (Lihat Harga)');

    const navPromptId = generatePageNavigationPrompt(projectId, 'nav1');
    expect(navPromptId).toContain('Home Page');
    expect(navPromptId).toContain('Pricing Page');
    expect(navPromptId).toContain('Lihat Harga');
    expect(navPromptId).toContain('DESIGN_SYSTEM.md');
    expect(navPromptId).toContain('docs/designs/home-page-101-01.png');

    const projectEn = makeStaticProject('en');
    expect(generateBootstrapPrompt(projectEn)).toContain('100% Static HTML + CSS + JS');
    expect(generateDesignPrompt(projectEn, 'p1', 'png')).toContain('Navigate to "Pricing Page" (trigger: Lihat Harga)');
    expect(generateStaticPagePrompt(projectEn, 'p1')).toContain('Build the static page "Home Page"');
    expect(generateStaticPagePrompt(projectEn, 'p1')).toContain('Link to "Pricing Page" (Lihat Harga)');
    expect(generatePageNavigationPrompt(projectEn, 'nav1')).toContain(
      'Build and wire navigation from "Home Page" to "Pricing Page"',
    );
  });

  it('skips creating .env, .env.example, .gitignore, and SCHEMA.md when syncing a static project and cleans up stale managed SCHEMA.md', async () => {
    const root = await makeTempDir();
    const projectDir = path.join(root, 'static-site');
    await fs.mkdir(projectDir);

    const initRes = await openOrInitProject(projectDir);
    if (!initRes.ok) throw new Error('Failed init');

    const staticDir = path.join(root, 'pure-static-site');
    await fs.mkdir(staticDir);
    const staticProject = makeStaticProject('id');

    await syncProjectFiles(staticDir, staticProject);

    const files = await fs.readdir(staticDir);
    expect(files).toEqual(
      expect.arrayContaining(['.carbon', 'AGENTS.md', 'GEMINI.md', 'docs']),
    );
    expect(files).not.toContain('.env');
    expect(files).not.toContain('.env.example');
    expect(files).not.toContain('PRD.md');

    const specs = await fs.readdir(path.join(staticDir, 'docs', 'specs'));
    expect(specs.sort()).toEqual(['ARCHITECTURE.md', 'DESIGN_SYSTEM.md', 'HISTORY.md', 'PRD.md']);

    // Full-stack project switched to Static cleans up Carbon-managed docs/specs/SCHEMA.md
    await syncProjectFiles(projectDir, staticProject);
    const switchedSpecs = await fs.readdir(path.join(projectDir, 'docs', 'specs'));
    expect(switchedSpecs.sort()).toEqual(['ARCHITECTURE.md', 'DESIGN_SYSTEM.md', 'HISTORY.md', 'PRD.md']);
  });
});
