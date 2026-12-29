import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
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
      className={`w-64 rounded-[14px] border bg-card p-3 transition-[transform,box-shadow,border-color,opacity] duration-150 ${
        dragging ? 'scale-[1.02] shadow-lg' : 'shadow-[0_1px_3px_rgba(0,0,0,0.06)] dark:shadow-none'
      } ${
        dimmed ? 'opacity-30' : 'opacity-100'
      } ${
        selected || highlighted
          ? 'border-primary ring-2 ring-primary/25'
          : 'border-black/[0.08] hover:border-input dark:border-white/[0.1]'
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        id="db-rel-in"
        className="!h-2.5 !w-2.5 !border-2 !border-card !bg-teal-500 dark:!bg-teal-400"
      />

      <div className="flex items-baseline justify-between gap-2">
        <h3 className="truncate font-mono text-sm font-semibold text-foreground">
          {nodeData.name}
        </h3>
        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
          {idType}
        </span>
      </div>

      <div className="mt-2 divide-y divide-border/75 border-t border-border/75">
        {previewCols.length === 0 ? (
          <p className="py-1.5 text-[11px] italic text-muted-foreground">
            Hanya id ({idType}) &amp; waktu otomatis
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
              <div key={col.id} className="flex items-center justify-between gap-2 py-1 text-[11px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate font-mono text-foreground/90">{col.name}</span>
                  {flags.isPrimaryKey && (
                    <span className="shrink-0 font-mono text-[9px] font-semibold text-muted-foreground">
                      PK
                    </span>
                  )}
                  {flags.isUnique && !flags.isPrimaryKey && (
                    <span className="shrink-0 font-mono text-[9px] font-semibold text-muted-foreground">
                      UQ
                    </span>
                  )}
                  {hasFk && (
                    <span className="shrink-0 font-mono text-[9px] font-semibold text-muted-foreground">
                      FK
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
          <p className="py-1 text-[10px] text-muted-foreground">+{extraCount} kolom lainnya</p>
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
