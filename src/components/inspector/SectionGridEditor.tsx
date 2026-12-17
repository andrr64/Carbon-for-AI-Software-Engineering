import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, LayoutGrid, Plus, Trash2 } from 'lucide-react';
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
      <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-dashed border-border/90 bg-secondary/20 px-2.5 py-1.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
          <LayoutGrid className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
          <span>Detail Grid</span>
        </span>
        <div className="flex flex-wrap items-center gap-1">
          {([2, 3, 4] as PageSectionGridColumns[]).map((cols) => (
            <button
              key={cols}
              type="button"
              onClick={() => onSetGrid(cols)}
              className="inline-flex cursor-pointer items-center gap-0.5 rounded-md border border-border bg-card px-2 py-0.5 text-[10px] font-medium text-foreground transition hover:border-sky-500/60 hover:bg-sky-500/10 hover:text-sky-700 dark:hover:text-sky-300"
            >
              <Plus className="h-2.5 w-2.5 text-sky-500 dark:text-sky-400" />
              <span>{cols} Kolom</span>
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
    <div className="space-y-2 rounded-lg border border-sky-500/25 bg-sky-500/[0.03] p-2">
      <div className="flex items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
          <LayoutGrid className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
          <span>Grid ({grid.items.length} item)</span>
        </span>

        <div className="flex items-center gap-1">
          <div className="flex rounded-md border border-border bg-card p-0.5">
            {PAGE_SECTION_GRID_COLUMNS.map((cols) => (
              <button
                key={cols}
                type="button"
                onClick={() => onSetGrid(cols)}
                title={`${cols} kolom`}
                className={cn(
                  'cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-semibold transition',
                  grid.columns === cols
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {cols}K
              </button>
            ))}
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onRemoveGrid}
            className="h-6 w-6 hover:bg-rose-500/15 hover:text-rose-500"
            title="Hapus grid dari section ini"
          >
            <Trash2 className="h-3 w-3" />
          </Button>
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
              onClick={() => setSelectedItemId(item.id)}
              className={cn(
                'flex min-w-0 cursor-pointer flex-col items-start gap-0.5 rounded-md border px-2 py-1.5 text-left transition',
                isSelected
                  ? 'border-sky-500 bg-sky-500/12 text-foreground ring-1 ring-sky-500/30'
                  : 'border-border bg-card text-muted-foreground hover:border-sky-500/50 hover:text-foreground',
              )}
            >
              <span className="font-mono text-[9px] font-bold text-sky-700 dark:text-sky-300">
                #{idx + 1}
              </span>
              <span className="w-full truncate text-[10px] font-medium">{tileLabel}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={handleAddTile}
          className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1 rounded-md border border-dashed border-sky-500/45 bg-sky-500/[0.04] px-2 py-1.5 text-[10px] font-medium text-sky-700 transition hover:border-sky-500/75 hover:bg-sky-500/10 dark:text-sky-300"
          title="Tambah kotak item ke dalam grid"
        >
          <Plus className="h-3 w-3 shrink-0" />
          <span>Item</span>
        </button>
      </div>

      {selectedItem && (
        <div className="space-y-1.5 rounded-md border border-border bg-card p-2">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-semibold text-muted-foreground">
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
                title="Geser item ke kanan"
              >
                <ArrowRight className="h-3 w-3" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onRemoveItem(selectedItem.id)}
                className="h-6 w-6 hover:bg-rose-500/15 hover:text-rose-500"
                title="Hapus item grid"
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          </div>

          <Input
            ref={titleInputRef}
            value={selectedItem.title}
            onChange={(e) => onUpdateItem(selectedItem.id, { title: e.target.value })}
            placeholder="Judul item grid (mis. Kolom Kiri, Fitur 1)..."
            className="h-7 bg-background/80 px-2 text-xs font-medium"
          />

          <Textarea
            ref={contentTextareaRef}
            rows={2}
            value={selectedItem.content}
            onChange={(e) => {
              syncTextareaHeight(e.currentTarget);
              onUpdateItem(selectedItem.id, { content: e.target.value });
            }}
            placeholder="Jelaskan isi, ikon, gambar, atau aksi di kotak grid ini..."
            className="min-h-[56px] resize-none overflow-hidden bg-background/60 text-xs"
          />
        </div>
      )}
    </div>
  );
}
