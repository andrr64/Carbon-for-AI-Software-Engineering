import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Database } from 'lucide-react';
import {
  evaluatePasswordHashStrength,
  formatColumnTypeShortLabel,
  getEffectiveColumnFlags,
  getEffectiveIdType,
} from '@/shared/dbTypes';
import type { DatabaseNodeData } from '@/shared/types';

export interface DatabaseNodeRenderData extends Record<string, unknown> {
  nodeData: DatabaseNodeData;
  dimmed?: boolean;
  highlighted?: boolean;
}

export const DatabaseNode = memo(function DatabaseNode({ data, selected, dragging }: NodeProps) {
  const { nodeData, dimmed, highlighted } = data as DatabaseNodeRenderData;
  const idType = getEffectiveIdType(nodeData.idType);
  const previewCols = nodeData.columns.slice(0, 5);
  const extraCount = Math.max(0, nodeData.columns.length - previewCols.length);

  return (
    <div
      className={`w-64 rounded-xl border bg-card p-3 transition-[transform,box-shadow,border-color,opacity] duration-150 ${
        dragging ? 'scale-[1.02] shadow-xl' : 'shadow-md'
      } ${
        dimmed ? 'opacity-30' : 'opacity-100'
      } ${
        selected || highlighted
          ? 'border-emerald-500 ring-2 ring-emerald-500/30'
          : 'border-border hover:border-ring'
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        id="db-rel-in"
        className="!h-2.5 !w-2.5 !border-2 !border-card !bg-teal-500 dark:!bg-teal-400"
      />

      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
          <Database className="h-3 w-3" aria-hidden="true" />
          Tabel
        </span>
        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-foreground/80">
          PK: {idType}
        </span>
      </div>

      <h3 className="truncate font-mono text-sm font-semibold text-foreground">{nodeData.name}</h3>

      <div className="mt-2 space-y-1 border-t border-border pt-2">
        {previewCols.length === 0 ? (
          <p className="text-[11px] italic text-muted-foreground">
            Hanya id ({idType}) & waktu otomatis
          </p>
        ) : (
          previewCols.map((col) => {
            const flags = getEffectiveColumnFlags(col);
            const hasFk = Boolean(col.foreignKey);
            const hashStrength =
              col.type === 'password_hash'
                ? evaluatePasswordHashStrength(col.passwordHash)
                : null;
            const typeColorClass =
              hashStrength?.level === 'insecure'
                ? 'font-semibold text-red-600 dark:text-red-400'
                : hashStrength?.level === 'weak'
                  ? 'font-semibold text-amber-700 dark:text-amber-300'
                  : 'text-muted-foreground';
            return (
              <div key={col.id} className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex min-w-0 items-center gap-1">
                  <span className="truncate font-mono text-foreground/90">{col.name}</span>
                  {flags.isPrimaryKey && (
                    <span className="shrink-0 rounded bg-amber-500/15 px-1 text-[9px] font-semibold text-amber-800 dark:text-amber-300">
                      PK
                    </span>
                  )}
                  {flags.isUnique && !flags.isPrimaryKey && (
                    <span className="shrink-0 rounded bg-sky-500/15 px-1 text-[9px] font-semibold text-sky-800 dark:text-sky-300">
                      UQ
                    </span>
                  )}
                  {hasFk && (
                    <span className="shrink-0 rounded bg-teal-500/15 px-1 text-[9px] font-semibold text-teal-800 dark:text-teal-300">
                      FK
                    </span>
                  )}
                  {flags.isIndexed && (
                    <span className="shrink-0 rounded bg-muted px-1 text-[9px] font-semibold text-muted-foreground">
                      IDX
                    </span>
                  )}
                </div>
                <span
                  className={`shrink-0 font-mono text-[10px] ${typeColorClass}`}
                  title={
                    hashStrength
                      ? `${hashStrength.labelId}: ${hashStrength.reasonId}`
                      : undefined
                  }
                >
                  {formatColumnTypeShortLabel(col)}
                  {hashStrength &&
                  (hashStrength.level === 'weak' || hashStrength.level === 'insecure')
                    ? ' (!)'
                    : ''}
                </span>
              </div>
            );
          })
        )}
        {extraCount > 0 && (
          <p className="text-[10px] text-muted-foreground">+{extraCount} kolom lainnya</p>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        id="db-rel-out"
        className="!h-2.5 !w-2.5 !border-2 !border-card !bg-teal-500 dark:!bg-teal-400"
      />
    </div>
  );
});
