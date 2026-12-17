import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Layers,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  PAGE_SECTION_PRESETS,
  hasLegacySectionHeadings,
} from '@/shared/pageSections';
import type {
  PageSection,
  PageSectionGridColumns,
  PageSectionGridItem,
} from '@/shared/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { SectionGridEditor } from './SectionGridEditor';

interface PageSectionEditorProps {
  pageId: string;
  pageName: string;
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

function syncTextareaHeight(el: HTMLTextAreaElement | null): void {
  if (!el) return;
  el.style.height = '0px';
  const borderHeight = el.offsetHeight - el.clientHeight;
  el.style.height = `${el.scrollHeight + borderHeight}px`;
}

export function PageSectionEditor({
  pageId,
  pageName,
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
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [pendingFocus, setPendingFocus] = useState<{
    id: string;
    target: 'title' | 'content';
  } | null>(null);

  const titleRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const contentRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  useEffect(() => {
    setCollapsedIds({});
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
  }, [pendingFocus, sections]);

  useLayoutEffect(() => {
    for (const sec of sections) {
      if (!collapsedIds[sec.id]) {
        syncTextareaHeight(contentRefs.current[sec.id]);
      }
    }
  }, [pageId, sections, collapsedIds]);

  const handleAddSection = (options?: {
    title?: string;
    content?: string;
    insertAt?: number;
  }) => {
    const createdId = onAdd(options);
    if (!createdId) return;
    setPendingFocus({
      id: createdId,
      target: options?.title?.trim() ? 'content' : 'title',
    });
  };

  const toggleCollapse = (sectionId: string) => {
    setCollapsedIds((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  };

  const showConvertLegacy =
    sections.length === 0 && Boolean(onConvertLegacy) && hasLegacySectionHeadings(legacyDescription);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
          <span>Visual Section Halaman ({sections.length})</span>
        </Label>
        <Button
          type="button"
          variant="secondary"
          size="xs"
          onClick={() => handleAddSection()}
          title="Tambah section baru di bawah"
        >
          <Plus className="h-3 w-3 text-sky-600 dark:text-sky-400" />
          <span>Section</span>
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-background/80">
        <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-secondary/40 px-2.5 py-1.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-rose-400/80" />
              <span className="h-2 w-2 rounded-full bg-amber-400/80" />
              <span className="h-2 w-2 rounded-full bg-emerald-400/80" />
            </span>
            <span className="truncate text-[11px] font-medium text-muted-foreground">
              {pageName.trim() || 'Halaman'}
            </span>
          </div>
          <span className="shrink-0 rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
            {sections.length} section
          </span>
        </div>

        <div className="space-y-2 p-2.5">
          {sections.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2.5 rounded-lg border-2 border-dashed border-sky-500/30 bg-sky-500/[0.04] px-3 py-4 text-center">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Susun tampilan halaman dari atas ke bawah secara visual tanpa perlu mengetik{' '}
                <code className="rounded bg-card px-1 py-0.5 text-[11px] text-foreground">
                  SECTION 1
                </code>
                ,{' '}
                <code className="rounded bg-card px-1 py-0.5 text-[11px] text-foreground">
                  SECTION 2
                </code>{' '}
                manual.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleAddSection()}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah Section 1</span>
                </Button>

                {showConvertLegacy && onConvertLegacy && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={onConvertLegacy}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Pecah teks SECTION jadi Visual Section</span>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              {sections.map((sec, idx) => {
                const isCollapsed = Boolean(collapsedIds[sec.id]);
                const presetMatch = PAGE_SECTION_PRESETS.find(
                  (p) => p.title.toLowerCase() === sec.title.trim().toLowerCase(),
                );
                const placeholder =
                  presetMatch?.placeholder ??
                  'Jelaskan isi, komponen UI, tombol, atau interaksi di section ini...';

                return (
                  <div key={sec.id} className="space-y-1.5">
                    <div className="overflow-hidden rounded-lg border border-border bg-card shadow-2xs">
                      <div className="flex items-center gap-1.5 border-b border-border/70 bg-sky-500/[0.05] px-2 py-1.5">
                        <span className="shrink-0 rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-700 dark:text-sky-300">
                          SECTION {idx + 1}
                        </span>

                        <Input
                          ref={(el) => {
                            titleRefs.current[sec.id] = el;
                          }}
                          value={sec.title}
                          onChange={(e) => onUpdate(sec.id, { title: e.target.value })}
                          placeholder="Judul section (mis. Hero, Fitur)"
                          className="h-7 min-w-0 flex-1 bg-background/80 px-2 text-xs font-medium"
                        />

                        <div className="flex shrink-0 items-center gap-0.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => toggleCollapse(sec.id)}
                            className="h-6 w-6"
                            title={isCollapsed ? 'Buka section' : 'Lipat section'}
                          >
                            {isCollapsed ? (
                              <ChevronRight className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={idx === 0}
                            onClick={() => onReorder(idx, idx - 1)}
                            className="h-6 w-6"
                            title="Naikkan section"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={idx === sections.length - 1}
                            onClick={() => onReorder(idx, idx + 1)}
                            className="h-6 w-6"
                            title="Turunkan section"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => onRemove(sec.id)}
                            className="h-6 w-6 hover:bg-rose-500/15 hover:text-rose-500"
                            title="Hapus section"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>

                      {isCollapsed ? (
                        <button
                          type="button"
                          onClick={() => toggleCollapse(sec.id)}
                          className="flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] text-muted-foreground hover:text-foreground"
                        >
                          <span className="min-w-0 truncate">
                            {sec.content.trim() || 'Section kosong — klik untuk mengisi...'}
                          </span>
                          {sec.grid && sec.grid.items.length > 0 && (
                            <span className="shrink-0 rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                              Grid {sec.grid.columns}K · {sec.grid.items.length}
                            </span>
                          )}
                        </button>
                      ) : (
                        <div className="space-y-2 p-2">
                          <Textarea
                            ref={(el) => {
                              contentRefs.current[sec.id] = el;
                            }}
                            rows={3}
                            value={sec.content}
                            onChange={(e) => {
                              syncTextareaHeight(e.currentTarget);
                              onUpdate(sec.id, { content: e.target.value });
                            }}
                            placeholder={placeholder}
                            className="min-h-[76px] resize-none overflow-hidden bg-background/60 text-xs"
                          />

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
                      )}
                    </div>

                    {idx < sections.length - 1 && (
                      <div className="group flex items-center gap-2 px-1">
                        <div className="h-px flex-1 border-t border-dashed border-border/70 transition group-hover:border-sky-500/50" />
                        <button
                          type="button"
                          onClick={() => handleAddSection({ insertAt: idx + 1 })}
                          className="inline-flex cursor-pointer items-center gap-0.5 rounded-full border border-dashed border-border bg-card px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition hover:border-sky-500/60 hover:bg-sky-500/10 hover:text-sky-700 dark:hover:text-sky-300"
                          title={`Sisipkan section baru setelah Section ${idx + 1}`}
                        >
                          <Plus className="h-2.5 w-2.5" />
                          <span>Sisipkan</span>
                        </button>
                        <div className="h-px flex-1 border-t border-dashed border-border/70 transition group-hover:border-sky-500/50" />
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => handleAddSection()}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-sky-500/40 bg-sky-500/[0.04] px-3 py-2 text-xs font-medium text-sky-700 transition hover:border-sky-500/70 hover:bg-sky-500/10 dark:text-sky-300"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Section {sections.length + 1}</span>
              </button>
            </div>
          )}
        </div>

        <div className="border-t border-border/70 bg-secondary/25 px-2.5 py-2">
          <div className="mb-1.5 text-[10px] font-medium text-muted-foreground">
            Tambah cepat:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PAGE_SECTION_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => handleAddSection({ title: preset.title })}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-foreground transition hover:border-sky-500/60 hover:bg-sky-500/10 hover:text-sky-700 dark:hover:text-sky-300"
              >
                <Plus className="h-2.5 w-2.5 text-sky-500 dark:text-sky-400" />
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
