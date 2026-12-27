import type {
  PageContentMode,
  PageNodeData,
  PageSection,
  PageSectionGridColumns,
  ProjectLanguage,
} from './types';

export const PAGE_SECTION_GRID_COLUMNS: readonly PageSectionGridColumns[] = [1, 2, 3, 4];

export interface PageSectionPreset {
  label: string;
  title: string;
  placeholder: string;
}

export const PAGE_SECTION_PRESETS: readonly PageSectionPreset[] = [
  {
    label: 'Hero',
    title: 'Hero',
    placeholder: 'Judul utama, subjudul, tombol CTA, dan visual di bagian atas halaman...',
  },
  {
    label: 'Fitur',
    title: 'Fitur',
    placeholder: 'Daftar kartu fitur, ikon, dan penjelasan singkat keunggulan...',
  },
  {
    label: 'Tabel / Data',
    title: 'Tabel / Data',
    placeholder: 'Kotak pencarian, filter, tabel/daftar data, dan tombol aksi per baris...',
  },
  {
    label: 'Form',
    title: 'Form',
    placeholder: 'Field input yang diisi pengguna, validasi, dan tombol simpan/kirim...',
  },
  {
    label: 'Pricing',
    title: 'Pricing',
    placeholder: 'Pilihan paket harga, perbandingan fitur, dan tombol berlangganan...',
  },
  {
    label: 'Testimoni',
    title: 'Testimoni',
    placeholder: 'Kutipan ulasan pengguna, nama, foto/avatar, dan rating...',
  },
  {
    label: 'FAQ',
    title: 'FAQ',
    placeholder: 'Daftar pertanyaan yang sering diajukan beserta jawaban lipatnya...',
  },
  {
    label: 'Footer',
    title: 'Footer',
    placeholder: 'Logo, tautan navigasi bawah, kontak, dan hak cipta...',
  },
];

const LEGACY_SECTION_DETECT_RE = /^\s*(?:#{1,6}\s*)?(?:section|bagian)\s+\d+\b/im;
const LEGACY_SECTION_HEADING_RE =
  /^\s*(?:#{1,6}\s*)?(?:section|bagian)\s+(\d+)\s*(?:[:.\-—–]\s*(.*))?$/i;

export function resolvePageContentMode(
  pageData: Pick<PageNodeData, 'contentMode' | 'sections'>,
): PageContentMode {
  if (pageData.contentMode === 'description' || pageData.contentMode === 'sections') {
    return pageData.contentMode;
  }
  return Array.isArray(pageData.sections) && pageData.sections.length > 0
    ? 'sections'
    : 'description';
}

export function getRawPageSections(
  pageData: Pick<PageNodeData, 'sections'>,
): PageSection[] {
  return Array.isArray(pageData.sections) ? pageData.sections : [];
}

export function getPageSections(
  pageData: Pick<PageNodeData, 'contentMode' | 'sections'>,
): PageSection[] {
  return resolvePageContentMode(pageData) === 'sections'
    ? getRawPageSections(pageData)
    : [];
}

export function hasLegacySectionHeadings(rawText: string): boolean {
  return LEGACY_SECTION_DETECT_RE.test(rawText);
}

export function parseLegacySectionsText(rawText: string): {
  summary: string;
  sections: Array<{ title: string; content: string }>;
} {
  const lines = rawText.split(/\r?\n/);
  const summaryLines: string[] = [];
  const sections: Array<{ title: string; contentLines: string[] }> = [];

  for (const line of lines) {
    const match = line.match(LEGACY_SECTION_HEADING_RE);
    if (match) {
      sections.push({
        title: (match[2] ?? '').trim(),
        contentLines: [],
      });
    } else if (sections.length === 0) {
      summaryLines.push(line);
    } else {
      sections[sections.length - 1].contentLines.push(line);
    }
  }

  return {
    summary: summaryLines.join('\n').trim(),
    sections: sections.map((sec) => ({
      title: sec.title,
      content: sec.contentLines.join('\n').trim(),
    })),
  };
}

function splitNonEmptyLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function formatPageSectionsMarkdown(
  pageData: PageNodeData,
  language: ProjectLanguage,
  indent = '',
): string[] {
  const sections = getPageSections(pageData);
  if (sections.length === 0) return [];

  const heading =
    language === 'id'
      ? `${indent}- **Struktur Section Halaman (atas ke bawah):**`
      : `${indent}- **Page Sections (top to bottom):**`;
  const lines: string[] = [heading];

  sections.forEach((sec, idx) => {
    const num = idx + 1;
    const title = sec.title.trim();
    const label = title ? `Section ${num} — ${title}` : `Section ${num}`;
    const contentLines = splitNonEmptyLines(sec.content);
    const gridItems = sec.grid?.items ?? [];

    if (contentLines.length === 0) {
      lines.push(
        gridItems.length > 0
          ? `${indent}  ${num}. **${label}:**`
          : `${indent}  ${num}. **${label}:** -`,
      );
    } else if (contentLines.length === 1) {
      lines.push(`${indent}  ${num}. **${label}:** ${contentLines[0]}`);
    } else {
      lines.push(`${indent}  ${num}. **${label}:**`);
      for (const contentLine of contentLines) {
        lines.push(`${indent}     ${contentLine}`);
      }
    }

    if (sec.grid && gridItems.length > 0) {
      lines.push(
        language === 'id'
          ? `${indent}     - **Layout Grid (${sec.grid.columns} kolom):**`
          : `${indent}     - **Grid Layout (${sec.grid.columns} columns):**`,
      );
      gridItems.forEach((item, itemIdx) => {
        const itemNum = itemIdx + 1;
        const itemTitle = item.title.trim();
        const itemLabel = itemTitle ? `Item ${itemNum} (${itemTitle})` : `Item ${itemNum}`;
        const itemLines = splitNonEmptyLines(item.content);
        if (itemLines.length === 0) {
          lines.push(`${indent}       - **${itemLabel}:** -`);
        } else if (itemLines.length === 1) {
          lines.push(`${indent}       - **${itemLabel}:** ${itemLines[0]}`);
        } else {
          lines.push(`${indent}       - **${itemLabel}:**`);
          for (const itemLine of itemLines) {
            lines.push(`${indent}         ${itemLine}`);
          }
        }
      });
    }
  });

  return lines;
}

export function formatPageSectionsPromptBlock(
  pageData: PageNodeData,
  language: ProjectLanguage,
  indent = '',
): string[] {
  const sections = getPageSections(pageData);
  if (sections.length === 0) return [];

  const heading =
    indent === ''
      ? language === 'id'
        ? 'Struktur Visual Section Halaman (urut dari atas ke bawah):'
        : 'Visual Page Sections (ordered top-to-bottom):'
      : language === 'id'
        ? `${indent}- Struktur Section (atas ke bawah):`
        : `${indent}- Page Sections (top-to-bottom):`;

  const lines: string[] = [heading];

  sections.forEach((sec, idx) => {
    const num = idx + 1;
    const title = sec.title.trim();
    const label = title ? `SECTION ${num} (${title})` : `SECTION ${num}`;
    const contentLines = splitNonEmptyLines(sec.content);
    const gridItems = sec.grid?.items ?? [];

    if (contentLines.length === 0) {
      lines.push(
        gridItems.length > 0
          ? `${indent}  ${num}. ${label}:`
          : `${indent}  ${num}. ${label}: -`,
      );
    } else if (contentLines.length === 1) {
      lines.push(`${indent}  ${num}. ${label}: ${contentLines[0]}`);
    } else {
      lines.push(`${indent}  ${num}. ${label}:`);
      for (const contentLine of contentLines) {
        lines.push(`${indent}     ${contentLine}`);
      }
    }

    if (sec.grid && gridItems.length > 0) {
      lines.push(
        language === 'id'
          ? `${indent}     - Layout Grid (${sec.grid.columns} kolom):`
          : `${indent}     - Grid Layout (${sec.grid.columns} columns):`,
      );
      gridItems.forEach((item, itemIdx) => {
        const itemNum = itemIdx + 1;
        const itemTitle = item.title.trim();
        const itemLabel = itemTitle ? `Grid ${itemNum} (${itemTitle})` : `Grid ${itemNum}`;
        const itemLines = splitNonEmptyLines(item.content);
        if (itemLines.length === 0) {
          lines.push(`${indent}       - ${itemLabel}: -`);
        } else if (itemLines.length === 1) {
          lines.push(`${indent}       - ${itemLabel}: ${itemLines[0]}`);
        } else {
          lines.push(`${indent}       - ${itemLabel}:`);
          for (const itemLine of itemLines) {
            lines.push(`${indent}         ${itemLine}`);
          }
        }
      });
    }
  });

  return lines;
}
