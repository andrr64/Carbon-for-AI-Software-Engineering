import { useMemo } from 'react';
import { AlertTriangle, Copy, GitBranch } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { generateFeatureSlicePrompt } from '@/shared/prompts';
import type { SliceStatus } from '@/shared/types';
import { resolveVerticalSlice } from '@/shared/validation';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { InspectorDisclosure } from './InspectorDisclosure';
import { InspectorCard, InspectorLayout } from './InspectorLayout';

interface SliceEdgeInspectorProps {
  edgeId: string;
}

const STATUS_OPTIONS: Array<{
  value: SliceStatus;
  label: string;
  activeClass: string;
}> = [
  {
    value: 'todo',
    label: 'Belum Mulai',
    activeClass: 'border-ring bg-secondary text-foreground',
  },
  {
    value: 'in_progress',
    label: 'Dikerjakan',
    activeClass: 'border-amber-500/70 bg-amber-500/12 text-amber-800 dark:text-amber-200',
  },
  {
    value: 'done',
    label: 'Selesai',
    activeClass: 'border-emerald-500/70 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200',
  },
];

export function SliceEdgeInspector({ edgeId }: SliceEdgeInspectorProps) {
  const { project, updateSliceStatus, deleteEdge, showToast } = useProjectStore(
    useShallow((s) => ({
      project: s.project,
      updateSliceStatus: s.updateSliceStatus,
      deleteEdge: s.deleteEdge,
      showToast: s.showToast,
    })),
  );

  const slice = useMemo(
    () => (project ? resolveVerticalSlice(project, edgeId) : null),
    [project, edgeId],
  );
  const promptText = useMemo(
    () => (project && slice ? generateFeatureSlicePrompt(project, edgeId) : ''),
    [project, slice, edgeId],
  );

  if (!project || !slice) return null;

  const targetTitle =
    slice.kind === 'page_to_endpoint'
      ? slice.endpoint.data.name
      : slice.boundedContext.data.name;

  const handleCopyPrompt = async () => {
    await window.vcmApi.copyText(promptText);
    showToast('Perintah fitur tersalin');
  };

  return (
    <InspectorLayout
      icon={<GitBranch className="h-4 w-4" aria-hidden="true" />}
      iconBadgeClass="bg-sky-500/12 text-sky-600 dark:text-sky-400"
      typeLabel="Alur Fitur"
      title={`${slice.page.data.name} → ${targetTitle}`}
      scrollResetKey={edgeId}
      primaryActionLabel="Salin Prompt Fitur"
      onPrimaryAction={() => void handleCopyPrompt()}
      banner={
        slice.mismatch.hasWarning &&
        slice.mismatch.reason && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">Aturan akses tidak cocok</p>
              <p className="mt-0.5 opacity-90">{slice.mismatch.reason}</p>
            </div>
          </div>
        )
      }
      deleteLabel="Hapus hubungan ini"
      deleteConfirmTitle="Hapus hubungan alur fitur ini?"
      deleteConfirmDescription={`Tautan antara "${slice.page.data.name}" dan "${targetTitle}" akan dilepas.`}
      onDelete={() => deleteEdge(edgeId)}
    >
      <InspectorCard>
        <div className="space-y-3 text-[13px]">
          <div>
            <span className="text-xs text-muted-foreground">Dari Halaman</span>
            <p className="font-medium text-foreground">{slice.page.data.name}</p>
          </div>

          {slice.kind === 'page_to_endpoint' ? (
            <div>
              <span className="text-xs text-muted-foreground">Ke Proses Server</span>
              <p className="font-medium text-foreground">
                {slice.endpoint.data.name}{' '}
                <span className="font-normal text-muted-foreground">
                  ({slice.boundedContext ? slice.boundedContext.data.name : 'Berdiri sendiri'})
                </span>
              </p>
            </div>
          ) : (
            <div>
              <span className="text-xs text-muted-foreground">Ke Grup Server</span>
              <p className="font-medium text-foreground">{slice.boundedContext.data.name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {slice.childEndpoints.length > 0
                  ? `${slice.childEndpoints.length} proses terdaftar (${slice.childEndpoints.map((e) => e.data.name).join(', ')})`
                  : 'Proses server akan dibuat otomatis oleh AI.'}
              </p>
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            AI akan menyesuaikan tabel data secara otomatis.
          </p>
        </div>

        <div className="space-y-2.5 border-t border-border/70 pt-4">
          <Label>Status Pengerjaan</Label>
          <div className="grid grid-cols-3 gap-1.5">
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={slice.edge.status === opt.value}
                onClick={() => updateSliceStatus(edgeId, opt.value)}
                className={cn(
                  'flex cursor-pointer items-center justify-center rounded-lg border px-2 py-2.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  slice.edge.status === opt.value
                    ? opt.activeClass
                    : 'border-border bg-secondary/35 text-muted-foreground hover:text-foreground',
                )}
              >
                <span className="text-xs font-semibold">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      </InspectorCard>

      <InspectorCard>
        <div>
          <Label>Perintah AI</Label>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Salin perintah ini lalu tempel ke AI editor untuk membangun fitur.
          </p>
        </div>

        <Button onClick={() => void handleCopyPrompt()} className="w-full">
          <Copy className="h-4 w-4" aria-hidden="true" />
          <span>Salin Perintah untuk AI</span>
        </Button>

        <InspectorDisclosure title="Lihat isi perintah">
          <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-background/60 p-3 font-mono text-xs leading-relaxed text-foreground">
            {promptText}
          </pre>
        </InspectorDisclosure>
      </InspectorCard>
    </InspectorLayout>
  );
}
