import { useMemo } from 'react';
import { Copy, Link2 } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import {
  buildPageContextMap,
  resolvePageContextPrefix,
  resolvePageHierarchy,
} from '@/shared/pageRoutes';
import { generateBuildPagePrompt, generatePageNavigationPrompt } from '@/shared/prompts';
import type {
  PageNodeData,
  PageToPageContextEdge,
  PageToPageEdge,
  VcmNode,
} from '@/shared/types';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { InspectorDisclosure } from './InspectorDisclosure';
import { InspectorCard, InspectorLayout } from './InspectorLayout';

interface PageLinkInspectorProps {
  edge: PageToPageEdge | PageToPageContextEdge;
}

export function PageLinkInspector({ edge }: PageLinkInspectorProps) {
  const { project, updatePageLink, setPageLinkChildRoute, deleteEdge, showToast } =
    useProjectStore(
      useShallow((s) => ({
        project: s.project,
        updatePageLink: s.updatePageLink,
        setPageLinkChildRoute: s.setPageLinkChildRoute,
        deleteEdge: s.deleteEdge,
        showToast: s.showToast,
      })),
    );

  const navPromptText = useMemo(
    () => (project ? generatePageNavigationPrompt(project, edge.id) : ''),
    [project, edge.id],
  );
  const pageContextMap = useMemo(
    () => (project ? buildPageContextMap(project.nodes) : new Map()),
    [project?.nodes],
  );
  const pageRouteMap = useMemo(
    () => (project ? resolvePageHierarchy(project.nodes) : new Map()),
    [project?.nodes],
  );

  if (!project) return null;

  const isContextTarget = edge.kind === 'page_to_page_context';
  const sourceNode = project.nodes.find((n) => n.id === edge.source);
  const targetNode = project.nodes.find((n) => n.id === edge.target);
  const srcName = sourceNode?.data.name ?? 'Halaman Asal';
  const tgtName = targetNode?.data.name ?? (isContextTarget ? 'Grup Halaman' : 'Halaman Tujuan');

  const targetContext = isContextTarget ? pageContextMap.get(edge.target) : undefined;
  const targetPrefix = targetContext ? resolvePageContextPrefix(targetContext.data) : null;
  const isChildRoute = edge.kind === 'page_to_page' && Boolean(edge.isChildRoute);
  const targetResolvedUrl = !isContextTarget ? (pageRouteMap.get(edge.target)?.fullUrl ?? '/') : null;
  const childPages = isContextTarget
    ? project.nodes.filter(
        (n): n is VcmNode<PageNodeData> =>
          n.type === 'page' && n.data.pageContextId === edge.target,
      )
    : [];

  const handleCopyNavPrompt = async () => {
    await window.vcmApi.copyText(navPromptText);
    showToast(isContextTarget ? 'Perintah alur ke grup halaman tersalin' : 'Perintah alur (2 halaman) tersalin');
  };

  const handleCopySinglePagePrompt = async (pageId: string, pageName: string) => {
    const prompt = generateBuildPagePrompt(project, pageId);
    await window.vcmApi.copyText(prompt);
    showToast(`Perintah buat "${pageName}" tersalin`);
  };

  return (
    <InspectorLayout
      icon={<Link2 className="h-4 w-4" aria-hidden="true" />}
      iconBadgeClass="bg-sky-500/12 text-sky-600 dark:text-sky-400"
      typeLabel={isContextTarget ? 'Pindah ke Grup Halaman' : 'Pindah Halaman'}
      title={`${srcName} → ${tgtName}`}
      scrollResetKey={edge.id}
      primaryActionLabel={isContextTarget ? 'Salin Prompt Alur' : 'Salin Prompt Alur (2 Halaman)'}
      onPrimaryAction={() => void handleCopyNavPrompt()}
      deleteLabel="Hapus tautan ini"
      deleteConfirmTitle="Hapus tautan halaman ini?"
      deleteConfirmDescription={`Hubungan dari "${srcName}" ke "${tgtName}" akan dilepas.`}
      onDelete={() => deleteEdge(edge.id)}
    >
      <InspectorCard>
        {isContextTarget && (
          <div className="space-y-3 border-b border-border/70 pb-4 text-[13px]">
            <div>
              <span className="text-xs text-muted-foreground">Dari Halaman</span>
              <p className="font-medium text-foreground">{srcName}</p>
            </div>

            <div>
              <span className="text-xs text-muted-foreground">Ke Grup Halaman</span>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <p className="font-medium text-foreground">{tgtName}</p>
                {targetPrefix && (
                  <span className="rounded bg-sky-500/12 px-1.5 py-0.5 font-mono text-xs font-medium text-sky-700 dark:text-sky-300">
                    /{targetPrefix}
                  </span>
                )}
              </div>
              {childPages.length > 0 ? (
                <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                  {childPages.map((pg) => (
                    <li key={pg.id} className="flex items-center justify-between gap-2">
                      <span className="truncate text-foreground/85">{pg.data.name}</span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {pageRouteMap.get(pg.id)?.fullUrl ?? '/'}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">
                  Belum ada halaman di dalam grup ini.
                </p>
              )}
            </div>
          </div>
        )}

        {!isContextTarget && (
          <div className="space-y-2.5 border-b border-border/70 pb-4">
            <Label className="text-xs">Jenis hubungan</Label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={!isChildRoute}
                onClick={() => setPageLinkChildRoute(edge.id, false)}
                className={cn(
                  'cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  !isChildRoute
                    ? 'border-sky-500/80 bg-sky-500/10 text-foreground dark:border-sky-400/70 dark:bg-sky-400/15'
                    : 'border-border bg-secondary/25 text-muted-foreground hover:border-ring hover:text-foreground',
                )}
              >
                Navigasi biasa
              </button>
              <button
                type="button"
                aria-pressed={isChildRoute}
                onClick={() => setPageLinkChildRoute(edge.id, true)}
                className={cn(
                  'cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isChildRoute
                    ? 'border-sky-500/80 bg-sky-500/10 text-foreground dark:border-sky-400/70 dark:bg-sky-400/15'
                    : 'border-border bg-secondary/25 text-muted-foreground hover:border-ring hover:text-foreground',
                )}
              >
                Sub-halaman (Anak)
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Alamat tujuan:{' '}
              <code className="font-mono font-semibold text-foreground">{targetResolvedUrl}</code>
            </p>
          </div>
        )}

        <div>
          <Label htmlFor="page-link-label" className="mb-1.5">
            {isContextTarget
              ? 'Kapan pindah ke grup ini? (opsional)'
              : 'Kapan pindah halaman? (opsional)'}
          </Label>
          <Input
            id="page-link-label"
            value={edge.label ?? ''}
            onChange={(e) => updatePageLink(edge.id, e.target.value)}
            placeholder={
              isContextTarget
                ? 'Mis. Setelah login, atau dari menu atas'
                : 'Mis. Saat tombol Beli diklik, atau dari menu atas'
            }
          />
        </div>
      </InspectorCard>

      <InspectorCard>
        <div>
          <Label>Perintah AI</Label>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {isContextTarget
              ? 'Salin perintah ini untuk menghubungkan halaman asal ke grup halaman tujuan.'
              : 'Salin perintah ini untuk membuat kedua halaman beserta tautannya.'}
          </p>
        </div>

        <Button onClick={() => void handleCopyNavPrompt()} className="w-full">
          <Copy className="h-4 w-4" aria-hidden="true" />
          <span>
            {isContextTarget ? 'Salin Perintah Alur' : 'Salin Perintah Alur (2 Halaman)'}
          </span>
        </Button>

        {isContextTarget ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleCopySinglePagePrompt(edge.source, srcName)}
            className="w-full justify-start truncate text-xs"
            title={`Salin perintah halaman ${srcName}`}
          >
            <span className="truncate">{srcName}</span>
          </Button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleCopySinglePagePrompt(edge.source, srcName)}
              className="w-full justify-start truncate text-xs"
              title={`Salin perintah halaman ${srcName}`}
            >
              <span className="truncate">{srcName}</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleCopySinglePagePrompt(edge.target, tgtName)}
              className="w-full justify-start truncate text-xs"
              title={`Salin perintah halaman ${tgtName}`}
            >
              <span className="truncate">{tgtName}</span>
            </Button>
          </div>
        )}

        <InspectorDisclosure title="Lihat isi perintah">
          <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-background/60 p-3 font-mono text-xs leading-relaxed text-foreground">
            {navPromptText}
          </pre>
        </InspectorDisclosure>
      </InspectorCard>
    </InspectorLayout>
  );
}
