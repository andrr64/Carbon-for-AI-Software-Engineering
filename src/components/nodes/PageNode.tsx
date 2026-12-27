import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CornerDownRight,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LayoutPanelTop,
  Lock,
  Monitor,
  PanelBottom,
  PanelLeft,
  PanelTop,
  Plus,
} from 'lucide-react';
import { PAGE_CTX_NAV_TYPE_LABELS } from '@/shared/pageNavigation';
import { getPageSections } from '@/shared/pageSections';
import type {
  PageContextNavType,
  PageNodeData,
  ProjectLanguage,
  ProjectRole,
} from '@/shared/types';
import { formatAccessSummary } from '@/shared/validation';
import { useProjectStore } from '@/store/useProjectStore';

const PAGE_NAV_ICONS: Record<Exclude<PageContextNavType, 'none'>, typeof PanelLeft> = {
  sidebar: PanelLeft,
  navbar: PanelTop,
  bottom_navbar: PanelBottom,
  sidebar_navbar: LayoutPanelTop,
};

export interface PageNodeRenderData extends Record<string, unknown> {
  nodeData: PageNodeData;
  roles: ProjectRole[];
  language: ProjectLanguage;
  resolvedUrl?: string;
  contextPrefix?: string | null;
  parentPageName?: string | null;
  parentPrefixPath?: string;
  hasDuplicateUrl?: boolean;
  isStatic?: boolean;
  dimmed?: boolean;
  highlighted?: boolean;
}

export const PageNode = memo(function PageNode({ id, data, selected, dragging }: NodeProps) {
  const {
    nodeData,
    roles,
    language,
    resolvedUrl,
    contextPrefix,
    parentPageName,
    parentPrefixPath,
    hasDuplicateUrl,
    isStatic,
    dimmed,
    highlighted,
  } = data as PageNodeRenderData;
  const addPageSection = useProjectStore((s) => s.addPageSection);
  const isPublic = nodeData.access.visibility === 'public';
  const accessLabel = formatAccessSummary(nodeData.access, roles, language);
  const isSynced = nodeData.syncStatus === 'synced';
  const sections = getPageSections(nodeData);
  const previewSections = sections.slice(0, 4);
  const extraSections = Math.max(0, sections.length - previewSections.length);
  const ownNav =
    nodeData.navigation && nodeData.navigation.type !== 'none' ? nodeData.navigation : null;
  const OwnNavIcon = ownNav && ownNav.type !== 'none' ? PAGE_NAV_ICONS[ownNav.type] : null;

  return (
    <div
      className={`w-60 rounded-xl border bg-card p-3 transition-[transform,box-shadow,border-color,opacity] duration-150 ${
        dragging ? 'scale-[1.02] shadow-xl' : 'shadow-md'
      } ${
        dimmed ? 'opacity-30' : 'opacity-100'
      } ${
        selected || highlighted
          ? 'border-sky-500 ring-2 ring-sky-500/30'
          : 'border-border hover:border-ring'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="page-in"
        className="!h-3 !w-3 !border-2 !border-card !bg-sky-500 dark:!bg-sky-400"
      />
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">
          <Monitor className="h-3 w-3" aria-hidden="true" />
          Halaman
        </span>
        <div className="flex min-w-0 items-center gap-1">
          <span
            className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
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
              className={`inline-flex max-w-[92px] items-center gap-1 truncate rounded-full px-2 py-0.5 text-[10px] font-medium ${
                isPublic
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
              }`}
              title={accessLabel}
            >
              {isPublic ? <Globe className="h-2.5 w-2.5 shrink-0" /> : <Lock className="h-2.5 w-2.5 shrink-0" />}
              <span className="truncate">{isPublic ? 'Public' : accessLabel.replace(/^Private \(|\)$/g, '')}</span>
            </span>
          )}
        </div>
      </div>

      <h3 className="truncate text-sm font-semibold text-foreground">{nodeData.name}</h3>

      {resolvedUrl && (
        <div
          className="mt-0.5 flex items-center gap-1 font-mono text-[11px]"
          title={
            hasDuplicateUrl
              ? `${resolvedUrl} (alamat ini sudah dipakai halaman lain)`
              : parentPageName
                ? `Anak dari ${parentPageName} · ${resolvedUrl}`
                : resolvedUrl
          }
        >
          {parentPageName && (
            <CornerDownRight
              className="h-3 w-3 shrink-0 text-sky-600 dark:text-sky-400"
              aria-hidden="true"
            />
          )}
          <span className="min-w-0 truncate">
            {(() => {
              const highlightPrefix =
                parentPrefixPath || (contextPrefix ? `/${contextPrefix}` : '');
              if (highlightPrefix && resolvedUrl.startsWith(highlightPrefix)) {
                return (
                  <>
                    <span className="font-medium text-sky-700 dark:text-sky-300">
                      {highlightPrefix}
                    </span>
                    <span className="text-muted-foreground">
                      {resolvedUrl.slice(highlightPrefix.length)}
                    </span>
                  </>
                );
              }
              return <span className="text-muted-foreground">{resolvedUrl}</span>;
            })()}
          </span>
          {hasDuplicateUrl && (
            <AlertTriangle
              className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400"
              aria-label="Alamat ini sudah dipakai halaman lain"
            />
          )}
        </div>
      )}

      {ownNav && OwnNavIcon && (
        <div className="mt-1.5 flex items-center">
          <span className="inline-flex max-w-full items-center gap-1 rounded-md border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium leading-tight text-sky-800 dark:border-sky-400/25 dark:bg-sky-400/15 dark:text-sky-200">
            <OwnNavIcon className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {PAGE_CTX_NAV_TYPE_LABELS[ownNav.type].id} · {ownNav.items.length} menu
            </span>
          </span>
        </div>
      )}

      {sections.length > 0 ? (
        <div className="mt-2 space-y-1">
          {previewSections.map((sec, idx) => {
            const label = sec.title.trim() || sec.content.trim() || `Section ${idx + 1}`;
            const gridCount = sec.grid?.items.length ?? 0;
            return (
              <div
                key={sec.id}
                className="flex items-center justify-between gap-1.5 rounded-md border border-sky-500/20 bg-sky-500/[0.06] px-2 py-1 text-[10px]"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="shrink-0 font-mono font-bold text-sky-700 dark:text-sky-300">
                    S{idx + 1}
                  </span>
                  <span className="min-w-0 truncate text-foreground/85">{label}</span>
                </div>
                {sec.grid && gridCount > 0 && (
                  <span
                    className="inline-flex shrink-0 items-center gap-0.5 rounded bg-sky-500/15 px-1 py-0.5 font-mono text-[9px] font-semibold text-sky-700 dark:text-sky-300"
                    title={`Grid ${sec.grid.columns} kolom · ${gridCount} item`}
                  >
                    <LayoutGrid className="h-2.5 w-2.5" />
                    {sec.grid.columns}×{gridCount}
                  </span>
                )}
              </div>
            );
          })}
          {extraSections > 0 && (
            <p className="px-0.5 text-[10px] text-muted-foreground">
              +{extraSections} section lainnya
            </p>
          )}
        </div>
      ) : (
        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
          {nodeData.description.trim() || 'Belum ada isi halaman.'}
        </p>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border pt-2 text-[10px] text-muted-foreground">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addPageSection(id, { selectPage: true });
          }}
          className="nodrag nopan inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-background/80 px-1.5 py-0.5 font-medium text-foreground transition hover:border-sky-500/60 hover:bg-sky-500/10 hover:text-sky-700 dark:hover:text-sky-300"
          title="Tambah section baru"
        >
          <Plus className="h-2.5 w-2.5 text-sky-500 dark:text-sky-400" />
          <span>Section</span>
        </button>

        <div className="flex items-center gap-2.5">
          {sections.length > 0 && (
            <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
              <Layers className="h-3 w-3 text-sky-500 dark:text-sky-400" />
              {sections.length}
            </span>
          )}
          <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
            <ImageIcon className="h-3 w-3 text-sky-500 dark:text-sky-400" />
            {nodeData.images.length} gambar
          </span>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        id="page-out"
        className="!h-3 !w-3 !border-2 !border-card !bg-sky-500 dark:!bg-sky-400"
      />
    </div>
  );
});
