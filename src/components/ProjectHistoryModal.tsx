import { useCallback, useEffect, useState } from 'react';
import { History, RefreshCw, X } from 'lucide-react';
import type { HistoryCategory, ProjectHistoryEntry } from '@/shared/types';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';

interface ProjectHistoryModalProps {
  open: boolean;
  onClose: () => void;
}

const FILTER_OPTIONS: Array<{ id: 'all' | HistoryCategory; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'structure', label: 'Struktur' },
  { id: 'migration', label: 'Migrasi' },
  { id: 'access', label: 'Akses' },
  { id: 'design', label: 'Desain' },
  { id: 'lifecycle', label: 'Umum' },
];

const CATEGORY_LABELS: Record<HistoryCategory, string> = {
  lifecycle: 'Umum',
  structure: 'Struktur',
  migration: 'Migrasi',
  access: 'Akses',
  design: 'Desain',
};

const CATEGORY_BADGE_CLASSES: Record<HistoryCategory, string> = {
  lifecycle: 'bg-zinc-500/12 text-zinc-700 dark:text-zinc-300',
  structure: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  migration: 'bg-amber-500/12 text-amber-800 dark:text-amber-300',
  access: 'bg-violet-500/12 text-violet-700 dark:text-violet-300',
  design: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
};

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function ProjectHistoryModal({ open, onClose }: ProjectHistoryModalProps) {
  const folderPath = useProjectStore((s) => s.folderPath);
  const [entries, setEntries] = useState<ProjectHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | HistoryCategory>('all');

  const loadHistory = useCallback(async () => {
    if (!folderPath || !window.vcmApi) return;
    setLoading(true);
    setError(null);
    try {
      const list = await window.vcmApi.readProjectHistory(folderPath);
      setEntries([...list].reverse());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca riwayat proyek.');
    } finally {
      setLoading(false);
    }
  }, [folderPath]);

  useEffect(() => {
    if (!open) return;
    void loadHistory();
  }, [open, loadHistory]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const filtered = filter === 'all' ? entries : entries.filter((item) => item.category === filter);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-history-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground">
              <History className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 id="project-history-title" className="text-sm font-semibold text-foreground">
                Riwayat Konsistensi Proyek
              </h2>
              <p className="truncate font-mono text-[11px] text-muted-foreground">
                .carbon/history.jsonl · docs/specs/HISTORY.md
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => void loadHistory()}
              disabled={loading}
              className="h-7 w-7"
              aria-label="Muat ulang riwayat"
              title="Muat ulang riwayat"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-7 w-7"
              aria-label="Tutup dialog riwayat"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border bg-background/50 px-5 py-2.5">
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                aria-pressed={active}
                className={cn(
                  'cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                  active
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {error ? (
            <div
              role="alert"
              className="flex flex-col items-center gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-6 text-center text-xs text-rose-700 dark:text-rose-300"
            >
              <p>{error}</p>
              <Button type="button" variant="outline" size="xs" onClick={() => void loadHistory()}>
                Coba lagi
              </Button>
            </div>
          ) : loading && entries.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">Memuat riwayat...</p>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              Belum ada catatan perubahan untuk kategori ini.
            </p>
          ) : (
            <ol className="space-y-2.5">
              {filtered.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-lg border border-border bg-background/50 px-3.5 py-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                        CATEGORY_BADGE_CLASSES[entry.category],
                      )}
                    >
                      {CATEGORY_LABELS[entry.category]}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {formatTimestamp(entry.ts)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-foreground">{entry.summary}</p>
                </li>
              ))}
            </ol>
          )}
        </div>

        <footer className="flex shrink-0 items-center justify-between border-t border-border px-5 py-3 text-[11px] text-muted-foreground">
          <span>{filtered.length} catatan ditampilkan (maks 500 tersimpan, tanpa kredensial).</span>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </footer>
      </div>
    </div>
  );
}
