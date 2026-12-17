import { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  GitBranch,
  Trash2,
} from 'lucide-react';
import { generateFeatureSlicePrompt } from '@/shared/prompts';
import type { SliceStatus } from '@/shared/types';
import { resolveVerticalSlice } from '@/shared/validation';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { PropertyStepDeck, type PropertyStepItem } from './PropertyStepDeck';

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
    hint: 'Sedang dikerjakan',
    activeClass: 'border-amber-500/70 bg-amber-500/15 text-amber-800 dark:text-amber-200',
  },
  {
    value: 'done',
    label: 'Done',
    hint: 'Sudah selesai',
    activeClass: 'border-emerald-500/70 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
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

  const handleCopyPrompt = async () => {
    await window.vcmApi.copyText(promptText);
    showToast(
      project.prd.language === 'id'
        ? 'Perintah Fitur tersalin ke clipboard'
        : 'Feature Slice Prompt copied',
    );
  };

  const steps: PropertyStepItem[] = [
    {
      id: 'summary',
      shortTitle: 'Ringkasan',
      tag: 'Wajib',
      title: 'Ringkasan Alur Fitur',
      description: 'Menghubungkan layar pengguna ke proses server.',
      content: (
        <div className="space-y-2.5 text-xs">
          <div>
            <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-400">
              Dari Halaman
            </span>
            <p className="font-medium text-foreground">{slice.page.data.name}</p>
          </div>

          {slice.kind === 'page_to_endpoint' ? (
            <div>
              <span className="text-[11px] font-semibold text-violet-700 dark:text-violet-400">
                Ke Proses Server
              </span>
              <p className="font-medium text-foreground">
                {slice.endpoint.data.name}{' '}
                <span className="text-muted-foreground">
                  ({slice.boundedContext ? slice.boundedContext.data.name : 'Berdiri Sendiri'})
                </span>
              </p>
            </div>
          ) : (
            <div>
              <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400">
                Ke Kelompok Domain
              </span>
              <p className="font-medium text-foreground">{slice.boundedContext.data.name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {slice.childEndpoints.length > 0
                  ? `${slice.childEndpoints.length} proses terdaftar (${slice.childEndpoints.map((e) => e.data.name).join(', ')})`
                  : 'Proses server akan dibuat otomatis oleh AI.'}
              </p>
            </div>
          )}

          <div className="flex items-start gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
            <Database className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              {dbCount} tabel data di <code className="text-foreground">SCHEMA.md</code> dipilih otomatis oleh AI.
            </span>
          </div>
        </div>
      ),
    },
    {
      id: 'status',
      shortTitle: 'Status',
      tag: 'Pengaturan',
      title: 'Status Pengerjaan',
      description: 'Tandai progres fitur ini supaya Anda mudah memantau apa yang sudah selesai.',
      content: (
        <div className="grid grid-cols-3 gap-1.5">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => updateSliceStatus(edgeId, opt.value)}
              className={cn(
                'flex cursor-pointer flex-col items-center rounded-lg border px-2 py-2 text-center transition',
                slice.edge.status === opt.value
                  ? opt.activeClass
                  : 'border-border bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              <span className="text-xs font-semibold">{opt.label}</span>
              <span className="text-[10px] opacity-80">{opt.hint}</span>
            </button>
          ))}
        </div>
      ),
    },
    {
      id: 'ai-prompt',
      shortTitle: 'Prompt AI',
      tag: 'Aksi AI',
      title: 'Perintah untuk AI Coding Agent',
      description: 'Salin perintah ini lalu tempel ke Gemini / Codex / Claude Code untuk membangun fitur ini.',
      content: (
        <>
          <Button onClick={() => void handleCopyPrompt()} className="w-full py-2.5">
            <Copy className="h-4 w-4" />
            <span>Salin Prompt Fitur</span>
          </Button>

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
            <span>Lihat isi perintah lengkap</span>
          </button>

          {showRawPrompt && (
            <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-border bg-card p-3 font-mono text-[11px] leading-relaxed text-foreground">
              {promptText}
            </pre>
          )}
        </>
      ),
    },
  ];

  return (
    <PropertyStepDeck
      resetKey={edgeId}
      header={
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-sky-500 dark:text-sky-400" />
          <h2 className="text-sm font-semibold text-foreground">Jalur Fitur (Vertical Slice)</h2>
        </div>
      }
      banner={
        slice.mismatch.hasWarning &&
        slice.mismatch.reason && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-semibold">Perhatian: Hak Akses Tidak Cocok</p>
              <p className="mt-0.5 opacity-90">{slice.mismatch.reason}</p>
            </div>
          </div>
        )
      }
      steps={steps}
      footer={
        <Button
          variant="outline"
          onClick={() => deleteEdge(edgeId)}
          className="w-full border-rose-500/30 text-rose-600 hover:bg-rose-500/10 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Putuskan Garis Fitur Ini</span>
        </Button>
      }
    />
  );
}
