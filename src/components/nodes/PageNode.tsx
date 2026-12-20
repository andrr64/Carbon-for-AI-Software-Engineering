import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Globe, Image as ImageIcon, Layers, LayoutGrid, Lock, Monitor, Plus } from 'lucide-react';
import { getPageSections } from '@/shared/pageSections';
import type { PageNodeData, ProjectLanguage, ProjectRole } from '@/shared/types';
import { formatAccessSummary } from '@/shared/validation';
import { useProjectStore } from '@/store/useProjectStore';

export interface PageNodeRenderData extends Record<string, unknown> {
  nodeData: PageNodeData;
  roles: ProjectRole[];
  language: ProjectLanguage;
  isStatic?: boolean;
  dimmed?: boolean;
  highlighted?: boolean;
}

export const PageNode = memo(function PageNode({ id, data, selected, dragging }: NodeProps) {
  const { nodeData, roles, language, isStatic, dimmed, highlighted } =
    data as PageNodeRenderData;
  const addPageSection = useProjectStore((s) => s.addPageSection);
  const isPublic = nodeData.access.visibility === 'public';
  const accessLabel = formatAccessSummary(nodeData.access, roles, language);
  const sections = getPageSections(nodeData);
  const previewSections = sections.slice(0, 4);
  const extraSections = Math.max(0, sections.length - previewSections.length);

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
        {!isStatic && (
          <span
            className={`inline-flex max-w-[130px] items-center gap-1 truncate rounded-full px-2 py-0.5 text-[10px] font-medium ${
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

      <h3 className="truncate text-sm font-semibold text-foreground">{nodeData.name}</h3>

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
          {nodeData.description.trim() || 'Belum ada section atau deskripsi alur.'}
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
          title="Tambah visual section baru"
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
