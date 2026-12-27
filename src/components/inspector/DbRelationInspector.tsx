import { ArrowLeftRight, Link2 } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { ON_DELETE_OPTIONS, getTableTargetColumns } from '@/shared/dbTypes';
import type {
  DatabaseNodeData,
  DatabaseRelationEdge,
  DbCardinality,
  DbOnDeleteAction,
  VcmNode,
} from '@/shared/types';
import { formatDbRelationSentence } from '@/shared/validation';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { InspectorDisclosure } from './InspectorDisclosure';
import { InspectorCard, InspectorLayout } from './InspectorLayout';

interface DbRelationInspectorProps {
  edge: DatabaseRelationEdge;
}

export function DbRelationInspector({ edge }: DbRelationInspectorProps) {
  const { project, updateDbRelation, deleteEdge } = useProjectStore(
    useShallow((s) => ({
      project: s.project,
      updateDbRelation: s.updateDbRelation,
      deleteEdge: s.deleteEdge,
    })),
  );
  if (!project) return null;

  const sourceNode = project.nodes.find(
    (n): n is VcmNode<DatabaseNodeData> => n.id === edge.source && n.type === 'database',
  );
  const targetNode = project.nodes.find(
    (n): n is VcmNode<DatabaseNodeData> => n.id === edge.target && n.type === 'database',
  );
  const srcName = sourceNode?.data.name ?? 'Tabel A';
  const tgtName = targetNode?.data.name ?? 'Tabel B';
  const lang = project.prd.language;
  const originCol =
    edge.originColumnId && targetNode
      ? targetNode.data.columns.find((c) => c.id === edge.originColumnId)
      : undefined;
  const isFkOwned = Boolean(originCol);

  const srcCols = sourceNode ? getTableTargetColumns(sourceNode.data) : [];
  const tgtCols = targetNode ? getTableTargetColumns(targetNode.data) : [];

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

  const advancedSummary =
    edge.sourceColumn && edge.targetColumn
      ? `${srcName}.${edge.sourceColumn} → ${tgtName}.${edge.targetColumn}`
      : 'Pilih kolom penghubung & aturan hapus';

  return (
    <InspectorLayout
      icon={<Link2 className="h-4 w-4" aria-hidden="true" />}
      iconBadgeClass="bg-teal-500/12 text-teal-700 dark:text-teal-400"
      typeLabel="Relasi Tabel"
      title={`${srcName} ↔ ${tgtName}`}
      scrollResetKey={edge.id}
      deleteLabel="Hapus relasi ini"
      deleteConfirmTitle={`Hapus relasi ${srcName} ↔ ${tgtName}?`}
      deleteConfirmDescription={
        isFkOwned && originCol
          ? `Relasi dan referensi foreign key pada kolom "${tgtName}.${originCol.name}" akan dihapus.`
          : 'Garis relasi antar kedua tabel ini akan dihapus.'
      }
      onDelete={() => deleteEdge(edge.id)}
    >
      <InspectorCard>
        {isFkOwned && originCol && (
          <p className="rounded-lg border border-teal-500/35 bg-teal-500/10 px-3 py-2 text-xs text-teal-900 dark:text-teal-200">
            Mengikuti kolom penghubung{' '}
            <span className="font-mono font-semibold">
              {tgtName}.{originCol.name}
            </span>
            .
          </p>
        )}

        <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-secondary/45 px-3.5 py-2.5 text-sm">
          <span className="truncate font-mono font-semibold text-foreground">{srcName}</span>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            disabled={isFkOwned}
            onClick={() => updateDbRelation(edge.id, { swapDirection: true })}
            className="h-8 w-8 shrink-0"
            aria-label="Tukar urutan tabel"
            title={
              isFkOwned
                ? 'Arah mengikuti kolom penghubung yang terhubung'
                : 'Tukar urutan tabel'
            }
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
          </Button>
          <span className="truncate font-mono font-semibold text-foreground">{tgtName}</span>
        </div>

        <div className="space-y-2">
          <Label>Jenis Hubungan</Label>
          <div className="space-y-2">
            {options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={edge.cardinality === opt.value}
                onClick={() => updateDbRelation(edge.id, { cardinality: opt.value })}
                className={cn(
                  'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border p-3 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  edge.cardinality === opt.value
                    ? 'border-teal-500/70 bg-teal-500/12 text-teal-900 dark:text-teal-100'
                    : 'border-border bg-secondary/35 text-muted-foreground hover:border-ring hover:text-foreground',
                )}
              >
                <span>{opt.sentence}</span>
                <span className="shrink-0 rounded bg-card px-2 py-0.5 font-mono text-xs text-muted-foreground">
                  {opt.tag}
                </span>
              </button>
            ))}
          </div>
        </div>
      </InspectorCard>

      <InspectorCard>
        <InspectorDisclosure
          title="Pengaturan lanjutan (Kolom & Hapus)"
          summary={advancedSummary}
          defaultOpen={false}
        >
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <Label htmlFor="db-rel-src-col" className="mb-1 text-xs">
              Kolom {srcName}
            </Label>
            <Select
              id="db-rel-src-col"
              value={edge.sourceColumn ?? ''}
              onChange={(e) =>
                updateDbRelation(edge.id, { sourceColumn: e.target.value || undefined })
              }
              className="h-9 bg-background/60 px-2 font-mono text-xs"
            >
              {!isFkOwned && <option value="">Belum dipilih</option>}
              {srcCols.map((opt) => (
                <option key={opt.name} value={opt.name}>
                  {opt.name}
                  {opt.isPrimaryKey ? ' (PK)' : opt.isUnique ? ' (UQ)' : ''}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="db-rel-tgt-col" className="mb-1 text-xs">
              Kolom {tgtName}
            </Label>
            <Select
              id="db-rel-tgt-col"
              disabled={isFkOwned}
              value={edge.targetColumn ?? ''}
              onChange={(e) =>
                updateDbRelation(edge.id, { targetColumn: e.target.value || undefined })
              }
              className="h-9 bg-background/60 px-2 font-mono text-xs disabled:opacity-75"
            >
              {!isFkOwned && <option value="">Belum dipilih</option>}
              {tgtCols.map((opt) => (
                <option key={opt.name} value={opt.name}>
                  {opt.name}
                  {opt.isPrimaryKey ? ' (PK)' : opt.isUnique ? ' (UQ)' : ''}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div>
          <Label htmlFor="db-rel-ondelete" className="mb-1 text-xs">
            Saat {srcName} dihapus
          </Label>
          <Select
            id="db-rel-ondelete"
            value={edge.onDelete ?? (isFkOwned ? 'restrict' : '')}
            onChange={(e) =>
              updateDbRelation(edge.id, {
                onDelete: (e.target.value || undefined) as DbOnDeleteAction | undefined,
              })
            }
            className="h-9 bg-background/60 px-2 text-xs"
          >
            {!isFkOwned && <option value="">Otomatis</option>}
            {ON_DELETE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {lang === 'id' ? opt.labelId : opt.labelEn}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <Label htmlFor="db-rel-label" className="mb-1 text-xs">
            Label garis kustom (opsional)
          </Label>
          <Input
            id="db-rel-label"
            value={edge.label ?? ''}
            onChange={(e) => updateDbRelation(edge.id, { label: e.target.value })}
            placeholder="Kosongkan untuk kalimat otomatis"
            className="h-9 text-sm"
          />
        </div>
        </InspectorDisclosure>
      </InspectorCard>
    </InspectorLayout>
  );
}
