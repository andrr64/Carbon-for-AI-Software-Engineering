import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  FolderGit2,
  Lock,
  RefreshCw,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { computePendingDbMigration, generateDbMigrationPrompt } from '@/shared/dbMigrations';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';

interface DbMigrationModalProps {
  open: boolean;
  onClose: () => void;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DbMigrationModal({ open, onClose }: DbMigrationModalProps) {
  const { folderPath, project, markDbMigrationApplied, showToast } = useProjectStore(
    useShallow((s) => ({
      folderPath: s.folderPath,
      project: s.project,
      markDbMigrationApplied: s.markDbMigrationApplied,
      showToast: s.showToast,
    })),
  );
  const [prismaFolders, setPrismaFolders] = useState<string[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);

  const loadPrismaFolders = useCallback(async () => {
    if (!folderPath || !window.vcmApi?.listPrismaMigrations) return;
    setLoadingFolders(true);
    try {
      const list = await window.vcmApi.listPrismaMigrations(folderPath);
      setPrismaFolders(list);
    } catch {
      setPrismaFolders([]);
    } finally {
      setLoadingFolders(false);
    }
  }, [folderPath]);

  useEffect(() => {
    if (!open) return;
    void loadPrismaFolders();
  }, [open, loadPrismaFolders]);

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

  if (!open || !project) return null;

  const applied = project.dbMigrations ?? [];
  const pending = computePendingDbMigration(project);
  const promptText = generateDbMigrationPrompt(project, prismaFolders);
  const latestUnlinkedFolder = [...prismaFolders]
    .reverse()
    .find((folder) => !applied.some((m) => m.prismaFolder === folder));

  const handleCopyPrompt = async () => {
    await window.vcmApi.copyText(promptText);
    showToast(`Prompt Migrasi DB ${pending.suggestedMigrationId} tersalin`);
  };

  const handleMarkApplied = () => {
    markDbMigrationApplied({
      name: pending.suggestedSlug,
      prismaFolder: latestUnlinkedFolder,
    });
    showToast(`Migrasi ${pending.suggestedMigrationId} ditandai sudah dijalankan dan dikunci`);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="db-migration-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
              <Database className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="db-migration-title" className="text-sm font-semibold text-foreground">
                Migrasi Database (Prisma)
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Perubahan belum dijalankan masih boleh diubah. Migrasi yang sudah berjalan dikunci agar data aman.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-7 w-7 shrink-0"
            aria-label="Tutup dialog migrasi database"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* 1. Pending / Active Schema Diff */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-foreground">Status Skema Saat Ini</h3>
              {pending.hasChanges ? (
                <span className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                  {pending.suggestedMigrationId} · Belum Dijalankan (Boleh Diubah)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>Sinkron</span>
                </span>
              )}
            </div>

            {pending.hasChanges ? (
              <div className="space-y-3">
                {pending.hasDestructiveChanges && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                    <p className="leading-relaxed">
                      <strong>Perubahan berisiko terdeteksi</strong> pada tabel yang sudah berjalan. Prompt otomatis mengarahkan AI memakai pola aman (default/backfill) agar data tidak hilang.
                    </p>
                  </div>
                )}

                <ul className="divide-y divide-border rounded-lg border border-border bg-background/50 text-xs">
                  {pending.changes.map((item, idx) => (
                    <li
                      key={`${item.kind}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-foreground"
                    >
                      <span className="min-w-0 leading-relaxed">{item.label}</span>
                      {item.risk === 'destructive' && (
                        <span className="shrink-0 rounded bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                          Berisiko
                        </span>
                      )}
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" size="sm" onClick={() => void handleCopyPrompt()}>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Salin Prompt Migrasi {pending.suggestedMigrationId}</span>
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={handleMarkApplied}>
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tandai Sudah Dijalankan</span>
                  </Button>
                </div>

                <button
                  type="button"
                  aria-expanded={showPrompt}
                  onClick={() => setShowPrompt((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showPrompt ? (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{showPrompt ? 'Sembunyikan isi prompt' : 'Lihat isi prompt migrasi'}</span>
                </button>

                {showPrompt && (
                  <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-background/60 p-3 font-mono text-[11px] leading-relaxed text-foreground">
                    {promptText}
                  </pre>
                )}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-border px-3.5 py-4 text-center text-xs text-muted-foreground">
                Semua tabel dan kolom di Kanvas sudah sinkron dengan migrasi terakhir.
              </p>
            )}
          </section>

          {/* 2. Detected prisma/migrations/ folders on disk */}
          <section className="space-y-2 border-t border-border pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <FolderGit2 className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                <span>Folder prisma/migrations/ di Disk ({prismaFolders.length})</span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={loadingFolders}
                onClick={() => void loadPrismaFolders()}
                aria-label="Muat ulang folder migrasi Prisma"
                title="Muat ulang folder migrasi Prisma"
                className="h-7 w-7"
              >
                <RefreshCw
                  className={cn('h-3.5 w-3.5', loadingFolders && 'animate-spin')}
                  aria-hidden="true"
                />
              </Button>
            </div>

            {prismaFolders.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                Belum ada folder migrasi terdeteksi di <code className="font-mono">prisma/migrations/</code>. Jalankan prompt migrasi di AI Coding Agent terlebih dahulu.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {prismaFolders.map((folder) => (
                  <code
                    key={folder}
                    className="rounded-md border border-border bg-background/70 px-2 py-0.5 font-mono text-[11px] text-foreground"
                  >
                    {folder}
                  </code>
                ))}
              </div>
            )}
          </section>

          {/* 3. Locked Applied Migrations History */}
          <section className="space-y-2 border-t border-border pt-4">
            <h3 className="text-xs font-semibold text-foreground">
              Riwayat Migrasi Terkunci ({applied.length})
            </h3>
            {applied.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                Belum ada migrasi yang dikunci. Setelah migrasi pertama dijalankan di database, klik Tandai Sudah Dijalankan.
              </p>
            ) : (
              <ol className="divide-y divide-border rounded-lg border border-border bg-background/50">
                {[...applied].reverse().map((rec) => (
                  <li key={rec.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                          <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>{rec.id}</span>
                        </span>
                        <span className="font-medium text-foreground">{rec.name}</span>
                        {rec.prismaFolder && (
                          <code className="truncate font-mono text-[10px] text-muted-foreground">
                            ({rec.prismaFolder})
                          </code>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {rec.summary} · {rec.snapshot.tables.length} tabel
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                      {formatDate(rec.appliedAt)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <footer className="flex shrink-0 items-center justify-between border-t border-border px-5 py-3 text-[11px] text-muted-foreground">
          <span>Tercatat otomatis di .carbon/history.jsonl &amp; docs/specs/HISTORY.md.</span>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </footer>
      </div>
    </div>
  );
}
