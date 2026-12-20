import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Copy, GitBranch } from 'lucide-react';
import { generateFeatureSlicePrompt } from '@/shared/prompts';
import type { SliceStatus } from '@/shared/types';
import { resolveVerticalSlice } from '@/shared/validation';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { InspectorLayout } from './InspectorLayout';

interface SliceEdgeInspectorProps {
  edgeId: string;
}

const STATUS_OPTIONS: Array<{
  value: SliceStatus;
  label: string;
  hint: string;
  activeClass: string;
}> = [
  {
    value: 'todo',
    label: 'To Do',
    hint: 'Belum mulai',
    activeClass: 'border-ring bg-secondary text-foreground',
  },
  {
    value: 'in_progress',
    label: 'In Progress',
    hint: 'Dikerjakan',
    activeClass: 'border-amber-500/70 bg-amber-500/12 text-amber-800 dark:text-amber-200',
  },
  {
    value: 'done',
    label: 'Done',
    hint: 'Selesai',
    activeClass: 'border-emerald-500/70 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200',
  },
];

export function SliceEdgeInspector({ edgeId }: SliceEdgeInspectorProps) {
  const { project, updateSliceStatus, deleteEdge, showToast } = useProjectStore();
  const [showRawPrompt, setShowRawPrompt] = useState(false);

  if (!project) return null;

  const slice = resolveVerticalSlice(project, edgeId);
  if (!slice) return null;

  const promptText = generateFeatureSlicePrompt(project, edgeId);
  const dbCount = project.nodes.filter((n) => n.type === 'database').length;

  const targetTitle =
    slice.kind === 'page_to_endpoint'
      ? slice.endpoint.data.name
      : slice.boundedContext.data.name;

  const handleCopyPrompt = async () => {
    await window.vcmApi.copyText(promptText);
    showToast(
      project.prd.language === 'id'
        ? 'Perintah Fitur tersalin ke clipboard'
        : 'Feature Slice Prompt copied',
    );
  };

  return (
    <InspectorLayout
      icon={<GitBranch className="h-4 w-4" />}
      iconBadgeClass="bg-sky-500/12 text-sky-600 dark:text-sky-400"
      typeLabel="Jalur Fitur"
      title={`${slice.page.data.name} → ${targetTitle}`}
      banner={
        slice.mismatch.hasWarning &&
        slice.mismatch.reason && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-semibold">Hak Akses Tidak Cocok</p>
              <p className="mt-0.5 opacity-90">{slice.mismatch.reason}</p>
            </div>
          </div>
        )
      }
      deleteLabel="Putuskan garis fitur"
      onDelete={() => deleteEdge(edgeId)}
    >
      <div className="space-y-2.5 text-xs">
        <div>
          <span className="text-[11px] text-muted-foreground">Dari Halaman</span>
          <p className="font-medium text-foreground">{slice.page.data.name}</p>
        </div>

        {slice.kind === 'page_to_endpoint' ? (
          <div>
            <span className="text-[11px] text-muted-foreground">Ke Proses Server</span>
            <p className="font-medium text-foreground">
              {slice.endpoint.data.name}{' '}
              <span className="font-normal text-muted-foreground">
                ({slice.boundedContext ? slice.boundedContext.data.name : 'Standalone'})
              </span>
            </p>
          </div>
        ) : (
          <div>
            <span className="text-[11px] text-muted-foreground">Ke Kelompok Domain</span>
            <p className="font-medium text-foreground">{slice.boundedContext.data.name}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {slice.childEndpoints.length > 0
                ? `${slice.childEndpoints.length} proses terdaftar (${slice.childEndpoints.map((e) => e.data.name).join(', ')})`
                : 'Proses server akan dibuat otomatis oleh AI.'}
            </p>
          </div>
        )}

        <p className="text-[11px] text-muted-foreground">
          {dbCount} tabel di <code className="text-foreground">docs/specs/SCHEMA.md</code> dipilih otomatis oleh AI.
        </p>
      </div>

      <div className="space-y-2 border-t border-border/70 pt-4">
        <Label>Status Pengerjaan</Label>
        <div className="grid grid-cols-3 gap-1.5">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => updateSliceStatus(edgeId, opt.value)}
              className={cn(
                'flex cursor-pointer flex-col items-center rounded-lg border px-2 py-2 text-center transition-colors',
                slice.edge.status === opt.value
                  ? opt.activeClass
                  : 'border-border bg-background/50 text-muted-foreground hover:text-foreground',
              )}
            >
              <span className="text-xs font-semibold">{opt.label}</span>
              <span className="text-[10px] opacity-80">{opt.hint}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5 border-t border-border/70 pt-4">
        <div>
          <Label>Prompt AI</Label>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Salin perintah ini untuk membangun fitur bersama AI Coding Agent.
          </p>
        </div>

        <Button onClick={() => void handleCopyPrompt()} className="w-full">
          <Copy className="h-3.5 w-3.5" />
          <span>Salin Prompt Fitur</span>
        </Button>

        <button
          type="button"
          onClick={() => setShowRawPrompt((v) => !v)}
          className="flex w-full cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          {showRawPrompt ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
          <span>Lihat isi prompt</span>
        </button>

        {showRawPrompt && (
          <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-background/60 p-3 font-mono text-[11px] leading-relaxed text-foreground">
            {promptText}
          </pre>
        )}
      </div>
    </InspectorLayout>
  );
}
