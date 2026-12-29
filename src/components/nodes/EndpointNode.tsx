import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  AlertTriangle,
  CheckCircle2,
  CornerDownRight,
  Globe,
  Lock,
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

const CRUD_LABELS: Record<ProjectLanguage, Record<CrudOperation, string>> = {
  id: { create: 'Tambah', read: 'Lihat', update: 'Ubah', delete: 'Hapus' },
  en: { create: 'Create', read: 'Read', update: 'Update', delete: 'Delete' },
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
  const shortAccessLabel = isPublic ? 'Public' : accessLabel.replace(/^Private \(|\)$/g, '');
  const isSynced = nodeData.syncStatus === 'synced';
  const pagination = getActiveEndpointPagination(nodeData);
  const crudLabels = CRUD_LABELS[language];
  const paramCount = nodeData.params?.length ?? 0;

  const operationLine =
    nodeData.crud.length === 0
      ? 'Belum pilih aksi'
      : nodeData.crud.map((op) => crudLabels[op]).join(' · ');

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
        id="endpoint-in"
        className="!h-3 !w-3 !border-2 !border-card !bg-violet-500 dark:!bg-violet-400"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold leading-snug text-foreground">
            {nodeData.name}
          </h3>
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
                  className="h-3 w-3 shrink-0 text-[#5b21b6] dark:text-[#d8b4fe]"
                  aria-hidden="true"
                />
              )}
              <span className="min-w-0 truncate">
                {parentPrefixPath && resolvedPath.startsWith(parentPrefixPath) ? (
                  <>
                    <span className="font-medium text-[#5b21b6] dark:text-[#d8b4fe]">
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

      <p
        className="mt-2 text-[11px] font-medium text-muted-foreground"
        title={
          pagination
            ? pagination.style === 'cursor'
              ? `Pagination Cursor (?cursor, ?limit 1..${pagination.maxLimit}, default ${pagination.defaultLimit})`
              : `Pagination Halaman (?page, ?limit 1..${pagination.maxLimit}, default ${pagination.defaultLimit})`
            : undefined
        }
      >
        {operationLine}
        {pagination
          ? ` · ${pagination.style === 'cursor' ? 'Cursor' : 'Hal'} <= ${pagination.maxLimit}`
          : ''}
      </p>

      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/75 pt-2 text-[10px] text-muted-foreground">
        <span
          className="inline-flex min-w-0 items-center gap-1 truncate"
          title={boundedContextName ? `${accessLabel} · ${boundedContextName}` : accessLabel}
        >
          {isPublic ? (
            <Globe className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          ) : (
            <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">{shortAccessLabel}</span>
        </span>
        {paramCount > 0 && (
          <span
            className="shrink-0 font-mono text-[10px] text-muted-foreground"
            title={nodeData.params!
              .map((p) =>
                p.in === 'body' ? `{${p.name}}` : `${p.in === 'path' ? ':' : '?'}${p.name}`,
              )
              .join(', ')}
          >
            {paramCount} input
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
