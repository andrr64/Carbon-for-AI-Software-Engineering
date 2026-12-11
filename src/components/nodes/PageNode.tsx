import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Globe, Image as ImageIcon, Lock, Monitor } from 'lucide-react';
import type { PageNodeData, ProjectLanguage, ProjectRole } from '../../shared/types';
import { formatAccessSummary } from '../../shared/validation';

export interface PageNodeRenderData extends Record<string, unknown> {
  nodeData: PageNodeData;
  roles: ProjectRole[];
  language: ProjectLanguage;
  isStatic?: boolean;
  dimmed?: boolean;
  highlighted?: boolean;
}

export const PageNode = memo(function PageNode({ data, selected, dragging }: NodeProps) {
  const { nodeData, roles, language, isStatic, dimmed, highlighted } =
    data as PageNodeRenderData;
  const isPublic = nodeData.access.visibility === 'public';
  const accessLabel = formatAccessSummary(nodeData.access, roles, language);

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
          <Monitor className="h-3 w-3" />
          Page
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
      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
        {nodeData.description.trim() || 'Belum ada deskripsi alur.'}
      </p>

      <div className="mt-2.5 flex items-center justify-end border-t border-border pt-2 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
          <ImageIcon className="h-3 w-3 text-sky-500 dark:text-sky-400" />
          {nodeData.images.length} gambar
        </span>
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
