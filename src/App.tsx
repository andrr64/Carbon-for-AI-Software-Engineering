import { useEffect } from 'react';
import { useProjectStore } from '@/store/useProjectStore';
import { useThemeStore } from '@/store/useThemeStore';
import { CanvasWorkspace } from '@/components/CanvasWorkspace';
import { SetupPrdTab } from '@/components/SetupPrdTab';
import { TopBar } from '@/components/TopBar';
import { WelcomeScreen } from '@/components/WelcomeScreen';

export function App() {
  const { project, activeTab, toastMessage, loadRecentProjects } = useProjectStore();
  // Ensure theme store initializes DOM class on mount
  useThemeStore((s) => s.theme);

  useEffect(() => {
    void loadRecentProjects();
  }, [loadRecentProjects]);

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground">
      {!project ? (
        <WelcomeScreen />
      ) : (
        <>
          <TopBar />
          <main className="min-h-0 flex-1 overflow-hidden">
            {activeTab === 'prd' ? <SetupPrdTab /> : <CanvasWorkspace />}
          </main>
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
    </div>
  );
}

export default App;
