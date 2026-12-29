import { memo } from 'react';
import { Handle, NodeResizer, Position, type NodeProps } from '@xyflow/react';
import { CheckCircle2, Clock, Lock, Plus } from 'lucide-react';
import {
  CTX_COL_PITCH,
  CTX_HEADER_H,
  CTX_PAD_X,
  CTX_ROW_PITCH,
  ENDPOINT_HEIGHT,
  ENDPOINT_WIDTH,
  MIN_CONTEXT_HEIGHT,
  MIN_CONTEXT_WIDTH,
} from '@/shared/canvasGrid';
import { resolveBoundedContextPrefix } from '@/shared/endpointRoutes';
import type {
  BoundedContextNodeData,
  ProjectLanguage,
  ProjectRole,
} from '@/shared/types';
import { createDefaultAccess, formatAccessSummary } from '@/shared/validation';
import { useProjectStore } from '@/store/useProjectStore';

export interface BoundedContextDropPreview {
  activeSlot: { col: number; row: number };
  cols: number;
  rows: number;
}

export interface BoundedContextRenderData extends Record<string, unknown> {
  nodeData: BoundedContextNodeData;
  endpointCount?: number;
  roles?: ProjectRole[];
  language?: ProjectLanguage;
  dimmed?: boolean;
  highlighted?: boolean;
  dropPreview?: BoundedContextDropPreview | null;
}

export const BoundedContextNode = memo(function BoundedContextNode({ id, data, selected }: NodeProps) {
  const {
    nodeData,
    endpointCount = 0,
    roles = [],
    language = 'id',
    dimmed,
    highlighted,
    dropPreview,
  } = data as BoundedContextRenderData;
  const updateNodeSize = useProjectStore((s) => s.updateNodeSize);
  const addEndpointToContext = useProjectStore((s) => s.addEndpointToContext);

  const isDroppingHere = Boolean(dropPreview);
  const headerDotColor = nodeData.color || '#5b21b6';
  const apiPrefix = resolveBoundedContextPrefix(nodeData);
  const effectiveAccess = nodeData.defaultAccess ?? createDefaultAccess();
  const isPublic = effectiveAccess.visibility === 'public';
  const accessLabel = formatAccessSummary(effectiveAccess, roles, language);
  const shortAccessLabel = accessLabel.replace(/^Private \(|\)$/g, '');
  const isSynced = nodeData.syncStatus === 'synced';

  const gridCells: Array<{ col: number; row: number; isActive: boolean }> = [];
  if (dropPreview) {
    for (let r = 0; r < dropPreview.rows; r += 1) {
      for (let c = 0; c < dropPreview.cols; c += 1) {
        gridCells.push({
          col: c,
          row: r,
          isActive: c === dropPreview.activeSlot.col && r === dropPreview.activeSlot.row,
        });
      }
    }
  }

  return (
    <div
      className={`relative flex h-full w-full flex-col rounded-[16px] border p-3 transition ${
        dimmed ? 'opacity-35' : 'opacity-100'
      } ${
        isDroppingHere
          ? 'border-primary bg-primary/[0.08] ring-2 ring-primary/25'
          : selected || highlighted
            ? 'border-primary bg-card/60 ring-2 ring-primary/25 dark:bg-card/50'
            : 'border-violet-400/40 bg-card/55 dark:border-violet-400/25 dark:bg-card/45'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="context-in"
        className="!h-3.5 !w-3.5 !border-2 !border-card !bg-violet-500 dark:!bg-violet-400"
      />

      <NodeResizer
        minWidth={MIN_CONTEXT_WIDTH}
        minHeight={MIN_CONTEXT_HEIGHT}
        isVisible={selected}
        lineClassName="!border-primary"
        handleClassName="!h-2.5 !w-2.5 !rounded !bg-primary !border-card"
        onResizeEnd={(_event, params) => {
          updateNodeSize(id, { width: params.width, height: params.height });
        }}
      />

      {gridCells.map((cell) => (
        <div
          key={`${cell.col}:${cell.row}`}
          style={{
            left: CTX_PAD_X + cell.col * CTX_COL_PITCH,
            top: CTX_HEADER_H + cell.row * CTX_ROW_PITCH,
            width: ENDPOINT_WIDTH,
            height: ENDPOINT_HEIGHT,
          }}
          className={`pointer-events-none absolute flex items-center justify-center rounded-[14px] transition ${
            cell.isActive
              ? 'border-2 border-dashed border-violet-500 bg-violet-500/15 shadow-inner'
              : 'border border-dashed border-violet-400/35 bg-violet-500/[0.03]'
          }`}
        >
          {cell.isActive && (
            <span className="rounded-full bg-violet-600/90 px-2.5 py-0.5 text-[10px] font-semibold text-white shadow-sm">
              Lepas di sini
            </span>
          )}
        </div>
      ))}

      <div className="flex min-h-[30px] items-center justify-between gap-2">
        <div
          className="flex min-w-0 flex-1 items-center gap-2"
          title={`${nodeData.name} (/api/${apiPrefix})${nodeData.description.trim() ? ` — ${nodeData.description.trim()}` : ''}`}
        >
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 rounded-[4px]"
            style={{ backgroundColor: headerDotColor }}
          />
          <span className="truncate text-xs font-semibold text-foreground">
            {nodeData.name}
          </span>
          <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
            /api/{apiPrefix}
          </span>
          <span
            className={`shrink-0 ${
              isSynced ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
            }`}
            title={isSynced ? 'Sudah di-update (OK)' : 'Perubahan belum di-update ke kode'}
          >
            {isSynced ? (
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Clock className="h-3 w-3" aria-hidden="true" />
            )}
          </span>
          {!isPublic && (
            <span
              className="inline-flex max-w-[96px] shrink-0 items-center gap-0.5 truncate text-[10px] text-muted-foreground"
              title={`Akses bawaan: ${accessLabel}`}
            >
              <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{shortAccessLabel}</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addEndpointToContext(id);
          }}
          className="nodrag nopan inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[8px] border border-black/[0.08] bg-card px-2 py-1 text-[11px] font-medium text-foreground shadow-2xs transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-white/[0.12]"
          title="Tambah proses ke konteks ini"
        >
          <Plus className="h-3 w-3 text-[#5b21b6] dark:text-[#d8b4fe]" aria-hidden="true" />
          <span>Proses</span>
        </button>
      </div>

      {endpointCount === 0 && !isDroppingHere && (
        <div className="pointer-events-none flex flex-1 items-center justify-center p-4 text-center">
          <p className="text-[11px] text-muted-foreground">
            Klik <span className="font-medium text-foreground">+ Proses</span> atau tarik proses ke sini
          </p>
        </div>
      )}
    </div>
  );
});
