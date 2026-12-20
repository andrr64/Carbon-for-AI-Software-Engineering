import { AlertTriangle, FolderOpen, History, Trash2, X } from 'lucide-react';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CarbonLogo } from '@/components/CarbonLogo';
import { ThemeToggle } from '@/components/ThemeToggle';

export function WelcomeScreen() {
  const {
    recentProjects,
    openError,
    pickAndOpenProject,
    openProject,
    removeRecent,
    clearOpenError,
  } = useProjectStore();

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

          <ThemeToggle />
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
          <div className="mb-3 flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <History className="h-3.5 w-3.5" />
            <span>Proyek Terakhir</span>
          </div>

          {recentProjects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              Belum ada riwayat proyek. Pilih folder kosong di atas untuk memulai.
            </div>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {recentProjects.map((item) => (
                <div
                  key={item.folderPath}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/80 px-4 py-2.5 transition hover:border-ring"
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
