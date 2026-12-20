import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, X } from 'lucide-react';
import { PAGE_SECTION_PRESETS, hasLegacySectionHeadings } from '@/shared/pageSections';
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
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <Label>Section Halaman ({sections.length})</Label>
        <Button
          type="button"
          variant="secondary"
          size="xs"
          onClick={() => handleAddSection()}
          title="Tambah section baru di bawah"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Tambah</span>
        </Button>
      </div>

      {sections.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2.5 rounded-lg border border-dashed border-border bg-background/40 px-3 py-4 text-center">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Belum ada section. Susun bagian halaman dari atas ke bawah.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button type="button" size="sm" onClick={() => handleAddSection()}>
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Section 1</span>
            </Button>

            {showConvertLegacy && onConvertLegacy && (
              <Button type="button" variant="secondary" size="sm" onClick={onConvertLegacy}>
                Pecah teks SECTION otomatis
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {sections.map((sec, idx) => {
            const isCollapsed = Boolean(collapsedIds[sec.id]);
            const presetMatch = PAGE_SECTION_PRESETS.find(
              (p) => p.title.toLowerCase() === sec.title.trim().toLowerCase(),
            );
            const placeholder =
              presetMatch?.placeholder ??
              'Jelaskan isi, komponen UI, tombol, atau interaksi di section ini...';

            return (
              <div
                key={sec.id}
                className="overflow-hidden rounded-lg border border-border bg-background/50"
              >
                <div className="flex items-center gap-1.5 border-b border-border/70 px-2.5 py-1.5">
                  <span className="w-5 shrink-0 font-mono text-[11px] text-muted-foreground">
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  <Input
                    ref={(el) => {
                      titleRefs.current[sec.id] = el;
                    }}
                    value={sec.title}
                    onChange={(e) => onUpdate(sec.id, { title: e.target.value })}
                    aria-label={`Judul section ${idx + 1}`}
                    placeholder="Judul section (mis. Hero, Fitur)"
                    className="h-7 min-w-0 flex-1 border-transparent bg-transparent px-1.5 text-xs font-medium hover:border-border focus:border-input focus:bg-card"
                  />

                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => toggleCollapse(sec.id)}
                      className="h-6 w-6"
                      aria-expanded={!isCollapsed}
                      aria-label={isCollapsed ? 'Buka section' : 'Lipat section'}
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
                      aria-label="Naikkan section"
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
                      aria-label="Turunkan section"
                      title="Turunkan section"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => onRemove(sec.id)}
                      className="h-6 w-6 hover:bg-destructive/10 hover:text-destructive"
                      aria-label="Hapus section"
                      title="Hapus section"
                    >
                      <X className="h-3 w-3" />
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
                      {sec.content.trim() || 'Section masih kosong. Klik untuk mengisi.'}
                    </span>
                    {sec.grid && sec.grid.items.length > 0 && (
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        Grid {sec.grid.columns}K · {sec.grid.items.length}
                      </span>
                    )}
                  </button>
                ) : (
                  <div className="space-y-2 p-2.5">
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
                      aria-label={`Isi section ${idx + 1}`}
                      className="min-h-[72px] resize-none overflow-hidden bg-card text-xs"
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
            );
          })}

          <button
            type="button"
            onClick={() => handleAddSection()}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-border py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-ring hover:text-foreground"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Section {sections.length + 1}</span>
          </button>
        </div>
      )}

      <div className="space-y-1.5 pt-1">
        <span className="block text-[11px] text-muted-foreground">Tambah cepat</span>
        <div className="flex flex-wrap gap-1.5">
          {PAGE_SECTION_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => handleAddSection({ title: preset.title })}
              className="cursor-pointer rounded-full border border-border bg-background/60 px-2.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-ring hover:text-foreground"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
