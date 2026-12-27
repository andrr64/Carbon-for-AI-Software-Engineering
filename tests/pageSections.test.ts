import { describe, expect, it } from 'vitest';
import { sanitizeLoadedProject } from '../electron/projectFs';
import { generateAllProjectFiles } from '../src/shared/generators';
import {
  formatPageSectionsMarkdown,
  formatPageSectionsPromptBlock,
  getPageSections,
  getRawPageSections,
  hasLegacySectionHeadings,
  parseLegacySectionsText,
  resolvePageContentMode,
} from '../src/shared/pageSections';
import {
  generateBuildPageContextPrompt,
  generateBuildPagePrompt,
  generateDesignPrompt,
  generateFeatureSlicePrompt,
  generatePageNavigationPrompt,
  generateStaticPagePrompt,
} from '../src/shared/prompts';
import { STATIC_STACK_PRESET } from '../src/shared/stackMode';
import type { PageNodeData, VcmProject } from '../src/shared/types';
import { useProjectStore } from '../src/store/useProjectStore';

function makePageData(overrides?: Partial<PageNodeData>): PageNodeData {
  return {
    kind: 'page',
    name: 'Landing Page',
    slugCode: '101',
    description: '',
    access: { visibility: 'public', allRoles: true, roleIds: [] },
    images: [],
    ...overrides,
  };
}

function makeSectionedProject(language: 'id' | 'en', isStatic = false): VcmProject {
  return {
    version: 1,
    createdAt: '2026-12-17T00:00:00Z',
    updatedAt: '2026-12-17T00:00:00Z',
    prd: {
      projectName: 'TokoCanvas',
      description: 'Visual landing & checkout builder',
      language,
      techStackPreset: isStatic ? STATIC_STACK_PRESET : 'Next.js + Prisma',
      techStackCustom: '',
      visualTheme: { primaryColor: '#2563eb', style: 'Modern Minimalist', notes: '' },
      roles: [{ id: 'r1', name: 'Admin', description: '' }],
    },
    nodes: [
      {
        id: 'p1',
        type: 'page',
        position: { x: 40, y: 80 },
        data: makePageData({
          name: 'Halaman Utama',
          description: 'Ringkasan halaman utama',
          sections: [
            {
              id: 'sec1',
              title: 'Hero',
              content: 'Headline besar di kiri\nTombol CTA Mulai Sekarang',
            },
            {
              id: 'sec2',
              title: '',
              content: 'Grid 3 kartu keunggulan produk',
            },
          ],
        }),
      },
      {
        id: 'p2',
        type: 'page',
        position: { x: 40, y: 300 },
        data: makePageData({
          name: 'Halaman Harga',
          slugCode: '102',
          sections: [
            {
              id: 'sec3',
              title: 'Pricing',
              content: 'Tabel paket Pro dan Enterprise',
            },
          ],
        }),
      },
      {
        id: 'e1',
        type: 'endpoint',
        position: { x: 560, y: 80 },
        data: {
          kind: 'endpoint',
          name: 'Simpan Lead',
          boundedContextId: null,
          crud: ['create'],
          access: { visibility: 'public', allRoles: true, roleIds: [] },
          description: 'Simpan form kontak',
          validationRules: 'Email valid',
          expectedResult: 'Status tersimpan',
        },
      },
    ],
    edges: [
      { id: 's1', source: 'p1', target: 'e1', kind: 'page_to_endpoint', status: 'todo' },
      { id: 'nav1', source: 'p1', target: 'p2', kind: 'page_to_page', label: 'Lihat Paket' },
    ],
  };
}

describe('pageSections helpers and integration', () => {
  it('safely resolves sections from undefined, empty, and populated page data', () => {
    expect(getPageSections(makePageData())).toEqual([]);
    expect(getPageSections(makePageData({ sections: [] }))).toEqual([]);
    const populated = [{ id: 's1', title: 'Hero', content: 'Banner utama' }];
    expect(getPageSections(makePageData({ sections: populated }))).toEqual(populated);
  });

  it('detects and parses legacy SECTION N text headings into structured sections', () => {
    const rawText = [
      'Catatan umum di atas section',
      '',
      'SECTION 1',
      'Banner hero + tombol daftar',
      'SECTION 2: Fitur Utama',
      '3 kartu keunggulan',
      'Bagian 3 - Footer',
      'Copyright & tautan sosial',
      'SECTION 4',
      'FAQ interaktif',
    ].join('\n');

    expect(hasLegacySectionHeadings(rawText)).toBe(true);
    expect(hasLegacySectionHeadings('Deskripsi biasa tanpa heading section')).toBe(false);

    const parsed = parseLegacySectionsText(rawText);
    expect(parsed.summary).toBe('Catatan umum di atas section');
    expect(parsed.sections).toEqual([
      { title: '', content: 'Banner hero + tombol daftar' },
      { title: 'Fitur Utama', content: '3 kartu keunggulan' },
      { title: 'Footer', content: 'Copyright & tautan sosial' },
      { title: '', content: 'FAQ interaktif' },
    ]);
  });

  it('formats markdown and prompt blocks in Indonesian and English including multi-line and untitled sections', () => {
    const data = makePageData({
      sections: [
        { id: 'a', title: 'Hero', content: 'Baris 1\nBaris 2' },
        { id: 'b', title: '', content: 'Konten singkat' },
        { id: 'c', title: 'Footer', content: '' },
      ],
    });

    const mdId = formatPageSectionsMarkdown(data, 'id');
    expect(mdId).toEqual([
      '- **Struktur Section Halaman (atas ke bawah):**',
      '  1. **Section 1 — Hero:**',
      '     Baris 1',
      '     Baris 2',
      '  2. **Section 2:** Konten singkat',
      '  3. **Section 3 — Footer:** -',
    ]);

    const mdEn = formatPageSectionsMarkdown(data, 'en', '  ');
    expect(mdEn[0]).toBe('  - **Page Sections (top to bottom):**');
    expect(mdEn[1]).toBe('    1. **Section 1 — Hero:**');

    const promptId = formatPageSectionsPromptBlock(data, 'id');
    expect(promptId).toEqual([
      'Struktur Visual Section Halaman (urut dari atas ke bawah):',
      '  1. SECTION 1 (Hero):',
      '     Baris 1',
      '     Baris 2',
      '  2. SECTION 2: Konten singkat',
      '  3. SECTION 3 (Footer): -',
    ]);

    const promptEnIndented = formatPageSectionsPromptBlock(data, 'en', '  ');
    expect(promptEnIndented[0]).toBe('  - Page Sections (top-to-bottom):');
    expect(promptEnIndented[4]).toBe('    2. SECTION 2: Konten singkat');
  });

  it('includes visual sections in generated PRD.md and ARCHITECTURE.md for standard and static projects', () => {
    const filesId = generateAllProjectFiles(makeSectionedProject('id', false));
    expect(filesId['docs/specs/PRD.md']).toContain('Struktur Section Halaman (atas ke bawah)');
    expect(filesId['docs/specs/PRD.md']).toContain('**Section 1 — Hero:**');
    expect(filesId['docs/specs/PRD.md']).toContain('Grid 3 kartu keunggulan produk');
    expect(filesId['docs/specs/ARCHITECTURE.md']).toContain('Struktur Section Halaman (atas ke bawah)');
    expect(filesId['docs/specs/ARCHITECTURE.md']).toContain('**Section 1 — Hero:**');

    const staticEn = generateAllProjectFiles(makeSectionedProject('en', true));
    expect(staticEn['docs/specs/PRD.md']).toContain('Page Sections (top to bottom)');
    expect(staticEn['docs/specs/PRD.md']).toContain('**Section 1 — Hero:**');
    expect(staticEn['docs/specs/ARCHITECTURE.md']).toContain('Page Sections (top to bottom)');
  });

  it('includes visual sections in design, vertical slice, static page, and page navigation prompts', () => {
    const projectId = makeSectionedProject('id', false);
    const designId = generateDesignPrompt(projectId, 'p1', 'png');
    expect(designId).toContain('Visual Page Sections (ordered top-to-bottom):');
    expect(designId).toContain('1. SECTION 1 (Hero):');
    expect(designId).toContain('2. SECTION 2: Grid 3 kartu keunggulan produk');

    const sliceId = generateFeatureSlicePrompt(projectId, 's1');
    expect(sliceId).toContain('- Page Sections (top-to-bottom):');
    expect(sliceId).toContain('SECTION 1 (Hero):');

    const staticProjEn = makeSectionedProject('en', true);
    const staticPromptEn = generateStaticPagePrompt(staticProjEn, 'p1');
    expect(staticPromptEn).toContain('- Page Sections (top-to-bottom):');
    expect(staticPromptEn).toContain('SECTION 1 (Hero):');

    const navPromptEn = generatePageNavigationPrompt(staticProjEn, 'nav1');
    expect(navPromptEn).toContain('SECTION 1 (Hero):');
    expect(navPromptEn).toContain('1. SECTION 1 (Pricing): Tabel paket Pro dan Enterprise');
  });

  it('formats section grid layouts and items cleanly in markdown and AI prompts', () => {
    const gridData = makePageData({
      sections: [
        {
          id: 'gsec1',
          title: 'Keunggulan',
          content: '',
          grid: {
            columns: 3,
            items: [
              { id: 'gi1', title: 'Cepat', content: 'Proses kurang dari 1 detik' },
              { id: 'gi2', title: '', content: 'Aman dengan enkripsi\nBackup otomatis' },
              { id: 'gi3', title: 'Gratis', content: '' },
            ],
          },
        },
      ],
    });

    const mdId = formatPageSectionsMarkdown(gridData, 'id');
    expect(mdId).toEqual([
      '- **Struktur Section Halaman (atas ke bawah):**',
      '  1. **Section 1 — Keunggulan:**',
      '     - **Layout Grid (3 kolom):**',
      '       - **Item 1 (Cepat):** Proses kurang dari 1 detik',
      '       - **Item 2:**',
      '         Aman dengan enkripsi',
      '         Backup otomatis',
      '       - **Item 3 (Gratis):** -',
    ]);

    const mdEn = formatPageSectionsMarkdown(gridData, 'en', '  ');
    expect(mdEn[1]).toBe('    1. **Section 1 — Keunggulan:**');
    expect(mdEn[2]).toBe('       - **Grid Layout (3 columns):**');

    const promptId = formatPageSectionsPromptBlock(gridData, 'id');
    expect(promptId).toEqual([
      'Struktur Visual Section Halaman (urut dari atas ke bawah):',
      '  1. SECTION 1 (Keunggulan):',
      '     - Layout Grid (3 kolom):',
      '       - Grid 1 (Cepat): Proses kurang dari 1 detik',
      '       - Grid 2:',
      '         Aman dengan enkripsi',
      '         Backup otomatis',
      '       - Grid 3 (Gratis): -',
    ]);

    const project = makeSectionedProject('id', true);
    const page1 = project.nodes[0];
    if (page1.type === 'page') {
      page1.data = gridData;
    }
    const files = generateAllProjectFiles(project);
    expect(files['docs/specs/PRD.md']).toContain('Layout Grid (3 kolom)');
    expect(files['docs/specs/ARCHITECTURE.md']).toContain('Item 1 (Cepat)');
    expect(generateDesignPrompt(project, 'p1', 'png')).toContain('Grid Layout (3 columns):');
    expect(generateStaticPagePrompt(project, 'p1')).toContain('Grid 1 (Cepat): Proses kurang dari 1 detik');
  });

  it('switches non-destructively between description and sections contentMode across specs, prompts, sanitizer, and store', () => {
    expect(resolvePageContentMode(makePageData())).toBe('description');
    expect(
      resolvePageContentMode(makePageData({ sections: [{ id: 's1', title: 'Hero', content: 'A' }] })),
    ).toBe('sections');
    expect(
      resolvePageContentMode(
        makePageData({
          contentMode: 'description',
          sections: [{ id: 's1', title: 'Hero', content: 'A' }],
        }),
      ),
    ).toBe('description');

    const project = makeSectionedProject('id', false);
    project.nodes.unshift({
      id: 'pc_owner',
      type: 'page_context',
      position: { x: 20, y: 20 },
      data: {
        kind: 'page_context',
        name: 'owner',
        routePrefix: 'owner',
        description: 'Area owner',
        color: '#0369a1',
      },
    });
    const p1 = project.nodes.find((n) => n.id === 'p1');
    if (p1?.type === 'page') {
      p1.data.pageContextId = 'pc_owner';
      p1.data.contentMode = 'description';
      p1.data.description = 'Form tambah unit rumah berisi blok, tipe, harga, dan tombol simpan.';
    }

    const sanitized = sanitizeLoadedProject(JSON.parse(JSON.stringify(project)))!;
    const loadedP1 = sanitized.nodes.find((n) => n.id === 'p1');
    expect(loadedP1?.type === 'page' && loadedP1.data.contentMode).toBe('description');
    expect(loadedP1?.type === 'page' && getPageSections(loadedP1.data)).toEqual([]);
    expect(loadedP1?.type === 'page' && getRawPageSections(loadedP1.data)).toHaveLength(2);

    // Invalid contentMode is stripped safely
    const corrupted = JSON.parse(JSON.stringify(project));
    corrupted.nodes[1].data.contentMode = 'invalid_mode';
    const loadedCorrupt = sanitizeLoadedProject(corrupted)!;
    const loadedCorruptP1 = loadedCorrupt.nodes.find((n) => n.id === 'p1');
    expect(loadedCorruptP1?.type === 'page' && loadedCorruptP1.data.contentMode).toBeUndefined();

    // Specs & prompts emit description and hide inactive sections
    const files = generateAllProjectFiles(sanitized);
    expect(files['docs/specs/PRD.md']).toContain('Form tambah unit rumah berisi blok');
    expect(files['docs/specs/PRD.md']).not.toContain('Headline besar di kiri');
    expect(files['docs/specs/ARCHITECTURE.md']).toContain('Form tambah unit rumah berisi blok');
    expect(files['docs/specs/ARCHITECTURE.md']).not.toContain('Headline besar di kiri');

    const buildPrompt = generateBuildPagePrompt(sanitized, 'p1');
    const designPrompt = generateDesignPrompt(sanitized, 'p1', 'html');
    const ctxPrompt = generateBuildPageContextPrompt(sanitized, 'pc_owner');
    for (const content of [buildPrompt, designPrompt, ctxPrompt]) {
      expect(content).toContain('Form tambah unit rumah berisi blok');
      expect(content).not.toContain('Headline besar di kiri');
    }

    // addPageSection switches mode back to sections while keeping previously stored sections
    useProjectStore.setState({
      folderPath: null,
      project: sanitized,
      selectedNodeId: null,
      selectedEdgeId: null,
    });
    useProjectStore.getState().addPageSection('p1', { title: 'Ringkasan', content: 'Info baru' });
    const afterAdd = useProjectStore
      .getState()
      .project!.nodes.find((n) => n.id === 'p1');
    expect(afterAdd?.type === 'page' && afterAdd.data.contentMode).toBe('sections');
    expect(afterAdd?.type === 'page' && getPageSections(afterAdd.data)).toHaveLength(3);
  });
});
