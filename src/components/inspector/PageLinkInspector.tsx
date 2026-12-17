import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Copy,
  Link2,
  Trash2,
} from 'lucide-react';
import {
  generateDesignPrompt,
  generatePageNavigationPrompt,
  generateStaticPagePrompt,
} from '@/shared/prompts';
import { isStaticStack } from '@/shared/stackMode';
import type { PageToPageEdge } from '@/shared/types';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PropertyStepDeck, type PropertyStepItem } from './PropertyStepDeck';

interface PageLinkInspectorProps {
  edge: PageToPageEdge;
}

export function PageLinkInspector({ edge }: PageLinkInspectorProps) {
  const { project, updatePageLink, deleteEdge, showToast } = useProjectStore();
  const [showRawPrompt, setShowRawPrompt] = useState(false);

  if (!project) return null;

  const sourceNode = project.nodes.find((n) => n.id === edge.source);
  const targetNode = project.nodes.find((n) => n.id === edge.target);
  const srcName = sourceNode?.data.name ?? 'Halaman Asal';
  const tgtName = targetNode?.data.name ?? 'Halaman Tujuan';
  const isStatic = isStaticStack(project.prd);
  const navPromptText = generatePageNavigationPrompt(project, edge.id);

  const handleCopyNavPrompt = async () => {
    await window.vcmApi.copyText(navPromptText);
    showToast(
      project.prd.language === 'id'
        ? 'Prompt Alur (2 Halaman) tersalin'
        : 'Page Navigation Prompt copied',
    );
  };

  const handleCopySinglePagePrompt = async (pageId: string, pageName: string) => {
    const prompt = isStatic
      ? generateStaticPagePrompt(project, pageId)
      : generateDesignPrompt(project, pageId, 'png');
    await window.vcmApi.copyText(prompt);
    showToast(`Prompt "${pageName}" tersalin`);
  };

  const steps: PropertyStepItem[] = [
    {
      id: 'navigation',
      shortTitle: 'Navigasi',
      tag: 'Navigasi',
      title: 'Alur Perpindahan Halaman',
      description: 'Tentukan label tombol, tautan, atau aksi yang memicu perpindahan ke halaman tujuan.',
      content: (
        <>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs">
            <span className="truncate font-semibold text-sky-700 dark:text-sky-300">{srcName}</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate font-semibold text-sky-700 dark:text-sky-300">{tgtName}</span>
          </div>

          <div>
            <Label className="mb-1.5">Label Tautan / Aksi (Opsional)</Label>
            <Input
              value={edge.label ?? ''}
              onChange={(e) => updatePageLink(edge.id, e.target.value)}
              placeholder="Contoh: Klik tombol Harga, Menu Navbar..."
              className="text-xs"
            />
          </div>
        </>
      ),
    },
    {
      id: 'ai-prompt',
      shortTitle: 'Prompt AI',
      tag: 'Aksi AI',
      title: 'Salin Prompt Koneksi Halaman',
      description: 'Salin prompt untuk membangun kedua halaman sekaligus menghubungkan navigasinya.',
      content: (
        <>
          <Button onClick={() => void handleCopyNavPrompt()} className="w-full">
            <Copy className="h-3.5 w-3.5" />
            <span>Salin Prompt Alur (2 Halaman)</span>
          </Button>

          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleCopySinglePagePrompt(edge.source, srcName)}
              className="w-full justify-start truncate text-[11px]"
              title={`Salin prompt halaman ${srcName}`}
            >
              <Copy className="h-3 w-3 shrink-0" />
              <span className="truncate">Prompt {srcName}</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleCopySinglePagePrompt(edge.target, tgtName)}
              className="w-full justify-start truncate text-[11px]"
              title={`Salin prompt halaman ${tgtName}`}
            >
              <Copy className="h-3 w-3 shrink-0" />
              <span className="truncate">Prompt {tgtName}</span>
            </Button>
          </div>

          <button
            type="button"
            onClick={() => setShowRawPrompt((v) => !v)}
            className="flex w-full cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            {showRawPrompt ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            <span>Lihat isi prompt lengkap</span>
          </button>

          {showRawPrompt && (
            <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-card p-2.5 font-mono text-[11px] leading-relaxed text-foreground">
              {navPromptText}
            </pre>
          )}
        </>
      ),
    },
  ];

  return (
    <PropertyStepDeck
      resetKey={edge.id}
      header={
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          <h2 className="text-sm font-semibold text-foreground">Navigasi Antar-Halaman</h2>
        </div>
      }
      steps={steps}
      footer={
        <Button
          variant="outline"
          onClick={() => deleteEdge(edge.id)}
          className="w-full border-rose-500/30 text-rose-600 hover:bg-rose-500/10 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Hapus Tautan Halaman Ini</span>
        </Button>
      }
    />
  );
}
