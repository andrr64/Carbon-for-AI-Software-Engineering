import { useState } from 'react';
import { ChevronDown, ChevronRight, Copy, Link2 } from 'lucide-react';
import { generateBuildPagePrompt, generatePageNavigationPrompt } from '@/shared/prompts';
import type { PageToPageEdge } from '@/shared/types';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { InspectorLayout } from './InspectorLayout';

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
  const navPromptText = generatePageNavigationPrompt(project, edge.id);

  const handleCopyNavPrompt = async () => {
    await window.vcmApi.copyText(navPromptText);
    showToast('Prompt Alur (2 Halaman) tersalin');
  };

  const handleCopySinglePagePrompt = async (pageId: string, pageName: string) => {
    const prompt = generateBuildPagePrompt(project, pageId);
    await window.vcmApi.copyText(prompt);
    showToast(`Prompt Build "${pageName}" tersalin`);
  };

  return (
    <InspectorLayout
      icon={<Link2 className="h-4 w-4" />}
      iconBadgeClass="bg-sky-500/12 text-sky-600 dark:text-sky-400"
      typeLabel="Tautan Halaman"
      title={`${srcName} → ${tgtName}`}
      deleteLabel="Hapus tautan ini"
      onDelete={() => deleteEdge(edge.id)}
    >
      <div>
        <Label htmlFor="page-link-label" className="mb-1.5">Label Tautan / Aksi (Opsional)</Label>
        <Input
          id="page-link-label"
          value={edge.label ?? ''}
          onChange={(e) => updatePageLink(edge.id, e.target.value)}
          placeholder="Contoh: Klik tombol Harga, Menu Navbar..."
          className="text-xs"
        />
      </div>

      <div className="space-y-2.5 border-t border-border/70 pt-4">
        <div>
          <Label>Prompt AI</Label>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Salin prompt untuk membangun kedua halaman sekaligus navigasinya.
          </p>
        </div>

        <Button onClick={() => void handleCopyNavPrompt()} className="w-full">
          <Copy className="h-3.5 w-3.5" />
          <span>Salin Prompt Alur (2 Halaman)</span>
        </Button>

        <div className="grid grid-cols-2 gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleCopySinglePagePrompt(edge.source, srcName)}
            className="w-full justify-start truncate text-[11px]"
            title={`Salin prompt halaman ${srcName}`}
          >
            <span className="truncate">Prompt {srcName}</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleCopySinglePagePrompt(edge.target, tgtName)}
            className="w-full justify-start truncate text-[11px]"
            title={`Salin prompt halaman ${tgtName}`}
          >
            <span className="truncate">Prompt {tgtName}</span>
          </Button>
        </div>

        <button
          type="button"
          aria-expanded={showRawPrompt}
          onClick={() => setShowRawPrompt((v) => !v)}
          className="flex w-full cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          {showRawPrompt ? (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Lihat isi prompt</span>
        </button>

        {showRawPrompt && (
          <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-background/60 p-2.5 font-mono text-[11px] leading-relaxed text-foreground">
            {navPromptText}
          </pre>
        )}
      </div>
    </InspectorLayout>
  );
}
