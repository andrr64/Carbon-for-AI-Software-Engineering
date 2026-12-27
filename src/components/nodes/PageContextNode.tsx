import { memo } from 'react';
import { Handle, NodeResizer, Position, type NodeProps } from '@xyflow/react';
import {
  CheckCircle2,
  Clock,
  FolderKanban,
  Globe,
  LayoutPanelTop,
  Lock,
  PanelBottom,
  PanelLeft,
  PanelTop,
  Plus,
} from 'lucide-react';
import {
  CTX_PAD_X,
  MIN_CONTEXT_HEIGHT,
  MIN_CONTEXT_WIDTH,
  PAGE_CTX_COL_PITCH,
  PAGE_CTX_HEADER_H,
  PAGE_CTX_ROW_PITCH,
  PAGE_SLOT_HEIGHT,
  PAGE_WIDTH,
} from '@/shared/canvasGrid';
import { getContrastTextColor } from '@/shared/designSystem';
import { PAGE_CTX_NAV_TYPE_LABELS } from '@/shared/pageNavigation';
import { resolvePageContextPrefix } from '@/shared/pageRoutes';
import type {
  PageContextNavType,
  PageContextNodeData,
  ProjectLanguage,
  ProjectRole,
} from '@/shared/types';
import { createDefaultAccess, formatAccessSummary } from '@/shared/validation';
import { useProjectStore } from '@/store/useProjectStore';

const NAV_TYPE_ICONS: Record<Exclude<PageContextNavType, 'none'>, typeof PanelLeft> = {
  sidebar: PanelLeft,
  navbar: PanelTop,
  bottom_navbar: PanelBottom,
  sidebar_navbar: LayoutPanelTop,
};

export interface PageContextDropPreview {
  activeSlot: { col: number; row: number };
  cols: number;
  rows: number;
}

export interface PageContextRenderData extends Record<string, unknown> {
  nodeData: PageContextNodeData;
  pageCount?: number;
  roles?: ProjectRole[];
  language?: ProjectLanguage;
  isStatic?: boolean;
  dimmed?: boolean;
  highlighted?: boolean;
  dropPreview?: PageContextDropPreview | null;
}

export const PageContextNode = memo(function PageContextNode({ id, data, selected }: NodeProps) {
  const {
    nodeData,
    pageCount = 0,
    roles = [],
    language = 'id',
    isStatic = false,
    dimmed,
    highlighted,
    dropPreview,
  } = data as PageContextRenderData;
  const updateNodeSize = useProjectStore((s) => s.updateNodeSize);
  const addPageToContext = useProjectStore((s) => s.addPageToContext);

  const isDroppingHere = Boolean(dropPreview);
  const headerBgColor = nodeData.color || '#0369a1';
  const headerTextColor = getContrastTextColor(headerBgColor);
  const prefix = resolvePageContextPrefix(nodeData);
  const nav = nodeData.navigation && nodeData.navigation.type !== 'none' ? nodeData.navigation : null;
  const NavIcon = nav && nav.type !== 'none' ? NAV_TYPE_ICONS[nav.type] : null;
  const effectiveAccess = nodeData.defaultAccess ?? createDefaultAccess();
  const isPublic = effectiveAccess.visibility === 'public';
  const accessLabel = formatAccessSummary(effectiveAccess, roles, language);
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
      className={`relative flex h-full w-full flex-col rounded-2xl border-2 border-dashed p-3 transition ${
        dimmed ? 'opacity-35' : 'opacity-100'
      } ${
        isDroppingHere
          ? 'border-sky-500 bg-sky-500/[0.08] ring-2 ring-sky-500/30'
          : selected || highlighted
            ? 'border-sky-500/80 bg-card/85 dark:bg-card/65'
            : 'border-sky-400/55 bg-card/70 dark:border-sky-500/45 dark:bg-card/50'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="page-context-in"
        className="!h-3.5 !w-3.5 !border-2 !border-card !bg-sky-600 dark:!bg-sky-400"
      />

      <NodeResizer
        minWidth={MIN_CONTEXT_WIDTH}
        minHeight={MIN_CONTEXT_HEIGHT}
        isVisible={selected}
        lineClassName="!border-sky-500"
        handleClassName="!h-2.5 !w-2.5 !rounded !bg-sky-500 !border-card"
        onResizeEnd={(_event, params) => {
          updateNodeSize(id, { width: params.width, height: params.height });
        }}
      />

      {gridCells.map((cell) => (
        <div
          key={`${cell.col}:${cell.row}`}
          style={{
            left: CTX_PAD_X + cell.col * PAGE_CTX_COL_PITCH,
            top: PAGE_CTX_HEADER_H + cell.row * PAGE_CTX_ROW_PITCH,
            width: PAGE_WIDTH,
            height: PAGE_SLOT_HEIGHT,
          }}
          className={`pointer-events-none absolute flex items-center justify-center rounded-xl transition ${
            cell.isActive
              ? 'border-2 border-dashed border-sky-500 bg-sky-500/15 shadow-inner'
              : 'border border-dashed border-sky-400/35 bg-sky-500/[0.03]'
          }`}
        >
          {cell.isActive && (
            <span className="rounded-full bg-sky-700 px-2.5 py-0.5 text-[10px] font-semibold text-white shadow-sm">
              Lepas di sini
            </span>
          )}
        </div>
      ))}

      <div className="flex items-center justify-between gap-2">
        <span
          className="inline-flex min-w-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold shadow-sm"
          style={{ backgroundColor: headerBgColor, color: headerTextColor }}
          title={`${nodeData.name} (/${prefix})`}
        >
          <FolderKanban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{nodeData.name}</span>
          <span className="shrink-0 font-mono text-[10px] font-normal opacity-90">
            /{prefix}
          </span>
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addPageToContext(id);
          }}
          className="nodrag nopan inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-medium text-foreground shadow-xs transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title="Tambah halaman ke konteks ini"
        >
          <Plus className="h-3 w-3 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          <span>Halaman</span>
        </button>
      </div>

      {(!isStatic || (nav && NavIcon) || nodeData.description.trim() || true) && (
        <div className="mt-1.5 flex min-w-0 items-center gap-1.5">
          <span
            className={`inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-tight ${
              isSynced
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
            }`}
            title={isSynced ? 'Sudah di-update (OK)' : 'Perubahan belum di-update ke kode'}
          >
            {isSynced ? (
              <CheckCircle2 className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            ) : (
              <Clock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            )}
            <span>{isSynced ? 'OK' : 'Perlu update'}</span>
          </span>
          {!isStatic && (
            <span
              className={`inline-flex max-w-[120px] shrink-0 items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[10px] font-medium leading-tight ${
                isPublic
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/12 text-amber-800 dark:text-amber-300'
              }`}
              title={`Akses bawaan: ${accessLabel}`}
            >
              {isPublic ? (
                <Globe className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">
                {isPublic ? 'Public' : accessLabel.replace(/^Private \(|\)$/g, '')}
              </span>
            </span>
          )}
          {nav && NavIcon && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium leading-tight text-sky-800 dark:border-sky-400/25 dark:bg-sky-400/15 dark:text-sky-200">
              <NavIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {PAGE_CTX_NAV_TYPE_LABELS[nav.type].id} · {nav.items.length} menu
              </span>
            </span>
          )}
          {nodeData.description.trim() && (
            <p className="min-w-0 flex-1 truncate text-[11px] leading-tight text-muted-foreground">
              {nodeData.description}
            </p>
          )}
        </div>
      )}

      {pageCount === 0 && !isDroppingHere && (
        <div className="pointer-events-none flex flex-1 items-center justify-center p-4 text-center">
          <p className="text-[11px] text-muted-foreground">
            Klik <span className="font-medium text-foreground">+ Halaman</span> atau tarik kartu halaman ke sini
          </p>
        </div>
      )}
    </div>
  );
});
