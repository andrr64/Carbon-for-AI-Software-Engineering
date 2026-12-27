import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { PAGE_SECTION_PRESETS, hasLegacySectionHeadings } from '@/shared/pageSections';
import type {
  PageSection,
  PageSectionGridColumns,
  PageSectionGridItem,
} from '@/shared/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { SectionGridEditor } from './SectionGridEditor';

interface PageSectionEditorProps {
  pageId: string;
  sections: PageSection[];
  legacyDescription: string;
  onAdd: (options?: { title?: string; content?: string; insertAt?: number }) => string | null;
  onUpdate: (sectionId: string, partial: Partial<Pick<PageSection, 'title' | 'content'>>) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onRemove: (sectionId: string) => void;
  onSetGrid: (sectionId: string, columns: PageSectionGridColumns) => void;
  onRemoveGrid: (sectionId: string) => void;
  onAddGridItem: (sectionId: string) => string | null;
  onUpdateGridItem: (
    sectionId: string,
    itemId: string,
    partial: Partial<Pick<PageSectionGridItem, 'title' | 'content'>>,
  ) => void;
  onReorderGridItem: (sectionId: string, fromIndex: number, toIndex: number) => void;
  onRemoveGridItem: (sectionId: string, itemId: string) => void;
  onConvertLegacy?: () => void;
}

const FRIENDLY_PRESET_LABELS: Record<string, string> = {
  Hero: 'Banner Atas',
  Fitur: 'Fitur',
  'Tabel / Data': 'Tabel Data',
  Form: 'Formulir',
  Pricing: 'Daftar Harga',
  Testimoni: 'Testimoni',
  FAQ: 'Tanya Jawab',
  Footer: 'Bagian Bawah',
};

function getFirstPreviewLine(content: string): string {
  const line = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean);
  return line ?? '';
}

export function PageSectionEditor({
  pageId,
  sections,
  legacyDescription,
  onAdd,
  onUpdate,
  onReorder,
  onRemove,
  onSetGrid,
  onRemoveGrid,
  onAddGridItem,
  onUpdateGridItem,
  onReorderGridItem,
  onRemoveGridItem,
  onConvertLegacy,
}: PageSectionEditorProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pendingFocus, setPendingFocus] = useState<{
    id: string;
    target: 'title' | 'content';
  } | null>(null);

  const titleRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const contentRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  useEffect(() => {
    setExpandedId(null);
    setPendingFocus(null);
  }, [pageId]);

  useEffect(() => {
    if (!pendingFocus) return;
    const el =
      pendingFocus.target === 'content'
        ? contentRefs.current[pendingFocus.id]
        : titleRefs.current[pendingFocus.id];
    if (el) {
      el.focus();
      setPendingFocus(null);
    }
  }, [pendingFocus, sections, expandedId]);

  const handleAddSection = (options?: {
    title?: string;
    content?: string;
    insertAt?: number;
  }) => {
    const createdId = onAdd(options);
    if (!createdId) return;
    setExpandedId(createdId);
    setPendingFocus({
      id: createdId,
      target: options?.title?.trim() ? 'content' : 'title',
    });
  };

  const handleRemoveSection = (sectionId: string) => {
    if (expandedId === sectionId) {
      setExpandedId(null);
    }
    onRemove(sectionId);
  };

  const showConvertLegacy =
    sections.length === 0 && Boolean(onConvertLegacy) && hasLegacySectionHeadings(legacyDescription);

  return (
    <div className="space-y-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <Label>Susunan Section ({sections.length})</Label>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Klik salah satu baris untuk membuka atau mengedit.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => handleAddSection()}
          className="shrink-0"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Tambah</span>
        </Button>
      </div>

      {sections.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-secondary/35 px-4 py-5 text-center">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Belum ada section. Klik Tambah atau pilih contoh di bawah.
          </p>
          {showConvertLegacy && onConvertLegacy && (
            <Button type="button" variant="secondary" size="sm" onClick={onConvertLegacy}>
              Pecah teks otomatis
            </Button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-lg border border-border dark:border-white/[0.08]">
          {sections.map((sec, idx) => {
            const isExpanded = expandedId === sec.id;
            const previewLine = getFirstPreviewLine(sec.content);
            const presetMatch = PAGE_SECTION_PRESETS.find(
              (p) => p.title.toLowerCase() === sec.title.trim().toLowerCase(),
            );
            const placeholder =
              presetMatch?.placeholder ??
              'Ceritakan isi section ini, mis. judul, tombol, atau daftar data...';

            return (
              <div key={sec.id}>
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedId((cur) => (cur === sec.id ? null : sec.id))}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-3 px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                    isExpanded
                      ? 'bg-secondary/75 dark:bg-secondary'
                      : 'bg-card hover:bg-secondary/45',
                  )}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-sky-500/12 text-xs font-semibold text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">
                    {idx + 1}
                  </span>

                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-foreground">
                      {sec.title.trim() || 'Section tanpa nama'}
                    </span>
                    {!isExpanded && (
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {previewLine || 'Belum diisi. Klik untuk menulis isi section.'}
                        {sec.grid && sec.grid.items.length > 0
                          ? ` · ${sec.grid.columns} kolom`
                          : ''}
                      </span>
                    )}
                  </div>

                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150',
                      isExpanded && 'rotate-180',
                    )}
                    aria-hidden="true"
                  />
                </button>

                {isExpanded && (
                  <div className="space-y-3.5 border-t border-border/80 bg-secondary/45 px-3.5 py-3.5 dark:bg-secondary/55">
                    <div>
                      <Label htmlFor={`sec-title-${sec.id}`} className="mb-1.5 text-xs">
                        Judul section
                      </Label>
                      <Input
                        ref={(el) => {
                          titleRefs.current[sec.id] = el;
                        }}
                        id={`sec-title-${sec.id}`}
                        value={sec.title}
                        onChange={(e) => onUpdate(sec.id, { title: e.target.value })}
                        placeholder="Mis. Banner Atas, Daftar Barang"
                        className="h-9 bg-card text-sm"
                      />
                    </div>

                    <div>
                      <Label htmlFor={`sec-content-${sec.id}`} className="mb-1.5 text-xs">
                        Isi section
                      </Label>
                      <Textarea
                        ref={(el) => {
                          contentRefs.current[sec.id] = el;
                        }}
                        id={`sec-content-${sec.id}`}
                        rows={5}
                        value={sec.content}
                        onChange={(e) => onUpdate(sec.id, { content: e.target.value })}
                        placeholder={placeholder}
                        className="min-h-[96px] max-h-[240px] resize-y overflow-y-auto bg-card text-sm leading-relaxed"
                      />
                    </div>

                    <div className="border-t border-border/60 pt-3">
                      <SectionGridEditor
                        sectionId={sec.id}
                        grid={sec.grid}
                        onSetGrid={(cols) => onSetGrid(sec.id, cols)}
                        onRemoveGrid={() => onRemoveGrid(sec.id)}
                        onAddItem={() => onAddGridItem(sec.id)}
                        onUpdateItem={(itemId, partial) =>
                          onUpdateGridItem(sec.id, itemId, partial)
                        }
                        onReorderItem={(fromIdx, toIdx) =>
                          onReorderGridItem(sec.id, fromIdx, toIdx)
                        }
                        onRemoveItem={(itemId) => onRemoveGridItem(sec.id, itemId)}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          disabled={idx === 0}
                          onClick={() => onReorder(idx, idx - 1)}
                        >
                          <ArrowUp className="h-3 w-3" aria-hidden="true" />
                          <span>Naik</span>
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          disabled={idx === sections.length - 1}
                          onClick={() => onReorder(idx, idx + 1)}
                        >
                          <ArrowDown className="h-3 w-3" aria-hidden="true" />
                          <span>Turun</span>
                        </Button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveSection(sec.id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Hapus section</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="space-y-2 border-t border-border/60 pt-3">
        <span className="block text-xs text-muted-foreground">Tambah cepat</span>
        <div className="flex flex-wrap gap-1.5">
          {PAGE_SECTION_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => handleAddSection({ title: preset.title })}
              className="cursor-pointer rounded-full border border-border bg-secondary/45 px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-ring hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {FRIENDLY_PRESET_LABELS[preset.label] ?? preset.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
