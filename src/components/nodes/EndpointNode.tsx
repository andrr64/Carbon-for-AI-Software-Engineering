import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CornerDownRight,
  Globe,
  Lock,
  Server,
} from 'lucide-react';
import { getActiveEndpointPagination } from '@/shared/endpointPagination';
import type { CrudOperation, EndpointNodeData, ProjectLanguage, ProjectRole } from '@/shared/types';
import { formatAccessSummary } from '@/shared/validation';

export interface EndpointNodeRenderData extends Record<string, unknown> {
  nodeData: EndpointNodeData;
  boundedContextName: string | null;
  roles: ProjectRole[];
  language: ProjectLanguage;
  resolvedPath?: string;
  parentPrefixPath?: string;
  parentEndpointName?: string | null;
  hasDuplicatePath?: boolean;
  dimmed?: boolean;
  highlighted?: boolean;
}

const CRUD_BADGE_COLORS: Record<CrudOperation, string> = {
  create: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  read: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  update: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  delete: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
};

export const EndpointNode = memo(function EndpointNode({ data, selected, dragging }: NodeProps) {
  const {
    nodeData,
    boundedContextName,
    roles,
    language,
    resolvedPath,
    parentPrefixPath,
    parentEndpointName,
    hasDuplicatePath,
    dimmed,
    highlighted,
  } = data as EndpointNodeRenderData;
  const isPublic = nodeData.access.visibility === 'public';
  const accessLabel = formatAccessSummary(nodeData.access, roles, language);
  const isSynced = nodeData.syncStatus === 'synced';
  const pagination = getActiveEndpointPagination(nodeData);

  return (
    <div
      className={`w-60 rounded-xl border bg-card p-3 transition-[transform,box-shadow,border-color,opacity] duration-150 ${
        dragging ? 'scale-[1.02] shadow-xl' : 'shadow-md'
      } ${
        dimmed ? 'opacity-30' : 'opacity-100'
      } ${
        selected || highlighted
          ? 'border-violet-500 ring-2 ring-violet-500/30'
          : 'border-border hover:border-ring'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="endpoint-in"
        className="!h-3 !w-3 !border-2 !border-card !bg-violet-500 dark:!bg-violet-400"
      />

      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">
          <Server className="h-3 w-3" aria-hidden="true" />
          Proses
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
        </div>
      </div>

      <h3 className="truncate text-sm font-semibold text-foreground">{nodeData.name}</h3>

      {resolvedPath && (
        <div
          className="mt-0.5 flex items-center gap-1 font-mono text-[11px]"
          title={
            hasDuplicatePath
              ? `${resolvedPath} (alamat API bentrok dengan aksi yang sama)`
              : parentEndpointName
                ? `Anak dari ${parentEndpointName} · ${resolvedPath}`
                : resolvedPath
          }
        >
          {parentEndpointName && (
            <CornerDownRight
              className="h-3 w-3 shrink-0 text-violet-600 dark:text-violet-400"
              aria-hidden="true"
            />
          )}
          <span className="min-w-0 truncate">
            {parentPrefixPath && resolvedPath.startsWith(parentPrefixPath) ? (
              <>
                <span className="font-medium text-violet-700 dark:text-violet-300">
                  {parentPrefixPath}
                </span>
                <span className="text-muted-foreground">
                  {resolvedPath.slice(parentPrefixPath.length)}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">{resolvedPath}</span>
            )}
          </span>
          {hasDuplicatePath && (
            <AlertTriangle
              className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400"
              aria-label="Alamat API bentrok dengan proses lain"
            />
          )}
        </div>
      )}

      <div className="mt-1.5 flex flex-wrap gap-1">
        {nodeData.crud.length === 0 ? (
          <span className="text-[10px] italic text-muted-foreground">Belum pilih CRUD</span>
        ) : (
          nodeData.crud.map((op) => (
            <span
              key={op}
              className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${CRUD_BADGE_COLORS[op]}`}
            >
              {op}
            </span>
          ))
        )}
        {pagination && (
          <span
            className="rounded border border-sky-500/35 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-sky-700 dark:text-sky-300"
            title={
              pagination.style === 'cursor'
                ? `Pagination Cursor (?cursor, ?limit 1..${pagination.maxLimit}, default ${pagination.defaultLimit})`
                : `Pagination Halaman (?page, ?limit 1..${pagination.maxLimit}, default ${pagination.defaultLimit})`
            }
          >
            {pagination.style === 'cursor'
              ? `Cursor <=${pagination.maxLimit}`
              : `Page <=${pagination.maxLimit}`}
          </span>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2 text-[10px] text-muted-foreground">
        <span className="truncate">
          {boundedContextName ? `Kelompok: ${boundedContextName}` : 'Berdiri sendiri'}
        </span>
        {nodeData.params && nodeData.params.length > 0 && (
          <span
            className="shrink-0 font-mono text-[10px] text-foreground/80"
            title={nodeData.params
              .map((p) =>
                p.in === 'body' ? `{${p.name}}` : `${p.in === 'path' ? ':' : '?'}${p.name}`,
              )
              .join(', ')}
          >
            {nodeData.params.length} param
          </span>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        id="endpoint-out"
        className="!h-3 !w-3 !border-2 !border-card !bg-violet-500 dark:!bg-violet-400"
      />
    </div>
  );
});
