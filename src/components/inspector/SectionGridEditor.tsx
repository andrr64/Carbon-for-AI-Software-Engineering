import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, LayoutGrid, X } from 'lucide-react';
import { PAGE_SECTION_GRID_COLUMNS } from '@/shared/pageSections';
import type {
  PageSectionGrid,
  PageSectionGridColumns,
  PageSectionGridItem,
} from '@/shared/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

interface SectionGridEditorProps {
  sectionId: string;
  grid?: PageSectionGrid;
  onSetGrid: (columns: PageSectionGridColumns) => void;
  onRemoveGrid: () => void;
  onAddItem: () => string | null;
  onUpdateItem: (
    itemId: string,
    partial: Partial<Pick<PageSectionGridItem, 'title' | 'content'>>,
  ) => void;
  onReorderItem: (fromIndex: number, toIndex: number) => void;
  onRemoveItem: (itemId: string) => void;
}

const GRID_COLS_CLASS: Record<PageSectionGridColumns, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
};

function syncTextareaHeight(el: HTMLTextAreaElement | null): void {
  if (!el) return;
  el.style.height = '0px';
  const borderHeight = el.offsetHeight - el.clientHeight;
  el.style.height = `${el.scrollHeight + borderHeight}px`;
}

function ColumnGlyph({ count }: { count: number }) {
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-[2px]">
      {Array.from({ length: count }).map((_, i) => (
        <span key={i} className="h-2.5 w-[3px] rounded-[1px] bg-current opacity-75" />
      ))}
    </span>
  );
}

export function SectionGridEditor({
  sectionId,
  grid,
  onSetGrid,
  onRemoveGrid,
  onAddItem,
  onUpdateItem,
  onReorderItem,
  onRemoveItem,
}: SectionGridEditorProps) {
  const [selectedItemId, setSelectedItemId] = useState<string | null>(
    () => grid?.items[0]?.id ?? null,
  );
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const contentTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setSelectedItemId(grid?.items[0]?.id ?? null);
    setPendingFocusId(null);
  }, [sectionId]);

  useEffect(() => {
    if (!grid || grid.items.length === 0) {
      if (selectedItemId !== null) setSelectedItemId(null);
      return;
    }
    const stillExists = grid.items.some((item) => item.id === selectedItemId);
    if (!stillExists) {
      setSelectedItemId(grid.items[0].id);
    }
  }, [grid, selectedItemId]);

  useEffect(() => {
    if (pendingFocusId && pendingFocusId === selectedItemId && titleInputRef.current) {
      titleInputRef.current.focus();
      setPendingFocusId(null);
    }
  }, [pendingFocusId, selectedItemId]);

  const selectedIndex = grid ? grid.items.findIndex((item) => item.id === selectedItemId) : -1;
  const selectedItem = selectedIndex >= 0 && grid ? grid.items[selectedIndex] : null;

  useLayoutEffect(() => {
    syncTextareaHeight(contentTextareaRef.current);
  }, [sectionId, selectedItem?.id, selectedItem?.content]);

  if (!grid) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Susun jadi kolom</span>
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {([2, 3, 4] as PageSectionGridColumns[]).map((cols) => (
            <button
              key={cols}
              type="button"
              onClick={() => onSetGrid(cols)}
              aria-label={`Susun menjadi ${cols} kolom`}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ColumnGlyph count={cols} />
              <span>{cols} kolom</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const handleAddTile = () => {
    const newId = onAddItem();
    if (!newId) return;
    setSelectedItemId(newId);
    setPendingFocusId(newId);
  };

  return (
    <div className="space-y-2.5 border-t border-border/70 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Tata letak · {grid.items.length} kotak</span>
        </span>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1">
            <span className="text-xs text-muted-foreground">Kolom:</span>
            <div className="flex rounded-md border border-border bg-background p-0.5">
              {PAGE_SECTION_GRID_COLUMNS.map((cols) => (
                <button
                  key={cols}
                  type="button"
                  aria-pressed={grid.columns === cols}
                  aria-label={`${cols} kolom`}
                  onClick={() => onSetGrid(cols)}
                  className={cn(
                    'cursor-pointer rounded px-2 py-0.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    grid.columns === cols
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {cols}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onRemoveGrid}
            className="cursor-pointer text-xs text-muted-foreground transition-colors hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-red-400"
          >
            Hapus tata letak
          </button>
        </div>
      </div>

      <div className={cn('grid gap-2', GRID_COLS_CLASS[grid.columns])}>
        {grid.items.map((item, idx) => {
          const isSelected = item.id === selectedItem?.id;
          const tileLabel = item.title.trim() || item.content.trim() || 'Kosong';
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelectedItemId(item.id)}
              className={cn(
                'flex min-w-0 cursor-pointer flex-col items-start gap-0.5 rounded-md border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isSelected
                  ? 'border-foreground bg-secondary text-foreground'
                  : 'border-border bg-background/60 text-muted-foreground hover:border-ring hover:text-foreground',
              )}
            >
              <span className="text-[11px] text-muted-foreground">Kotak #{idx + 1}</span>
              <span className="w-full truncate text-xs font-medium">{tileLabel}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={handleAddTile}
          className="flex min-h-[48px] cursor-pointer items-center justify-center rounded-md border border-dashed border-border bg-background/40 px-2 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-ring hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title="Tambah kotak baru"
        >
          + Kotak
        </button>
      </div>

      {selectedItem && (
        <div className="space-y-2 border-t border-border/70 pt-2.5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Kotak #{selectedIndex + 1} dari {grid.items.length}
            </span>
            <div className="flex items-center gap-0.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={selectedIndex <= 0}
                onClick={() => onReorderItem(selectedIndex, selectedIndex - 1)}
                className="h-7 w-7"
                aria-label="Geser kotak ke kiri"
                title="Geser kotak ke kiri"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={selectedIndex >= grid.items.length - 1}
                onClick={() => onReorderItem(selectedIndex, selectedIndex + 1)}
                className="h-7 w-7"
                aria-label="Geser kotak ke kanan"
                title="Geser kotak ke kanan"
              >
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onRemoveItem(selectedItem.id)}
                className="h-7 w-7 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                aria-label="Hapus kotak"
                title="Hapus kotak"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>

          <Input
            ref={titleInputRef}
            value={selectedItem.title}
            onChange={(e) => onUpdateItem(selectedItem.id, { title: e.target.value })}
            aria-label={`Judul kotak ${selectedIndex + 1}`}
            placeholder="Judul kotak (mis. Kolom Kiri, Fitur 1)..."
            className="h-8 bg-card px-2.5 text-xs font-medium"
          />

          <Textarea
            ref={contentTextareaRef}
            rows={2}
            value={selectedItem.content}
            onChange={(e) => {
              syncTextareaHeight(e.currentTarget);
              onUpdateItem(selectedItem.id, { content: e.target.value });
            }}
            aria-label={`Isi kotak ${selectedIndex + 1}`}
            placeholder="Isi kotak ini..."
            className="min-h-[60px] resize-none overflow-hidden bg-card text-xs leading-relaxed"
          />
        </div>
      )}
    </div>
  );
}
