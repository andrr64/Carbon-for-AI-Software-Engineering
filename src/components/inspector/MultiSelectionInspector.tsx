import { useMemo } from 'react';
import {
  Box,
  CheckCircle2,
  Clock,
  Database,
  FolderKanban,
  Layers,
  Monitor,
  Server,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { resolveBoundedContextPrefix, resolveEndpointHierarchy } from '@/shared/endpointRoutes';
import { resolvePageContextPrefix, resolvePageHierarchy } from '@/shared/pageRoutes';
import { generateMultiNodePrompt } from '@/shared/prompts';
import { isStaticStack } from '@/shared/stackMode';
import type { VcmNode, VcmNodeType } from '@/shared/types';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { InspectorDisclosure } from './InspectorDisclosure';
import { InspectorCard, InspectorLayout } from './InspectorLayout';

interface MultiSelectionInspectorProps {
  nodeIds: string[];
}

const NODE_TYPE_META: Record<
  VcmNodeType,
  { label: string; badgeClass: string; Icon: typeof Monitor }
> = {
  page: {
    label: 'Halaman',
    badgeClass: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
    Icon: Monitor,
  },
  page_context: {
    label: 'Konteks Halaman',
    badgeClass: 'bg-sky-600/12 text-sky-800 dark:text-sky-200',
    Icon: FolderKanban,
  },
  bounded_context: {
    label: 'Konteks Server',
    badgeClass: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
    Icon: Box,
  },
  endpoint: {
    label: 'Proses Server',
    badgeClass: 'bg-violet-500/12 text-violet-700 dark:text-violet-300',
    Icon: Server,
  },
  database: {
    label: 'Tabel Data',
    badgeClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    Icon: Database,
  },
};

function isTrackable(node: VcmNode): boolean {
  return (
    node.type === 'page' ||
    node.type === 'page_context' ||
    node.type === 'bounded_context' ||
    node.type === 'endpoint'
  );
}

export function MultiSelectionInspector({ nodeIds }: MultiSelectionInspectorProps) {
  const {
    project,
    toggleNodeSelection,
    setSelection,
    setNodesSyncStatus,
    deleteNodes,
    showToast,
  } = useProjectStore(
    useShallow((s) => ({
      project: s.project,
      toggleNodeSelection: s.toggleNodeSelection,
      setSelection: s.setSelection,
      setNodesSyncStatus: s.setNodesSyncStatus,
      deleteNodes: s.deleteNodes,
      showToast: s.showToast,
    })),
  );

  const staticMode = project ? isStaticStack(project.prd) : false;
  const selectedNodes = useMemo(() => {
    if (!project) return [];
    const nodeMap = new Map(project.nodes.map((n) => [n.id, n]));
    return nodeIds
      .map((id) => nodeMap.get(id))
      .filter((n): n is VcmNode => {
        if (!n) return false;
        if (staticMode && n.type !== 'page' && n.type !== 'page_context') return false;
        return true;
      });
  }, [project, nodeIds, staticMode]);

  const pageRouteMap = useMemo(
    () => (project ? resolvePageHierarchy(project.nodes) : new Map()),
    [project?.nodes],
  );
  const endpointRouteMap = useMemo(
    () => (project ? resolveEndpointHierarchy(project.nodes) : new Map()),
    [project?.nodes],
  );
  const multiPromptText = useMemo(
    () =>
      project && selectedNodes.length > 0
        ? generateMultiNodePrompt(
            project,
            selectedNodes.map((n) => n.id),
          )
        : '',
    [project, selectedNodes],
  );

  if (!project || selectedNodes.length === 0) return null;

  const pendingTrackableIds = selectedNodes
    .filter((n) => isTrackable(n) && (n.data as { syncStatus?: string }).syncStatus !== 'synced')
    .map((n) => n.id);

  const handleCopyMultiPrompt = async () => {
    if (!multiPromptText) return;
    await window.vcmApi.copyText(multiPromptText);
    showToast(`Prompt gabungan (${selectedNodes.length} elemen) tersalin`);
  };

  const getSubPath = (node: VcmNode): string | null => {
    if (node.type === 'page') return pageRouteMap.get(node.id)?.fullUrl ?? '/';
    if (node.type === 'page_context') return `/${resolvePageContextPrefix(node.data)}`;
    if (node.type === 'bounded_context') return `/api/${resolveBoundedContextPrefix(node.data)}`;
    if (node.type === 'endpoint') return endpointRouteMap.get(node.id)?.fullPath ?? '/api';
    return null;
  };

  const pageCount = selectedNodes.filter((n) => n.type === 'page').length;
  const totalImages = selectedNodes.reduce(
    (acc, n) => acc + (n.type === 'page' ? n.data.images.length : 0),
    0,
  );
  const deleteDescParts = [
    `${selectedNodes.length} elemen terpilih akan dihapus dari kanvas sekaligus.`,
  ];
  if (totalImages > 0) {
    deleteDescParts.push(`${totalImages} gambar desain pada ${pageCount} halaman ikut terhapus.`);
  }
  deleteDescParts.push('Hubungan garis yang tersambung juga ikut dilepas.');

  return (
    <InspectorLayout
      icon={<Layers className="h-4 w-4" aria-hidden="true" />}
      iconBadgeClass="bg-foreground/10 text-foreground"
      typeLabel="Pilihan Ganda"
      title={`${selectedNodes.length} elemen dipilih`}
      subtitle="Tahan Shift lalu klik elemen lain di kanvas untuk menambah atau melepas pilihan."
      scrollResetKey={selectedNodes.map((n) => n.id).join(',')}
      primaryActionLabel={`Salin Prompt AI (${selectedNodes.length} Elemen)`}
      onPrimaryAction={multiPromptText ? () => void handleCopyMultiPrompt() : undefined}
      deleteLabel={`Hapus ${selectedNodes.length} elemen terpilih`}
      deleteConfirmTitle={`Hapus ${selectedNodes.length} elemen terpilih?`}
      deleteConfirmDescription={deleteDescParts.join(' ')}
      onDelete={() => {
        const ids = selectedNodes.map((n) => n.id);
        void deleteNodes(ids).then(() => {
          showToast(`${ids.length} elemen dihapus`);
        });
      }}
    >
      <InspectorCard>
        <div className="flex items-center justify-between gap-2">
          <Label>Daftar Elemen ({selectedNodes.length})</Label>
          <button
            type="button"
            onClick={() => setSelection(null, null)}
            className="cursor-pointer rounded-sm text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Batal pilih
          </button>
        </div>

        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border dark:border-white/[0.08]">
          {selectedNodes.map((node) => {
            const meta = NODE_TYPE_META[node.type];
            const Icon = meta.Icon;
            const subPath = getSubPath(node);
            const trackable = isTrackable(node);
            const isSynced =
              trackable && (node.data as { syncStatus?: string }).syncStatus === 'synced';

            return (
              <li
                key={node.id}
                className="flex items-center gap-2.5 bg-card px-3 py-2.5"
              >
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-md',
                    meta.badgeClass,
                  )}
                  title={meta.label}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-foreground">
                    {node.data.name.trim() || 'Tanpa nama'}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span>{meta.label}</span>
                    {subPath && (
                      <code className="truncate font-mono text-[10px] text-foreground/80">
                        {subPath}
                      </code>
                    )}
                    {trackable && (
                      <span
                        className={cn(
                          'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium',
                          isSynced
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/12 text-amber-800 dark:text-amber-200',
                        )}
                      >
                        {isSynced ? (
                          <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                        ) : (
                          <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                        )}
                        <span>{isSynced ? 'OK' : 'Perlu update'}</span>
                      </span>
                    )}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => toggleNodeSelection(node.id)}
                  className="h-7 w-7 shrink-0"
                  aria-label={`Keluarkan ${node.data.name} dari pilihan`}
                  title="Keluarkan dari pilihan"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>

        {pendingTrackableIds.length > 0 && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="w-full"
            onClick={() => {
              setNodesSyncStatus(pendingTrackableIds, 'synced');
              showToast(`${pendingTrackableIds.length} elemen ditandai OK`);
            }}
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>Tandai Semua OK ({pendingTrackableIds.length})</span>
          </Button>
        )}
      </InspectorCard>

      <InspectorCard>
        <div>
          <Label>Urutan Eksekusi AI</Label>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Prompt gabungan otomatis diurutkan dari Tabel Data, Proses/Konteks Server, hingga
            Konteks/Halaman agar AI mengerjakannya tanpa salah urutan. Jika sebuah grup dan
            anaknya ikut dipilih, anak tidak diulang dua kali.
          </p>
        </div>

        <InspectorDisclosure title="Lihat isi perintah gabungan">
          <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-background/60 p-3 font-mono text-xs leading-relaxed text-foreground">
            {multiPromptText}
          </pre>
        </InspectorDisclosure>
      </InspectorCard>
    </InspectorLayout>
  );
}
