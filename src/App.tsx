import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useDevRunnerStore } from '@/store/useDevRunnerStore';
import { useProjectStore } from '@/store/useProjectStore';
import { useThemeStore } from '@/store/useThemeStore';
import { Button } from '@/components/ui/button';
import { AboutModal } from '@/components/AboutModal';
import { CanvasWorkspace } from '@/components/CanvasWorkspace';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { DevConsolePanel } from '@/components/DevConsolePanel';
import { SetupPrdTab } from '@/components/SetupPrdTab';
import { TopBar } from '@/components/TopBar';
import { WelcomeScreen } from '@/components/WelcomeScreen';

export function App() {
  const {
    folderPath,
    hasProject,
    activeTab,
    syncErrorCode,
    syncError,
    toastMessage,
    loadRecentProjects,
    reloadCurrentProjectFromDisk,
    flushPendingSync,
    flushIfPending,
    showToast,
  } = useProjectStore(
    useShallow((s) => ({
      folderPath: s.folderPath,
      hasProject: Boolean(s.project),
      activeTab: s.activeTab,
      syncErrorCode: s.syncErrorCode,
      syncError: s.syncError,
      toastMessage: s.toastMessage,
      loadRecentProjects: s.loadRecentProjects,
      reloadCurrentProjectFromDisk: s.reloadCurrentProjectFromDisk,
      flushPendingSync: s.flushPendingSync,
      flushIfPending: s.flushIfPending,
      showToast: s.showToast,
    })),
  );
  const [aboutOpen, setAboutOpen] = useState(false);
  // Ensure theme store initializes DOM class on mount
  useThemeStore((s) => s.theme);

  useEffect(() => {
    void loadRecentProjects();
    void useDevRunnerStore.getState().refreshRunningProcesses();
  }, [loadRecentProjects]);

  useEffect(() => {
    if (!window.vcmApi?.onOpenAbout) return;
    return window.vcmApi.onOpenAbout(() => setAboutOpen(true));
  }, []);

  useEffect(() => {
    const devStore = useDevRunnerStore.getState();
    if (!folderPath) {
      devStore.reset();
      return;
    }
    void devStore.syncStatus(folderPath);
    if (!window.vcmApi?.onDevLog || !window.vcmApi?.onDevStatus) return;
    const unsubLog = window.vcmApi.onDevLog(({ folderPath: logFolder, entries }) => {
      useDevRunnerStore.getState().appendLogEntries(logFolder, entries);
    });
    const unsubStatus = window.vcmApi.onDevStatus((snapshot) => {
      useDevRunnerStore.getState().applySnapshot(snapshot);
    });
    return () => {
      unsubLog();
      unsubStatus();
    };
  }, [folderPath]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      void flushIfPending();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushIfPending();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [flushIfPending]);

  const handleReloadFromDisk = async () => {
    const ok = await reloadCurrentProjectFromDisk();
    if (ok) showToast('Proyek dimuat ulang dari disk');
  };

  const handleForceOverwrite = async () => {
    const ok = await flushPendingSync({ forceOverwrite: true });
    if (ok) showToast('File proyek diperbarui dengan versi kanvas saat ini');
  };

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground">
      {!hasProject ? (
        <WelcomeScreen onOpenAbout={() => setAboutOpen(true)} />
      ) : (
        <>
          <TopBar onOpenAbout={() => setAboutOpen(true)} />
          {syncErrorCode === 'EXTERNAL_CHANGE' && (
            <div
              role="alert"
              className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-500/40 bg-amber-500/12 px-4 py-2 text-xs text-amber-950 dark:text-amber-100"
            >
              <div className="flex min-w-0 items-center gap-2">
                <AlertTriangle
                  className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
                  aria-hidden="true"
                />
                <span className="min-w-0">
                  {syncError ??
                    'File .carbon/project.json berubah dari luar. Simpan otomatis ditahan sementara agar tidak menimpa perubahan tersebut.'}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  size="xs"
                  onClick={() => void handleReloadFromDisk()}
                >
                  Muat Ulang dari Disk
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => void handleForceOverwrite()}
                >
                  Timpa dengan Versi Kanvas
                </Button>
              </div>
            </div>
          )}
          <main className="min-h-0 flex-1 overflow-hidden">
            {activeTab === 'prd' ? <SetupPrdTab /> : <CanvasWorkspace />}
          </main>
          <DevConsolePanel />
        </>
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      <ConfirmDeleteModal />
      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}

export default App;
