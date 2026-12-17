import { ArrowLeftRight, Link2, Trash2 } from 'lucide-react';
import type { DatabaseRelationEdge, DbCardinality } from '@/shared/types';
import { formatDbRelationSentence } from '@/shared/validation';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PropertyStepDeck, type PropertyStepItem } from './PropertyStepDeck';

interface DbRelationInspectorProps {
  edge: DatabaseRelationEdge;
}

export function DbRelationInspector({ edge }: DbRelationInspectorProps) {
  const { project, updateDbRelation, deleteEdge } = useProjectStore();
  if (!project) return null;

  const sourceNode = project.nodes.find((n) => n.id === edge.source);
  const targetNode = project.nodes.find((n) => n.id === edge.target);
  const srcName = sourceNode?.data.name ?? 'Tabel A';
  const tgtName = targetNode?.data.name ?? 'Tabel B';
  const lang = project.prd.language;

  const options: Array<{ value: DbCardinality; sentence: string; tag: string }> = [
    {
      value: 'one_to_one',
      tag: '1 : 1',
      sentence: formatDbRelationSentence(srcName, tgtName, 'one_to_one', lang),
    },
    {
      value: 'one_to_many',
      tag: '1 : N',
      sentence: formatDbRelationSentence(srcName, tgtName, 'one_to_many', lang),
    },
    {
      value: 'many_to_many',
      tag: 'M : N',
      sentence: formatDbRelationSentence(srcName, tgtName, 'many_to_many', lang),
    },
  ];

  const steps: PropertyStepItem[] = [
    {
      id: 'relation',
      shortTitle: 'Hubungan',
      tag: 'Wajib',
      title: 'Pilih Kalimat Hubungan',
      description: 'Pilih kalimat yang paling sesuai dengan cara kerja kedua tabel data ini.',
      content: (
        <>
          <div className="flex items-center justify-between rounded-xl border border-border bg-card px-3 py-2 text-xs">
            <span className="font-mono font-semibold text-teal-700 dark:text-teal-300">{srcName}</span>
            <Button
              variant="secondary"
              size="icon"
              onClick={() => updateDbRelation(edge.id, { swapDirection: true })}
              className="h-7 w-7"
              title="Tukar urutan tabel"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </Button>
            <span className="font-mono font-semibold text-teal-700 dark:text-teal-300">{tgtName}</span>
          </div>

          <div className="space-y-2">
            {options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => updateDbRelation(edge.id, { cardinality: opt.value })}
                className={cn(
                  'flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border p-2.5 text-left text-xs transition',
                  edge.cardinality === opt.value
                    ? 'border-teal-500/70 bg-teal-500/15 text-teal-900 dark:text-teal-100'
                    : 'border-border bg-card text-muted-foreground hover:border-ring hover:text-foreground',
                )}
              >
                <span>{opt.sentence}</span>
                <span className="shrink-0 rounded bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {opt.tag}
                </span>
              </button>
            ))}
          </div>
        </>
      ),
    },
    {
      id: 'notes',
      shortTitle: 'Catatan',
      tag: 'Opsional',
      title: 'Catatan Tambahan',
      description: 'Isi hanya jika ingin mengganti tulisan pada garis relasi.',
      content: (
        <div>
          <Label className="mb-1.5">Teks Kustom</Label>
          <Input
            value={edge.label ?? ''}
            onChange={(e) => updateDbRelation(edge.id, { label: e.target.value })}
            placeholder="Kosongkan untuk memakai kalimat otomatis di atas"
            className="text-xs"
          />
        </div>
      ),
    },
  ];

  return (
    <PropertyStepDeck
      resetKey={edge.id}
      header={
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          <h2 className="text-sm font-semibold text-foreground">Hubungan Antar-Tabel</h2>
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
          <span>Hapus Hubungan Tabel Ini</span>
        </Button>
      }
    />
  );
}
