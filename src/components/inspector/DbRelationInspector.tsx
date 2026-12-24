import { ArrowLeftRight, Link2 } from 'lucide-react';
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
import { InspectorLayout } from './InspectorLayout';

interface DbRelationInspectorProps {
  edge: DatabaseRelationEdge;
}

export function DbRelationInspector({ edge }: DbRelationInspectorProps) {
  const { project, updateDbRelation, deleteEdge } = useProjectStore();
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

  return (
    <InspectorLayout
      icon={<Link2 className="h-4 w-4" />}
      iconBadgeClass="bg-teal-500/12 text-teal-700 dark:text-teal-400"
      typeLabel="Relasi Tabel"
      title={`${srcName} ↔ ${tgtName}`}
      deleteLabel="Hapus relasi ini"
      onDelete={() => deleteEdge(edge.id)}
    >
      <div className="space-y-3">
        {isFkOwned && originCol && (
          <p className="rounded-md border border-teal-500/35 bg-teal-500/10 px-2.5 py-1.5 text-[11px] text-teal-900 dark:text-teal-200">
            Tersinkron dengan Foreign Key{' '}
            <span className="font-mono font-semibold">
              {tgtName}.{originCol.name}
            </span>
          </p>
        )}

        <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/50 px-3 py-2 text-xs">
          <span className="truncate font-mono font-semibold text-foreground">{srcName}</span>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            disabled={isFkOwned}
            onClick={() => updateDbRelation(edge.id, { swapDirection: true })}
            className="h-7 w-7 shrink-0"
            aria-label="Tukar urutan tabel"
            title={
              isFkOwned
                ? 'Arah mengikuti kolom Foreign Key yang terhubung'
                : 'Tukar urutan tabel'
            }
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
          </Button>
          <span className="truncate font-mono font-semibold text-foreground">{tgtName}</span>
        </div>

        <div className="space-y-2">
          <Label>Kardinalitas</Label>
          <div className="space-y-1.5">
            {options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={edge.cardinality === opt.value}
                onClick={() => updateDbRelation(edge.id, { cardinality: opt.value })}
                className={cn(
                  'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border p-2.5 text-left text-xs transition-colors',
                  edge.cardinality === opt.value
                    ? 'border-teal-500/70 bg-teal-500/12 text-teal-900 dark:text-teal-100'
                    : 'border-border bg-background/50 text-muted-foreground hover:border-ring hover:text-foreground',
                )}
              >
                <span>{opt.sentence}</span>
                <span className="shrink-0 rounded bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {opt.tag}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-2.5 border-t border-border/70 pt-4">
        <Label>Detail Foreign Key</Label>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label htmlFor="db-rel-src-col" className="mb-1 text-[11px]">
              Kolom {srcName}
            </Label>
            <Select
              id="db-rel-src-col"
              value={edge.sourceColumn ?? ''}
              onChange={(e) =>
                updateDbRelation(edge.id, { sourceColumn: e.target.value || undefined })
              }
              className="h-8 bg-background/60 px-2 font-mono text-xs"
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
            <Label htmlFor="db-rel-tgt-col" className="mb-1 text-[11px]">
              Kolom {tgtName}
            </Label>
            <Select
              id="db-rel-tgt-col"
              disabled={isFkOwned}
              value={edge.targetColumn ?? ''}
              onChange={(e) =>
                updateDbRelation(edge.id, { targetColumn: e.target.value || undefined })
              }
              className="h-8 bg-background/60 px-2 font-mono text-xs disabled:opacity-75"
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
          <Label htmlFor="db-rel-ondelete" className="mb-1 text-[11px]">
            Saat {srcName} Dihapus (On Delete)
          </Label>
          <Select
            id="db-rel-ondelete"
            value={edge.onDelete ?? (isFkOwned ? 'restrict' : '')}
            onChange={(e) =>
              updateDbRelation(edge.id, {
                onDelete: (e.target.value || undefined) as DbOnDeleteAction | undefined,
              })
            }
            className="h-8 bg-background/60 px-2 text-xs"
          >
            {!isFkOwned && <option value="">Default (AI tentukan)</option>}
            {ON_DELETE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {lang === 'id' ? opt.labelId : opt.labelEn}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="border-t border-border/70 pt-4">
        <Label htmlFor="db-rel-label" className="mb-1.5">Label Kustom (Opsional)</Label>
        <Input
          id="db-rel-label"
          value={edge.label ?? ''}
          onChange={(e) => updateDbRelation(edge.id, { label: e.target.value })}
          placeholder="Kosongkan untuk memakai kalimat otomatis"
          className="text-xs"
        />
      </div>
    </InspectorLayout>
  );
}
