import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  Copy,
  ExternalLink,
  Play,
  RefreshCw,
  RotateCw,
  Square,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { cn } from '@/lib/utils';
import { useDevRunnerStore } from '@/store/useDevRunnerStore';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';

const MIN_CONSOLE_HEIGHT = 140;
const MAX_CONSOLE_HEIGHT = 520;
const DEFAULT_CONSOLE_HEIGHT = 240;

const STATUS_BADGE_MAP = {
  idle: {
    label: 'Siap',
    badgeClass: 'bg-muted text-muted-foreground',
    dotClass: 'bg-zinc-400',
  },
  starting: {
    label: 'Memulai...',
    badgeClass: 'bg-amber-500/12 text-amber-800 dark:text-amber-200',
    dotClass: 'bg-amber-500',
  },
  running: {
    label: 'Berjalan',
    badgeClass: 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  stopping: {
    label: 'Menghentikan...',
    badgeClass: 'bg-amber-500/12 text-amber-800 dark:text-amber-200',
    dotClass: 'bg-amber-500',
  },
  stopped: {
    label: 'Berhenti',
    badgeClass: 'bg-muted text-muted-foreground',
    dotClass: 'bg-zinc-400',
  },
  error: {
    label: 'Error',
    badgeClass: 'bg-red-500/12 text-red-800 dark:text-red-200',
    dotClass: 'bg-red-500',
  },
} as const;

export function DevConsolePanel() {
  const folderPath = useProjectStore((s) => s.folderPath);
  const consoleOpen = useDevRunnerStore((s) => s.consoleOpen);

  if (!consoleOpen || !folderPath) return null;

  return <DevConsolePanelBody folderPath={folderPath} />;
}

function DevConsolePanelBody({ folderPath }: { folderPath: string }) {
  const showToast = useProjectStore((s) => s.showToast);
  const {
    status,
    exitCode,
    detectedUrl,
    logs,
    runningProcesses,
    isBusy,
    start,
    stop,
    restart,
    clearLogs,
    refreshRunningProcesses,
    killTrackedProcess,
    killAllTrackedProcesses,
    setConsoleOpen,
  } = useDevRunnerStore(
    useShallow((s) => ({
      status: s.status,
      exitCode: s.exitCode,
      detectedUrl: s.detectedUrl,
      logs: s.logs,
      runningProcesses: s.runningProcesses,
      isBusy: s.isBusy,
      start: s.start,
      stop: s.stop,
      restart: s.restart,
      clearLogs: s.clearLogs,
      refreshRunningProcesses: s.refreshRunningProcesses,
      killTrackedProcess: s.killTrackedProcess,
      killAllTrackedProcesses: s.killAllTrackedProcesses,
      setConsoleOpen: s.setConsoleOpen,
    })),
  );

  const [height, setHeight] = useState(DEFAULT_CONSOLE_HEIGHT);
  const [viewMode, setViewMode] = useState<'logs' | 'processes'>('logs');
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (isNearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      setShowScrollBottom(false);
    }
  }, [logs]);

  const isRunningOrTransition =
    status === 'starting' || status === 'running' || status === 'stopping';
  const orphanProcesses = runningProcesses.filter((p) => !p.managedByCurrentSession);
  const badge = STATUS_BADGE_MAP[status];
  const statusLabel =
    status === 'error' && exitCode !== null ? `Error (kode ${exitCode})` : badge.label;

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 36;
    isNearBottomRef.current = nearBottom;
    setShowScrollBottom(!nearBottom);
  };

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    isNearBottomRef.current = true;
    setShowScrollBottom(false);
  };

  const handleStartResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = height;

    const onPointerMove = (moveEvent: PointerEvent) => {
      const delta = startY - moveEvent.clientY;
      const clamped = Math.min(
        MAX_CONSOLE_HEIGHT,
        Math.max(MIN_CONSOLE_HEIGHT, Math.round(startHeight + delta)),
      );
      setHeight(clamped);
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const handleRun = async () => {
    const res = await start(folderPath);
    if (res && !res.ok && res.message) {
      showToast(res.message);
    }
  };

  const handleCopyLogs = async () => {
    if (logs.length === 0) return;
    const text = logs.map((entry) => entry.text).join('\n');
    await window.vcmApi.copyText(text);
    showToast('Output console tersalin');
  };

  const handleOpenUrl = async () => {
    if (!detectedUrl || !window.vcmApi?.openLocalUrl) return;
    const res = await window.vcmApi.openLocalUrl(detectedUrl);
    if (!res.ok && res.error) {
      showToast(res.error);
    }
  };

  return (
    <section
      aria-label="Console server pengembangan"
      style={{ height }}
      className="relative flex shrink-0 flex-col border-t border-border bg-card text-foreground"
    >
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Ubah tinggi panel console"
        onPointerDown={handleStartResize}
        className="group absolute inset-x-0 top-[-3px] z-20 flex h-1.5 cursor-row-resize items-center justify-center"
      >
        <div className="h-0.5 w-full bg-transparent transition-colors group-hover:bg-ring/60" />
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <Terminal className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-foreground">Console</h2>
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            npm run dev
          </code>
          <span
            role="status"
            aria-live="polite"
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold',
              badge.badgeClass,
            )}
          >
            <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', badge.dotClass)} aria-hidden="true" />
            <span>{statusLabel}</span>
          </span>
          {detectedUrl && (
            <button
              type="button"
              onClick={() => void handleOpenUrl()}
              title={`Buka website (${detectedUrl}) di browser`}
              className="inline-flex min-w-0 cursor-pointer items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-800 transition-colors hover:bg-sky-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-sky-200"
            >
              <span className="shrink-0 font-semibold">Buka Website</span>
              <span className="hidden truncate font-mono opacity-85 sm:inline">
                ({detectedUrl})
              </span>
              <ExternalLink className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!isRunningOrTransition ? (
            <Button
              type="button"
              variant="secondary"
              size="xs"
              disabled={isBusy}
              onClick={() => void handleRun()}
              className="gap-1 text-emerald-700 hover:text-emerald-800 dark:text-emerald-300 dark:hover:text-emerald-200"
            >
              <Play className="h-3 w-3 shrink-0 fill-current" aria-hidden="true" />
              <span>Run</span>
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="secondary"
                size="xs"
                disabled={isBusy || status === 'stopping'}
                onClick={() => void restart(folderPath)}
                title="Restart npm run dev"
                className="gap-1"
              >
                <RotateCw
                  className={cn('h-3 w-3 shrink-0', isBusy && 'animate-spin')}
                  aria-hidden="true"
                />
                <span>Restart</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="xs"
                disabled={isBusy || status === 'stopping'}
                onClick={() => void stop(folderPath)}
                title="Hentikan server"
                className="gap-1 text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
              >
                <Square className="h-2.5 w-2.5 shrink-0 fill-current" aria-hidden="true" />
                <span>Stop</span>
              </Button>
            </>
          )}

          <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-border" />

          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-pressed={viewMode === 'processes'}
            onClick={() => {
              const next = viewMode === 'processes' ? 'logs' : 'processes';
              setViewMode(next);
              if (next === 'processes') {
                void refreshRunningProcesses();
              }
            }}
            title="Lihat daftar proses dev server yang sedang berjalan (termasuk latar belakang)"
            className={cn(
              'gap-1',
              viewMode === 'processes'
                ? 'bg-accent text-foreground'
                : orphanProcesses.length > 0
                  ? 'text-amber-700 hover:bg-amber-500/10 dark:text-amber-300'
                  : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <span>Proses ({runningProcesses.length})</span>
          </Button>
          {viewMode === 'logs' && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={logs.length === 0}
                onClick={() => void handleCopyLogs()}
                title="Salin semua output console"
                className="gap-1 text-muted-foreground hover:text-foreground"
              >
                <Copy className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Salin</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={logs.length === 0}
                onClick={() => void clearLogs(folderPath)}
                title="Bersihkan output console"
                className="gap-1 text-muted-foreground hover:text-foreground"
              >
                <Trash2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Bersihkan</span>
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setConsoleOpen(false)}
            aria-label="Sembunyikan Console"
            title="Sembunyikan Console (server tetap berjalan)"
            className="h-6 w-6 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {viewMode === 'logs' && orphanProcesses.length > 0 && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-950 dark:text-amber-100">
            <span>
              Ada {orphanProcesses.length} proses server masih berjalan di latar belakang.
            </span>
            <button
              type="button"
              onClick={() => {
                setViewMode('processes');
                void refreshRunningProcesses();
              }}
              className="shrink-0 cursor-pointer font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Lihat & Hentikan
            </button>
          </div>
        )}

        {viewMode === 'processes' ? (
          <div className="flex-1 overflow-y-auto bg-background p-3">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Daftar proses <code className="font-mono">npm run dev</code> yang terdeteksi masih
                berjalan di sistem.
              </p>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => void refreshRunningProcesses()}
                  className="gap-1"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>Segarkan</span>
                </Button>
                {runningProcesses.length > 0 && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    disabled={isBusy}
                    onClick={() => void killAllTrackedProcesses()}
                    className="gap-1 text-red-600 hover:text-red-700 dark:text-red-400"
                  >
                    <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                    <span>Hentikan Semua</span>
                  </Button>
                )}
              </div>
            </div>

            {runningProcesses.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Tidak ada proses dev server yang masih berjalan di latar belakang.
              </p>
            ) : (
              <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                {runningProcesses.map((proc) => (
                  <div
                    key={proc.pid}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-semibold text-foreground">
                          {proc.projectName}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          PID {proc.pid}
                        </span>
                        {proc.port && (
                          <span className="font-mono text-[11px] text-sky-700 dark:text-sky-300">
                            :{proc.port}
                          </span>
                        )}
                        <span
                          className={cn(
                            'rounded px-1.5 py-0.5 text-[10px] font-semibold',
                            proc.managedByCurrentSession
                              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                              : 'bg-amber-500/15 text-amber-900 dark:text-amber-200',
                          )}
                        >
                          {proc.managedByCurrentSession ? 'Aktif' : 'Latar belakang'}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                        {proc.folderPath}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {proc.detectedUrl && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => void window.vcmApi?.openLocalUrl(proc.detectedUrl!)}
                          className="gap-1 text-sky-700 dark:text-sky-300"
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          <span>Buka</span>
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        disabled={isBusy}
                        onClick={() => void killTrackedProcess(proc.pid)}
                        className="gap-1 text-red-600 hover:text-red-700 dark:text-red-400"
                      >
                        <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                        <span>Hentikan</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <div
              ref={scrollRef}
              onScroll={handleScroll}
              className="h-full overflow-y-auto bg-background px-3 py-2 font-mono text-xs leading-relaxed select-text"
            >
              {logs.length === 0 ? (
                <p className="py-6 text-center font-sans text-xs text-muted-foreground">
                  Belum ada output. Klik Run untuk menjalankan npm run dev.
                </p>
              ) : (
                logs.map((entry) => (
                  <div
                    key={entry.id}
                    className={cn(
                      'whitespace-pre-wrap break-words',
                      entry.stream === 'stderr' && 'text-amber-800 dark:text-amber-300',
                      entry.stream === 'system' && 'italic text-muted-foreground',
                      entry.stream === 'stdout' && 'text-foreground',
                    )}
                  >
                    {entry.text || '\u00A0'}
                  </div>
                ))
              )}
            </div>

            {showScrollBottom && logs.length > 0 && (
              <button
                type="button"
                onClick={scrollToBottom}
                className="absolute right-4 bottom-3 inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ArrowDown className="h-3 w-3" aria-hidden="true" />
                <span>Ke bawah</span>
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
