import { AlertTriangle, FolderOpen, History, Info, Square, Trash2, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useDevRunnerStore } from '@/store/useDevRunnerStore';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CarbonLogo } from '@/components/CarbonLogo';
import { ThemeToggle } from '@/components/ThemeToggle';

interface WelcomeScreenProps {
  onOpenAbout?: () => void;
}

export function WelcomeScreen({ onOpenAbout }: WelcomeScreenProps) {
  const {
    recentProjects,
    openError,
    pickAndOpenProject,
    openProject,
    removeRecent,
    clearOpenError,
  } = useProjectStore(
    useShallow((s) => ({
      recentProjects: s.recentProjects,
      openError: s.openError,
      pickAndOpenProject: s.pickAndOpenProject,
      openProject: s.openProject,
      removeRecent: s.removeRecent,
      clearOpenError: s.clearOpenError,
    })),
  );
  const {
    runningProcesses,
    isBusy: devBusy,
    killTrackedProcess,
    killAllTrackedProcesses,
  } = useDevRunnerStore(
    useShallow((s) => ({
      runningProcesses: s.runningProcesses,
      isBusy: s.isBusy,
      killTrackedProcess: s.killTrackedProcess,
      killAllTrackedProcesses: s.killAllTrackedProcesses,
    })),
  );

  return (
    <div className="carbon-backdrop flex h-full w-full items-center justify-center p-6 text-foreground">
      <Card className="w-full max-w-2xl p-8 shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <CarbonLogo size="lg" />
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground">
                Carbon
              </h1>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Rancang halaman, proses server, dan tabel data dalam satu kanvas visual untuk AI Coding Agent.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenAbout && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenAbout}
                aria-label="Tentang Carbon"
                title="Tentang Carbon"
                className="h-8 gap-1.5 px-2.5 text-xs"
              >
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
                <span>About</span>
              </Button>
            )}
            <ThemeToggle />
          </div>
        </div>

        {openError && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <div className="flex-1 text-xs leading-relaxed">
              <p className="font-semibold">Gagal membuka folder proyek</p>
              <p className="mt-0.5 opacity-90">{openError}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={clearOpenError}
              className="h-7 w-7 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
              aria-label="Tutup peringatan"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}

        <CardContent className="-mx-8 mt-6 flex flex-col justify-between gap-4 border-y border-border bg-secondary/40 px-8 py-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-foreground">Mulai atau lanjutkan proyek</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Pilih folder kosong untuk proyek baru, atau buka folder proyek Carbon yang sudah ada.
            </p>
          </div>
          <Button onClick={() => void pickAndOpenProject()} className="shrink-0">
            <FolderOpen className="h-4 w-4" aria-hidden="true" />
            <span>Pilih Folder Proyek</span>
          </Button>
        </CardContent>

        <div className="mt-7">
          {runningProcesses.length > 0 && (
            <div
              role="status"
              className="mb-5 space-y-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-950 dark:text-amber-100"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  {runningProcesses.length} server dev masih berjalan di latar belakang
                </span>
                {runningProcesses.length > 1 && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    disabled={devBusy}
                    onClick={() => void killAllTrackedProcesses()}
                    className="gap-1 text-red-600 dark:text-red-400"
                  >
                    <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                    <span>Hentikan Semua</span>
                  </Button>
                )}
              </div>
              <div className="space-y-1.5">
                {runningProcesses.map((proc) => (
                  <div
                    key={proc.pid}
                    className="flex items-center justify-between gap-2 rounded-lg bg-card/85 px-3 py-2 text-foreground"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-medium">{proc.projectName}</span>
                      <span className="ml-2 font-mono text-[11px] text-muted-foreground">
                        PID {proc.pid}
                        {proc.port ? ` :${proc.port}` : ''}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      disabled={devBusy}
                      onClick={() => void killTrackedProcess(proc.pid)}
                      className="shrink-0 gap-1 text-red-600 dark:text-red-400"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                      <span>Hentikan</span>
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mb-3 flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <History className="h-3.5 w-3.5" />
            <span>Proyek Terakhir</span>
          </div>

          {recentProjects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              Belum ada riwayat proyek. Pilih folder kosong di atas untuk memulai.
            </div>
          ) : (
            <div className="max-h-64 divide-y divide-border overflow-y-auto rounded-[14px] border border-black/[0.06] bg-card dark:border-white/[0.09]">
              {recentProjects.map((item) => (
                <div
                  key={item.folderPath}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-secondary/60"
                >
                  <button
                    type="button"
                    onClick={() => void openProject(item.folderPath)}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <p className="truncate text-sm font-medium text-foreground">{item.projectName}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{item.folderPath}</p>
                  </button>
                  <span className="hidden text-[11px] text-muted-foreground sm:inline">
                    {new Date(item.lastOpenedAt).toLocaleDateString('id-ID')}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => void removeRecent(item.folderPath)}
                    className="h-7 w-7 hover:text-rose-600 dark:hover:text-rose-400"
                    aria-label={`Hapus ${item.projectName} dari proyek terakhir`}
                    title="Hapus dari daftar terakhir"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
