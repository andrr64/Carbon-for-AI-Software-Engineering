import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  FileText,
  Layers,
  Loader2,
} from 'lucide-react';
import { CarbonLogo } from '@/components/CarbonLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { generateBootstrapPrompt } from '../shared/prompts';
import { isStaticStack } from '../shared/stackMode';
import { useProjectStore } from '../store/useProjectStore';

export function TopBar() {
  const {
    folderPath,
    project,
    activeTab,
    syncStatus,
    syncError,
    setActiveTab,
    closeProject,
    showToast,
  } = useProjectStore();

  if (!project) return null;

  const isStatic = isStaticStack(project.prd);
  const pageCount = project.nodes.filter((n) => n.type === 'page').length;
  const sliceEdges = project.edges.filter(
    (e) => e.kind === 'page_to_endpoint' || e.kind === 'page_to_context',
  );
  const doneCount = sliceEdges.filter((e) => e.status === 'done').length;

  const handleCopyBootstrap = async () => {
    const prompt = generateBootstrapPrompt(project);
    await window.vcmApi.copyText(prompt);
    showToast(
      project.prd.language === 'id'
        ? 'Prompt Bootstrap tersalin ke clipboard'
        : 'Bootstrap Prompt copied to clipboard',
    );
  };

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <CarbonLogo size="sm" />
        <Button
          variant="outline"
          size="xs"
          onClick={closeProject}
          title="Kembali ke daftar proyek Carbon"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Proyek</span>
        </Button>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-semibold text-foreground">
              {project.prd.projectName || 'Proyek Tanpa Nama'}
            </h1>
            <Badge variant="secondary" className="uppercase">
              {project.prd.language}
            </Badge>
          </div>
          <p className="truncate text-[11px] text-muted-foreground" title={folderPath ?? ''}>
            {folderPath}
          </p>
        </div>
      </div>

      <nav className="flex items-center gap-1 rounded-lg border border-border bg-background p-1">
        <button
          type="button"
          onClick={() => setActiveTab('prd')}
          className={cn(
            'flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition',
            activeTab === 'prd'
              ? 'bg-card text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <FileText className="h-3.5 w-3.5" />
          <span>Pengaturan PRD</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('canvas')}
          className={cn(
            'flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition',
            activeTab === 'canvas'
              ? 'bg-card text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Kanvas</span>
        </button>
      </nav>

      <div className="flex items-center gap-2.5">
        <div
          className="hidden items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-xs lg:flex"
          title={
            isStatic
              ? 'Mode Static HTML + CSS + JS (1 Layer Browser)'
              : 'Progres jalur fitur Page ke Server'
          }
        >
          {isStatic ? (
            <>
              <span className="font-semibold text-sky-600 dark:text-sky-400">{pageCount}</span>
              <span className="text-muted-foreground">Halaman · Static</span>
            </>
          ) : (
            <>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">{doneCount}</span>
              <span className="text-muted-foreground">/ {sliceEdges.length} Selesai</span>
            </>
          )}
        </div>

        <div className="hidden items-center gap-1.5 text-xs sm:flex">
          {syncStatus === 'saving' && (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />
              <span className="text-amber-600 dark:text-amber-300">Menyimpan...</span>
            </>
          )}
          {syncStatus === 'saved' && (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="text-muted-foreground">Tersimpan</span>
            </>
          )}
          {syncStatus === 'error' && (
            <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400" title={syncError ?? ''}>
              <AlertCircle className="h-3.5 w-3.5" />
              Gagal simpan
            </span>
          )}
        </div>

        <ThemeToggle />

        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleCopyBootstrap()}
          title="Salin prompt inisialisasi proyek untuk dipakai sekali di awal"
        >
          <Copy className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="hidden md:inline">Salin Prompt Bootstrap</span>
        </Button>
      </div>
    </header>
  );
}
