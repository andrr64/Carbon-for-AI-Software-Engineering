import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  GitBranch,
  History,
  Info,
  Layers,
  Loader2,
  Play,
  Redo2,
  RotateCw,
  Square,
  Terminal,
  Undo2,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { generateStackMigrationSteps } from '@/shared/migrationPrompts';
import { generateBootstrapPrompt } from '@/shared/prompts';
import { isStaticStack } from '@/shared/stackMode';
import type { GitRepoStatus } from '@/shared/types';
import { cn } from '@/lib/utils';
import { useDevRunnerStore } from '@/store/useDevRunnerStore';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { CarbonLogo } from '@/components/CarbonLogo';
import { GitPanelDrawer } from '@/components/GitPanelDrawer';
import { ProjectHistoryModal } from '@/components/ProjectHistoryModal';
import { StackMigrationModal } from '@/components/StackMigrationModal';
import { ThemeToggle } from '@/components/ThemeToggle';

interface TopBarProps {
  onOpenAbout?: () => void;
}

export function TopBar({ onOpenAbout }: TopBarProps) {
  const {
    folderPath,
    project,
    activeTab,
    syncStatus,
    syncError,
    canUndo,
    canRedo,
    pendingDelete,
    migrationModalOpen,
    setActiveTab,
    setMigrationModalOpen,
    undo,
    redo,
    closeProject,
    showToast,
  } = useProjectStore(
    useShallow((s) => ({
      folderPath: s.folderPath,
      project: s.project,
      activeTab: s.activeTab,
      syncStatus: s.syncStatus,
      syncError: s.syncError,
      canUndo: s.canUndo,
      canRedo: s.canRedo,
      pendingDelete: s.pendingDelete,
      migrationModalOpen: s.migrationModalOpen,
      setActiveTab: s.setActiveTab,
      setMigrationModalOpen: s.setMigrationModalOpen,
      undo: s.undo,
      redo: s.redo,
      closeProject: s.closeProject,
      showToast: s.showToast,
    })),
  );
  const [historyOpen, setHistoryOpen] = useState(false);
  const [gitOpen, setGitOpen] = useState(false);
  const [gitStatus, setGitStatus] = useState<GitRepoStatus | null>(null);
  const lastGitRefreshAtRef = useRef(0);
  const lastGitFolderRef = useRef<string | null>(null);
  const {
    status: devStatus,
    detectedUrl: devUrl,
    runningProcesses,
    consoleOpen,
    isBusy: devBusy,
    start: startDev,
    stop: stopDev,
    restart: restartDev,
    toggleConsole,
  } = useDevRunnerStore(
    useShallow((s) => ({
      status: s.status,
      detectedUrl: s.detectedUrl,
      runningProcesses: s.runningProcesses,
      consoleOpen: s.consoleOpen,
      isBusy: s.isBusy,
      start: s.start,
      stop: s.stop,
      restart: s.restart,
      toggleConsole: s.toggleConsole,
    })),
  );

  useEffect(() => {
    const isEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target.isContentEditable
      );
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (pendingDelete || isEditable(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (!useProjectStore.getState().canUndo) return;
        e.preventDefault();
        undo();
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        if (!useProjectStore.getState().canRedo) return;
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingDelete, undo, redo]);

  useEffect(() => {
    if (!folderPath || !window.vcmApi?.gitStatus) return;
    if (gitOpen || syncStatus === 'saving') return;
    const isNewFolder = lastGitFolderRef.current !== folderPath;
    const elapsed = Date.now() - lastGitRefreshAtRef.current;
    if (!isNewFolder && elapsed < 5000) return;

    let cancelled = false;
    const delayMs = isNewFolder ? 150 : 350;
    const timer = setTimeout(() => {
      lastGitFolderRef.current = folderPath;
      lastGitRefreshAtRef.current = Date.now();
      void window.vcmApi
        .gitStatus(folderPath)
        .then((res) => {
          if (!cancelled) setGitStatus(res);
        })
        .catch(() => {
          // Ignore background badge refresh errors; drawer displays details.
        });
    }, delayMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [folderPath, syncStatus, gitOpen]);

  const isStatic = project ? isStaticStack(project.prd) : false;
  const migration = project?.stackMigration;
  const migrationSteps = useMemo(
    () => (project && migration ? generateStackMigrationSteps(project, migration.fromStack) : []),
    [project, migration],
  );
  const migrationDoneCount = useMemo(
    () =>
      migration
        ? migrationSteps.filter((s) => migration.completedStepIds.includes(s.id)).length
        : 0,
    [migration, migrationSteps],
  );
  const canvasCounter = useMemo(() => {
    if (!project) return null;
    if (isStatic) {
      const pageCount = project.nodes.filter((n) => n.type === 'page').length;
      return pageCount > 0 ? String(pageCount) : null;
    }
    let total = 0;
    let done = 0;
    for (const edge of project.edges) {
      if (edge.kind === 'page_to_endpoint' || edge.kind === 'page_to_context') {
        total += 1;
        if (edge.status === 'done') done += 1;
      }
    }
    return total > 0 ? `${done}/${total}` : null;
  }, [project, isStatic]);

  if (!project) return null;

  const gitChangeCount = gitStatus?.isRepo ? gitStatus.changes.length : 0;

  const handleCopyBootstrap = async () => {
    const prompt = generateBootstrapPrompt(project);
    await window.vcmApi.copyText(prompt);
    showToast('Prompt Bootstrap tersalin ke clipboard');
  };

  const isDevRunningOrTransition =
    devStatus === 'starting' || devStatus === 'running' || devStatus === 'stopping';
  const orphanDevCount = runningProcesses.filter((p) => !p.managedByCurrentSession).length;
  const hasBackgroundDev = orphanDevCount > 0 || (runningProcesses.length > 0 && !isDevRunningOrTransition);

  const handleRunDev = async () => {
    if (!folderPath) return;
    const res = await startDev(folderPath);
    if (res && !res.ok && res.message) {
      showToast(res.message);
    }
  };

  const handleOpenLocalWebsite = async () => {
    if (!devUrl || !window.vcmApi?.openLocalUrl) return;
    const res = await window.vcmApi.openLocalUrl(devUrl);
    if (!res.ok && res.error) {
      showToast(res.error);
    }
  };

  return (
    <header className="grid h-13 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-b border-border bg-card/85 px-3 backdrop-blur-md">
      <div className="flex min-w-0 items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={closeProject}
          aria-label="Kembali ke daftar proyek"
          title="Kembali ke daftar proyek"
          className="h-8 w-8 shrink-0"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>

        <CarbonLogo size="sm" />

        <h1
          className="truncate text-sm font-semibold text-foreground"
          title={folderPath ?? project.prd.projectName}
        >
          {project.prd.projectName || 'Proyek Tanpa Nama'}
        </h1>

        <div
          role="status"
          aria-live="polite"
          className="flex shrink-0 items-center gap-1 text-xs"
        >
          {syncStatus === 'saving' && (
            <>
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <span className="hidden text-amber-700 sm:inline dark:text-amber-300">
                Menyimpan...
              </span>
            </>
          )}
          {syncStatus === 'saved' && (
            <span
              className="inline-flex items-center text-emerald-700 dark:text-emerald-400"
              title="Semua perubahan tersimpan"
              aria-label="Tersimpan"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}
          {syncStatus === 'error' && (
            <span
              role="alert"
              className="flex items-center gap-1 whitespace-nowrap text-rose-600 dark:text-rose-400"
              title={syncError ?? 'Gagal menyimpan proyek'}
            >
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Gagal simpan</span>
            </span>
          )}
        </div>
      </div>

      <nav
        aria-label="Navigasi utama"
        className="flex shrink-0 items-center gap-0.5 rounded-[9px] bg-muted p-0.5"
      >
        <button
          type="button"
          onClick={() => setActiveTab('prd')}
          aria-current={activeTab === 'prd' ? 'page' : undefined}
          className={cn(
            'flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[7px] px-3 py-1 text-xs font-medium transition',
            activeTab === 'prd'
              ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.10)] dark:bg-[#3a3a3c]'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>PRD</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('canvas')}
          aria-current={activeTab === 'canvas' ? 'page' : undefined}
          className={cn(
            'flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[7px] px-3 py-1 text-xs font-medium transition',
            activeTab === 'canvas'
              ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.10)] dark:bg-[#3a3a3c]'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Kanvas</span>
          {canvasCounter && (
            <span className="font-mono text-[10px] text-muted-foreground">
              {canvasCounter}
            </span>
          )}
        </button>
      </nav>

      <div className="flex shrink-0 items-center justify-end gap-1.5">
        {migration && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setMigrationModalOpen(true)}
            aria-label={`Buka prompt migrasi (${migrationDoneCount} dari ${migrationSteps.length} selesai)`}
            title={`Buka daftar prompt migrasi dari ${migration.fromStack} ke ${migration.toStack}`}
            className="whitespace-nowrap border-amber-500/40 bg-amber-500/10 text-amber-900 hover:bg-amber-500/15 dark:text-amber-200"
          >
            <ArrowRightLeft
              className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400"
              aria-hidden="true"
            />
            <span className="hidden sm:inline">
              Migrasi {migrationDoneCount}/{migrationSteps.length}
            </span>
          </Button>
        )}

        <div
          role="group"
          aria-label="Riwayat perubahan kanvas"
          className="flex shrink-0 items-center rounded-[9px] bg-secondary p-0.5"
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={!canUndo}
            onClick={undo}
            aria-label="Urungkan perubahan"
            title="Urungkan (Ctrl+Z)"
            className="h-7 w-7 rounded-[7px]"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={!canRedo}
            onClick={redo}
            aria-label="Ulangi perubahan"
            title="Ulangi (Ctrl+Y)"
            className="h-7 w-7 rounded-[7px]"
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>

        <div
          role="group"
          aria-label="Kontrol server pengembangan"
          className="flex shrink-0 items-center gap-0.5 rounded-[9px] bg-secondary p-0.5"
        >
          {!isDevRunningOrTransition ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!folderPath || devBusy}
              onClick={() => void handleRunDev()}
              aria-label="Jalankan npm run dev"
              title="Jalankan npm run dev"
              className="h-7 gap-1 rounded-[7px] px-2 text-emerald-700 hover:bg-emerald-500/10 hover:text-emerald-800 dark:text-emerald-300 dark:hover:text-emerald-200"
            >
              <Play className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
              <span className="hidden xl:inline">Run</span>
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!folderPath || devBusy || devStatus === 'stopping'}
                onClick={() => folderPath && void stopDev(folderPath)}
                aria-label="Hentikan server"
                title="Hentikan server (Stop)"
                className="h-7 gap-1 rounded-[7px] px-2 text-red-600 hover:bg-red-500/10 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
              >
                <Square className="h-3 w-3 shrink-0 fill-current" aria-hidden="true" />
                <span className="hidden xl:inline">Stop</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={!folderPath || devBusy || devStatus === 'stopping'}
                onClick={() => folderPath && void restartDev(folderPath)}
                aria-label="Restart server"
                title="Restart (npm run dev)"
                className="h-7 w-7 rounded-[7px]"
              >
                <RotateCw
                  className={cn('h-3.5 w-3.5', devBusy && 'animate-spin')}
                  aria-hidden="true"
                />
              </Button>
              {devUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleOpenLocalWebsite()}
                  aria-label={`Buka website ${devUrl}`}
                  title={`Buka website (${devUrl})`}
                  className="h-7 gap-1 rounded-[7px] px-2 text-sky-700 hover:bg-sky-500/10 hover:text-sky-800 dark:text-sky-300 dark:hover:text-sky-200"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden xl:inline">Buka Web</span>
                </Button>
              )}
            </>
          )}

          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-pressed={consoleOpen}
            onClick={toggleConsole}
            aria-label={consoleOpen ? 'Sembunyikan Console' : 'Tampilkan Console'}
            title={
              hasBackgroundDev
                ? `Ada ${runningProcesses.length} proses dev masih berjalan di latar belakang. Klik untuk lihat & hentikan`
                : consoleOpen
                  ? 'Sembunyikan Console'
                  : 'Tampilkan Console'
            }
            className={cn(
              'relative h-7 w-7 rounded-[7px]',
              consoleOpen
                ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.10)] dark:bg-[#3a3a3c]'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
            {devStatus === 'error' ? (
              <span
                aria-hidden="true"
                className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-red-500"
              />
            ) : hasBackgroundDev ? (
              <span
                aria-hidden="true"
                className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-amber-500"
              />
            ) : devStatus === 'running' ? (
              <span
                aria-hidden="true"
                className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-emerald-500"
              />
            ) : null}
          </Button>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => void handleCopyBootstrap()}
          aria-label="Salin Prompt Bootstrap"
          title={
            migration
              ? 'Salin prompt bootstrap (mode migrasi aktif, halaman lama tetap dipertahankan)'
              : 'Salin prompt inisialisasi proyek untuk dipakai sekali di awal'
          }
          className="whitespace-nowrap"
        >
          <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="hidden md:inline">Prompt Bootstrap</span>
        </Button>

        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border" />

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setGitOpen(true)}
          title={
            gitStatus?.isRepo
              ? `Git (${gitStatus.branch}${gitChangeCount > 0 ? `, ${gitChangeCount} perubahan` : ''})`
              : 'Buka panel Git (Commit, Push, Revert, Rollback)'
          }
          aria-label={
            gitChangeCount > 0
              ? `Buka panel Git (${gitChangeCount} perubahan belum disimpan)`
              : 'Buka panel Git'
          }
          className="h-8 gap-1 px-2 text-muted-foreground hover:text-foreground"
        >
          <GitBranch className="h-4 w-4 shrink-0" aria-hidden="true" />
          {gitChangeCount > 0 && (
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-amber-800 dark:text-amber-200">
              {gitChangeCount}
            </span>
          )}
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setHistoryOpen(true)}
          title="Riwayat konsistensi proyek"
          aria-label="Riwayat proyek"
          className="h-8 w-8 shrink-0"
        >
          <History className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </Button>

        {onOpenAbout && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onOpenAbout}
            title="Tentang Carbon"
            aria-label="Tentang Carbon"
            className="h-8 w-8 shrink-0"
          >
            <Info className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </Button>
        )}

        <ThemeToggle compact />
      </div>

      {migrationModalOpen && <StackMigrationModal />}
      {gitOpen && (
        <GitPanelDrawer
          open={gitOpen}
          onClose={() => {
            lastGitRefreshAtRef.current = Date.now();
            setGitOpen(false);
          }}
          onStatusChange={setGitStatus}
        />
      )}
      {historyOpen && (
        <ProjectHistoryModal open={historyOpen} onClose={() => setHistoryOpen(false)} />
      )}
    </header>
  );
}
