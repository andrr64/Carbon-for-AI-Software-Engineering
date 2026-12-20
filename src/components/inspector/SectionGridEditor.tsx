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
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
          <span>Grid</span>
        </span>
        <div className="flex flex-wrap items-center gap-1">
          {([2, 3, 4] as PageSectionGridColumns[]).map((cols) => (
            <button
              key={cols}
              type="button"
              onClick={() => onSetGrid(cols)}
              title={`${cols} kolom`}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
            >
              <ColumnGlyph count={cols} />
              <span>{cols}K</span>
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
    <div className="space-y-2 border-t border-border/70 pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
          <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Grid · {grid.items.length} item</span>
        </span>

        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-border bg-background p-0.5">
            {PAGE_SECTION_GRID_COLUMNS.map((cols) => (
              <button
                key={cols}
                type="button"
                aria-pressed={grid.columns === cols}
                onClick={() => onSetGrid(cols)}
                title={`${cols} kolom`}
                className={cn(
                  'cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors',
                  grid.columns === cols
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {cols}K
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onRemoveGrid}
            className="cursor-pointer text-[11px] text-muted-foreground transition-colors hover:text-destructive"
          >
            Hapus
          </button>
        </div>
      </div>

      <div className={cn('grid gap-1.5', GRID_COLS_CLASS[grid.columns])}>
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
                'flex min-w-0 cursor-pointer flex-col items-start gap-0.5 rounded-md border px-2 py-1.5 text-left transition-colors',
                isSelected
                  ? 'border-foreground bg-secondary text-foreground'
                  : 'border-border bg-background/60 text-muted-foreground hover:border-ring hover:text-foreground',
              )}
            >
              <span className="font-mono text-[9px] text-muted-foreground">#{idx + 1}</span>
              <span className="w-full truncate text-[11px] font-medium">{tileLabel}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={handleAddTile}
          className="flex min-h-[42px] cursor-pointer items-center justify-center rounded-md border border-dashed border-border bg-background/40 px-2 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-ring hover:text-foreground"
          title="Tambah kotak item ke dalam grid"
        >
          + Item
        </button>
      </div>

      {selectedItem && (
        <div className="space-y-1.5 border-t border-border/70 pt-2">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              Item #{selectedIndex + 1} dari {grid.items.length}
            </span>
            <div className="flex items-center gap-0.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={selectedIndex <= 0}
                onClick={() => onReorderItem(selectedIndex, selectedIndex - 1)}
                className="h-6 w-6"
                aria-label="Geser item ke kiri"
                title="Geser item ke kiri"
              >
                <ArrowLeft className="h-3 w-3" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={selectedIndex >= grid.items.length - 1}
                onClick={() => onReorderItem(selectedIndex, selectedIndex + 1)}
                className="h-6 w-6"
                aria-label="Geser item ke kanan"
                title="Geser item ke kanan"
              >
                <ArrowRight className="h-3 w-3" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onRemoveItem(selectedItem.id)}
                className="h-6 w-6 hover:bg-destructive/10 hover:text-destructive"
                aria-label="Hapus item grid"
                title="Hapus item grid"
              >
                <X className="h-3 w-3" />
              </Button>
            </div>
          </div>

          <Input
            ref={titleInputRef}
            value={selectedItem.title}
            onChange={(e) => onUpdateItem(selectedItem.id, { title: e.target.value })}
            aria-label={`Judul item grid ${selectedIndex + 1}`}
            placeholder="Judul item grid (mis. Kolom Kiri, Fitur 1)..."
            className="h-7 bg-card px-2 text-xs font-medium"
          />

          <Textarea
            ref={contentTextareaRef}
            rows={2}
            value={selectedItem.content}
            onChange={(e) => {
              syncTextareaHeight(e.currentTarget);
              onUpdateItem(selectedItem.id, { content: e.target.value });
            }}
            aria-label={`Isi item grid ${selectedIndex + 1}`}
            placeholder="Jelaskan isi, komponen, atau aksi di kotak grid ini..."
            className="min-h-[56px] resize-none overflow-hidden bg-card text-xs"
          />
        </div>
      )}
    </div>
  );
}
