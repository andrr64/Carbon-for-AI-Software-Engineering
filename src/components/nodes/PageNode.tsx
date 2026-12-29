import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  AlertTriangle,
  CheckCircle2,
  CornerDownRight,
  Globe,
  Image as ImageIcon,
  LayoutPanelTop,
  Lock,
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
  const shortAccessLabel = isPublic ? 'Public' : accessLabel.replace(/^Private \(|\)$/g, '');

  return (
    <div
      className={`w-60 rounded-[14px] border bg-card p-3 transition-[transform,box-shadow,border-color,opacity] duration-150 ${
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
        position={Position.Left}
        id="page-in"
        className="!h-3 !w-3 !border-2 !border-card !bg-sky-500 dark:!bg-sky-400"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold leading-snug text-foreground">
            {nodeData.name}
          </h3>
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
                  className="h-3 w-3 shrink-0 text-[#0369a1] dark:text-[#7dd3fc]"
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
                        <span className="font-medium text-[#0369a1] dark:text-[#7dd3fc]">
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
        </div>

        {isSynced ? (
          <span
            className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400"
            title="Sudah di-update (OK)"
            aria-label="Sudah di-update"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        ) : (
          <span
            className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-200"
            title="Perubahan belum di-update ke kode"
          >
            Perlu update
          </span>
        )}
      </div>

      {ownNav && OwnNavIcon && (
        <div className="mt-1.5 flex items-center gap-1 text-[10px] font-medium text-[#0369a1] dark:text-[#7dd3fc]">
          <OwnNavIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {PAGE_CTX_NAV_TYPE_LABELS[ownNav.type].id} · {ownNav.items.length} menu
          </span>
        </div>
      )}

      {sections.length > 0 ? (
        <div className="mt-2 divide-y divide-border/75 border-t border-border/75">
          {previewSections.map((sec, idx) => {
            const label = sec.title.trim() || sec.content.trim() || `Bagian ${idx + 1}`;
            const gridCount = sec.grid?.items.length ?? 0;
            return (
              <div
                key={sec.id}
                className="flex items-center justify-between gap-1.5 py-1 text-[11px]"
              >
                <span className="min-w-0 truncate text-foreground/90">
                  {idx + 1}. {label}
                </span>
                {sec.grid && gridCount > 0 && (
                  <span
                    className="shrink-0 font-mono text-[10px] text-muted-foreground"
                    title={`Grid ${sec.grid.columns} kolom · ${gridCount} item`}
                  >
                    {sec.grid.columns}×{gridCount}
                  </span>
                )}
              </div>
            );
          })}
          {extraSections > 0 && (
            <p className="py-1 text-[10px] text-muted-foreground">
              +{extraSections} bagian lainnya
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2 border-t border-border/75 pt-2 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
          {nodeData.description.trim() || 'Belum ada isi halaman.'}
        </p>
      )}

      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/75 pt-2 text-[11px] text-muted-foreground">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addPageSection(id, { selectPage: true });
          }}
          className="nodrag nopan inline-flex cursor-pointer items-center gap-1 rounded font-medium text-[#0369a1] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-[#7dd3fc]"
          title="Tambah bagian baru"
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
          <span>Bagian</span>
        </button>

        <div className="flex min-w-0 items-center gap-2">
          {nodeData.images.length > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground">
              <ImageIcon className="h-3 w-3" aria-hidden="true" />
              <span>{nodeData.images.length}</span>
            </span>
          )}
          {!isStatic && (
            <span
              className="inline-flex max-w-[112px] items-center gap-1 truncate text-[10px] text-muted-foreground"
              title={accessLabel}
            >
              {isPublic ? (
                <Globe className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{shortAccessLabel}</span>
            </span>
          )}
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
