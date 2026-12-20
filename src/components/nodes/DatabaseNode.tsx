import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Database } from 'lucide-react';
import type { ColumnType, DatabaseNodeData } from '@/shared/types';

export interface DatabaseNodeRenderData extends Record<string, unknown> {
  nodeData: DatabaseNodeData;
  dimmed?: boolean;
  highlighted?: boolean;
}

const FRIENDLY_COLUMN_TYPE: Record<ColumnType, string> = {
  text: 'Teks',
  number: 'Angka',
  decimal: 'Desimal',
  datetime: 'Tanggal',
  boolean: 'Ya/Tidak',
  enum: 'Pilihan',
  file_url: 'File/URL',
};

export const DatabaseNode = memo(function DatabaseNode({ data, selected, dragging }: NodeProps) {
  const { nodeData, dimmed, highlighted } = data as DatabaseNodeRenderData;
  const previewCols = nodeData.columns.slice(0, 4);
  const extraCount = Math.max(0, nodeData.columns.length - previewCols.length);

  return (
    <div
      className={`w-60 rounded-xl border bg-card p-3 transition-[transform,box-shadow,border-color,opacity] duration-150 ${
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
        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
          <Database className="h-3 w-3" aria-hidden="true" />
          Tabel
        </span>
        <span className="text-[10px] text-muted-foreground">+ id & waktu</span>
      </div>

      <h3 className="truncate font-mono text-sm font-semibold text-foreground">{nodeData.name}</h3>

      <div className="mt-2 space-y-1 border-t border-border pt-2">
        {previewCols.length === 0 ? (
          <p className="text-[11px] italic text-muted-foreground">Hanya kolom sistem otomatis</p>
        ) : (
          previewCols.map((col) => (
            <div key={col.id} className="flex items-center justify-between text-[11px]">
              <span className="truncate font-mono text-foreground/90">{col.name}</span>
              <span className="ml-2 shrink-0 text-[10px] text-muted-foreground">
                {FRIENDLY_COLUMN_TYPE[col.type] ?? col.type}
              </span>
            </div>
          ))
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
