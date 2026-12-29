import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, FileText, Link2, Plus, Server, Shield, ShieldCheck, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import {
  areAccessControlsEqual,
  cloneAccessControl,
  collectEndpointDescendantIds,
} from '@/shared/accessCascade';
import { findUnsafeUrlParams, isSensitiveParamName } from '@/shared/browserSystem';
import {
  MAX_PAGINATION_HARD_CAP,
  createDefaultEndpointPagination,
  getActiveEndpointPagination,
  sanitizeEndpointPagination,
} from '@/shared/endpointPagination';
import {
  findDuplicateEndpointPaths,
  resolveEndpointHierarchy,
  wouldCreateEndpointCycle,
} from '@/shared/endpointRoutes';
import { normalizePageRoutePath } from '@/shared/pageRoutes';
import { generateBuildEndpointPrompt } from '@/shared/prompts';
import type {
  BoundedContextNodeData,
  CrudOperation,
  EndpointNodeData,
  EndpointPaginationStyle,
  EndpointParam,
  EndpointParamLocation,
  EndpointParamType,
  VcmNode,
} from '@/shared/types';
import { createDefaultAccess, slugify } from '@/shared/validation';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { AccessControlEditor } from './AccessControlEditor';
import { InspectorCard, InspectorLayout, type InspectorTab } from './InspectorLayout';
import { ParamTokenTextarea } from './ParamTokenTextarea';

interface EndpointInspectorProps {
  node: VcmNode<EndpointNodeData>;
}

type EndpointInspectorTabId = 'workflow' | 'params' | 'access';

const CRUD_OPTIONS: Array<{
  value: CrudOperation;
  label: string;
  techLabel: string;
  dotClass: string;
}> = [
  {
    value: 'create',
    label: 'Tambah',
    techLabel: 'Create',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
  },
  {
    value: 'read',
    label: 'Lihat',
    techLabel: 'Read',
    dotClass: 'bg-sky-600 dark:bg-sky-400',
  },
  {
    value: 'update',
    label: 'Ubah',
    techLabel: 'Update',
    dotClass: 'bg-amber-600 dark:bg-amber-400',
  },
  {
    value: 'delete',
    label: 'Hapus',
    techLabel: 'Delete',
    dotClass: 'bg-rose-600 dark:bg-rose-400',
  },
];

const PARAM_TYPES: Array<{ value: EndpointParamType; label: string }> = [
  { value: 'string', label: 'Teks' },
  { value: 'number', label: 'Angka' },
  { value: 'boolean', label: 'Ya/Tidak' },
];

const QUICK_PARAM_PRESETS: Array<{
  label: string;
  name: string;
  in: EndpointParamLocation;
  type: EndpointParamType;
  required: boolean;
  example: string;
}> = [
  { label: '+ Field Body ({nama})', name: 'nama', in: 'body', type: 'string', required: true, example: 'Budi' },
  { label: '+ ID data (:id)', name: 'id', in: 'path', type: 'string', required: true, example: '42' },
  { label: '+ Pencarian (?cari)', name: 'cari', in: 'query', type: 'string', required: false, example: 'kopi' },
  { label: '+ Halaman (?halaman)', name: 'halaman', in: 'query', type: 'number', required: false, example: '1' },
];

function formatParamToken(paramIn: EndpointParamLocation, name: string): string {
  if (paramIn === 'body') return `{${name}}`;
  return `${paramIn === 'path' ? ':' : '?'}${name}`;
}

function getDefaultParamLocation(crud: CrudOperation[]): EndpointParamLocation {
  return crud.length === 1 && crud[0] === 'read' ? 'query' : 'body';
}

export function EndpointInspector({ node }: EndpointInspectorProps) {
  const { project, updateEndpointData, setNodesSyncStatus, deleteNode, showToast } =
    useProjectStore(
      useShallow((s) => ({
        project: s.project,
        updateEndpointData: s.updateEndpointData,
        setNodesSyncStatus: s.setNodesSyncStatus,
        deleteNode: s.deleteNode,
        showToast: s.showToast,
      })),
    );
  const params = node.data.params ?? [];
  const [activeTab, setActiveTab] = useState<EndpointInspectorTabId>('workflow');
  const [showCustomRoute, setShowCustomRoute] = useState(false);
  const [newParamName, setNewParamName] = useState('');
  const [newParamIn, setNewParamIn] = useState<EndpointParamLocation>(() =>
    getDefaultParamLocation(node.data.crud),
  );
  const descRef = useRef<HTMLTextAreaElement | null>(null);
  const newParamInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActiveTab('workflow');
    setShowCustomRoute(false);
    setNewParamName('');
    setNewParamIn(getDefaultParamLocation(node.data.crud));
  }, [node.id]);

  const epRouteMap = useMemo(
    () => (project ? resolveEndpointHierarchy(project.nodes) : null),
    [project?.nodes],
  );
  const duplicatePaths = useMemo(
    () => (project ? findDuplicateEndpointPaths(project.nodes) : null),
    [project?.nodes],
  );

  if (!project || !epRouteMap || !duplicatePaths) return null;

  const contexts = project.nodes.filter(
    (n): n is VcmNode<BoundedContextNodeData> => n.type === 'bounded_context',
  );
  const epRoute = epRouteMap?.get(node.id);
  const candidateParentEndpoints = project.nodes.filter(
    (n): n is VcmNode<EndpointNodeData> =>
      n.type === 'endpoint' && !wouldCreateEndpointCycle(project.nodes, node.id, n.id),
  );
  const fullPath = epRoute?.fullPath ?? `/api/${slugify(node.data.name)}`;
  const routePrefixDisplay = `${epRoute?.parentPrefixPath ?? '/api'}/`;
  const autoSegment = slugify(node.data.name);
  const hasCustomRoute = Boolean(node.data.routePath?.trim());
  const conflictingIds = (duplicatePaths?.get(fullPath) ?? []).filter((id) => id !== node.id);
  const isThisNodeConflicting = duplicatePaths?.get(fullPath)?.includes(node.id) ?? false;
  const conflictingNames = isThisNodeConflicting
    ? conflictingIds.map((id) => project.nodes.find((n) => n.id === id)?.data.name ?? id)
    : [];
  const isRouteEditorOpen = showCustomRoute || conflictingNames.length > 0;
  const bodyParams = params.filter((p) => p.in === 'body');
  const pathParams = params.filter((p) => p.in === 'path');
  const queryParams = params.filter((p) => p.in === 'query');
  const unsafeUrlParams = findUnsafeUrlParams(params, node.data.crud);
  const unsafeUrlParamIds = new Set(unsafeUrlParams.map((p) => p.id));
  const descendantEndpointCount = collectEndpointDescendantIds(project.nodes, [node.id]).size;
  const parentEndpoint = node.data.parentEndpointId
    ? project.nodes.find(
        (n): n is VcmNode<EndpointNodeData> =>
          n.id === node.data.parentEndpointId && n.type === 'endpoint',
      )
    : undefined;
  const activeContext = node.data.boundedContextId
    ? contexts.find((ctx) => ctx.id === node.data.boundedContextId)
    : undefined;
  const accessSource = parentEndpoint
    ? {
        label: parentEndpoint.data.name,
        access: parentEndpoint.data.access,
      }
    : activeContext
      ? {
          label: `grup ${activeContext.data.name}`,
          access: activeContext.data.defaultAccess ?? createDefaultAccess(),
        }
      : null;
  const isManualAccessOverride =
    accessSource !== null && !areAccessControlsEqual(node.data.access, accessSource.access);
  const hasReadCrud = node.data.crud.includes('read');
  const activePagination = getActiveEndpointPagination(node.data);

  const toggleCrud = (op: CrudOperation) => {
    const exists = node.data.crud.includes(op);
    const next = exists
      ? node.data.crud.filter((item) => item !== op)
      : [...node.data.crud, op];
    updateEndpointData(node.id, {
      crud: next,
      ...(op === 'read' && exists ? { pagination: undefined } : {}),
    });
  };

  const updatePagination = (patch: Partial<NonNullable<EndpointNodeData['pagination']>>) => {
    const current = activePagination ?? createDefaultEndpointPagination('offset');
    const nextMaxLimit =
      patch.maxLimit !== undefined
        ? Math.min(MAX_PAGINATION_HARD_CAP, Math.max(1, Math.floor(patch.maxLimit)))
        : current.maxLimit;
    const nextDefaultLimit =
      patch.defaultLimit !== undefined
        ? Math.min(nextMaxLimit, Math.max(1, Math.floor(patch.defaultLimit)))
        : Math.min(current.defaultLimit, nextMaxLimit);
    const next = sanitizeEndpointPagination({
      enabled: true,
      style: patch.style ?? current.style,
      maxLimit: nextMaxLimit,
      defaultLimit: nextDefaultLimit,
    });
    updateEndpointData(node.id, { pagination: next });
  };

  const addParam = (draft: Omit<EndpointParam, 'id'>) => {
    const cleanName = draft.name.trim().replace(/^[:?{}]+|[{}]+$/g, '');
    if (!cleanName) return;
    const nextParam: EndpointParam = {
      id: `param_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      ...draft,
      name: cleanName,
      required: draft.in === 'path' ? true : draft.required,
    };
    updateEndpointData(node.id, { params: [...params, nextParam] });
  };

  const moveUnsafeParamsToBody = () => {
    if (unsafeUrlParams.length === 0) return;
    updateEndpointData(node.id, {
      params: params.map((item) =>
        unsafeUrlParamIds.has(item.id) ? { ...item, in: 'body' } : item,
      ),
    });
    showToast(`${unsafeUrlParams.length} input dipindah ke Body (JSON)`);
  };

  const insertParamTokenIntoDesc = (paramIn: EndpointParamLocation, name: string) => {
    const token = formatParamToken(paramIn, name);
    const el = descRef.current;
    const current = node.data.description;
    if (!el) {
      const sep = current.length > 0 && !/\s$/.test(current) ? ' ' : '';
      updateEndpointData(node.id, { description: `${current}${sep}${token}` });
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const before = current.slice(0, start);
    const after = current.slice(end);
    const needLeadSpace = before.length > 0 && !/\s$/.test(before);
    const needTrailSpace = after.length > 0 && !/^\s/.test(after);
    const inserted = `${needLeadSpace ? ' ' : ''}${token}${needTrailSpace ? ' ' : ''}`;
    const nextText = `${before}${inserted}${after}`;
    updateEndpointData(node.id, { description: nextText });
    requestAnimationFrame(() => {
      el.focus();
      const nextPos = before.length + inserted.length;
      el.setSelectionRange(nextPos, nextPos);
    });
  };

  const goToParamsTab = () => {
    setActiveTab('params');
    requestAnimationFrame(() => {
      newParamInputRef.current?.focus();
    });
  };

  const handleAddParamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newParamName.trim().replace(/^[:?{}]+|[{}]+$/g, '');
    if (!cleanName) return;
    const isSensitive = newParamIn !== 'body' && isSensitiveParamName(cleanName);
    const targetIn: EndpointParamLocation = isSensitive ? 'body' : newParamIn;
    addParam({
      name: cleanName,
      in: targetIn,
      type: 'string',
      required: targetIn === 'path' || targetIn === 'body',
      example: '',
    });
    if (isSensitive) {
      showToast(`Input sensitif "${cleanName}" otomatis ditempatkan di Body (JSON)`);
    }
    setNewParamName('');
  };

  const updateParam = (paramId: string, partial: Partial<EndpointParam>) => {
    updateEndpointData(node.id, {
      params: params.map((item) => {
        if (item.id !== paramId) return item;
        const merged = { ...item, ...partial };
        if (merged.in === 'path') {
          merged.required = true;
        }
        return merged;
      }),
    });
  };

  const removeParam = (paramId: string) => {
    updateEndpointData(node.id, {
      params: params.filter((item) => item.id !== paramId),
    });
  };

  const renderParamList = (title: string, subtitle: string, items: EndpointParam[]) => (
    <section className="space-y-2">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-foreground">{title}</h3>
          <span className="font-mono text-xs text-muted-foreground">{items.length}</span>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
      </div>

      <div className="divide-y divide-border/70 border-y border-border/70">
        {items.map((item) => {
          const isPath = item.in === 'path';
          const isBody = item.in === 'body';
          const isFlagged = unsafeUrlParamIds.has(item.id);
          return (
            <div key={item.id} className="space-y-2 py-3">
              <div className="flex items-center gap-1.5">
                <Select
                  value={item.in}
                  onChange={(e) => {
                    const nextIn = e.target.value as EndpointParamLocation;
                    updateParam(item.id, {
                      in: nextIn,
                      required: nextIn === 'path' ? true : item.required,
                    });
                  }}
                  aria-label={`Lokasi input ${item.name}`}
                  title="Pilih lokasi kirim data: Body JSON (aman), Path (:id), atau Query (?filter)"
                  className={cn(
                    'h-8 w-auto shrink-0 px-1.5 font-mono text-[11px] font-semibold',
                    isBody
                      ? 'border-emerald-300/80 bg-emerald-500/8 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-200'
                      : isPath
                        ? 'border-sky-300/80 bg-sky-500/8 text-sky-900 dark:border-sky-700 dark:bg-sky-500/15 dark:text-sky-200'
                        : 'border-dashed border-violet-300/80 bg-violet-500/8 text-violet-900 dark:border-violet-700 dark:bg-violet-500/15 dark:text-violet-200',
                    isFlagged && 'border-red-500/70 ring-1 ring-red-500/40',
                  )}
                >
                  <option value="body">Body</option>
                  <option value="path">Path</option>
                  <option value="query">Query</option>
                </Select>

                <Input
                  value={item.name}
                  onChange={(e) => updateParam(item.id, { name: e.target.value })}
                  aria-label={`Nama input ${item.name}`}
                  className="h-8 min-w-0 flex-1 bg-background/60 px-2 font-mono text-xs"
                />

                <Select
                  value={item.type}
                  onChange={(e) =>
                    updateParam(item.id, { type: e.target.value as EndpointParamType })
                  }
                  aria-label={`Jenis nilai ${item.name}`}
                  className="h-8 w-auto bg-background/60 px-2 text-xs"
                >
                  {PARAM_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeParam(item.id)}
                  className="h-8 w-8 shrink-0 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                  aria-label={`Hapus input ${item.name}`}
                  title="Hapus"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>

              <div className="flex items-center gap-3">
                <label
                  className={cn(
                    'flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground',
                    isPath ? 'cursor-not-allowed opacity-75' : 'cursor-pointer',
                  )}
                  title={isPath ? 'ID di alamat web selalu wajib' : 'Tandai wajib diisi'}
                >
                  <input
                    type="checkbox"
                    checked={isPath ? true : item.required}
                    disabled={isPath}
                    onChange={(e) => updateParam(item.id, { required: e.target.checked })}
                    className="h-3.5 w-3.5 accent-primary"
                  />
                  <span>Wajib</span>
                </label>
                <Input
                  value={item.example}
                  onChange={(e) => updateParam(item.id, { example: e.target.value })}
                  aria-label={`Contoh nilai ${item.name}`}
                  placeholder="Contoh nilai (opsional)"
                  className="h-8 min-w-0 flex-1 bg-background/60 px-2.5 text-xs"
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );

  const tabs: InspectorTab[] = [
    {
      id: 'workflow',
      label: 'Cara Kerja',
      icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'params',
      label: 'Input & Payload',
      icon: <Link2 className="h-3.5 w-3.5" aria-hidden="true" />,
      count: params.length,
    },
    {
      id: 'access',
      label: 'Akses & Syarat',
      icon: <Shield className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  const handleCopyEndpointPrompt = async () => {
    const text = generateBuildEndpointPrompt(project, node.id);
    if (!text) return;
    await window.vcmApi.copyText(text);
    showToast('Prompt Proses Server tersalin');
  };

  return (
    <InspectorLayout
      icon={<Server className="h-4 w-4" aria-hidden="true" />}
      iconBadgeClass="bg-violet-500/12 text-violet-600 dark:text-violet-400"
      typeLabel="Proses Server"
      title={node.data.name.trim() || 'Proses Tanpa Nama'}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as EndpointInspectorTabId)}
      syncStatus={node.data.syncStatus ?? 'pending'}
      onSyncStatusChange={(status) => setNodesSyncStatus([node.id], status)}
      scrollResetKey={node.id}
      primaryActionLabel="Salin Prompt AI"
      onPrimaryAction={() => void handleCopyEndpointPrompt()}
      deleteLabel="Hapus proses ini"
      deleteConfirmTitle={`Hapus Proses "${node.data.name.trim() || 'Tanpa Nama'}"?`}
      deleteConfirmDescription="Proses server ini beserta garis penghubungnya akan dihapus dari kanvas."
      onDelete={() => void deleteNode(node.id)}
    >
      {activeTab === 'workflow' && (
        <>
          <InspectorCard>
            <div>
              <Label htmlFor="endpoint-name" className="mb-1.5">
                Nama Proses
              </Label>
              <Input
                id="endpoint-name"
                value={node.data.name}
                onChange={(e) => updateEndpointData(node.id, { name: e.target.value })}
                placeholder="Mis. Simpan Pesanan, Ambil Daftar Barang"
              />
            </div>

            <div>
              <Label htmlFor="endpoint-parent-select" className="mb-1.5">
                Proses induk (opsional)
              </Label>
              <Select
                id="endpoint-parent-select"
                value={node.data.parentEndpointId ?? ''}
                onChange={(e) =>
                  updateEndpointData(node.id, {
                    parentEndpointId: e.target.value || null,
                  })
                }
              >
                <option value="">Tidak ada (berdiri sendiri)</option>
                {candidateParentEndpoints.map((ep) => (
                  <option key={ep.id} value={ep.id}>
                    {ep.data.name} ({epRouteMap.get(ep.id)?.fullPath ?? '/api'})
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 rounded-lg bg-secondary/65 px-3 py-2">
                <div className="min-w-0 flex items-center gap-1.5 text-xs">
                  <span className="shrink-0 text-muted-foreground">Alamat API:</span>
                  <code className="truncate font-mono text-xs font-semibold text-foreground">
                    {fullPath}
                  </code>
                </div>
                <button
                  type="button"
                  aria-expanded={isRouteEditorOpen}
                  onClick={() => setShowCustomRoute((v) => !v)}
                  className="shrink-0 cursor-pointer rounded-sm text-xs font-medium text-violet-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-violet-300"
                >
                  {isRouteEditorOpen ? 'Tutup' : 'Ubah'}
                </button>
              </div>

              {epRoute?.parentEndpointName && (
                <p className="text-xs text-muted-foreground">
                  Sub-proses dari{' '}
                  <span className="font-medium text-foreground">
                    {epRoute.parentEndpointName}
                  </span>.
                </p>
              )}

              {conflictingNames.length > 0 && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <span>
                    Alamat <code className="font-mono font-medium">{fullPath}</code> bentrok
                    dengan proses: {conflictingNames.join(', ')} (jenis aksi sama). Ganti salah
                    satunya supaya tidak tabrakan.
                  </span>
                </p>
              )}

              {isRouteEditorOpen && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="endpoint-route-input" className="text-xs">
                      Alamat API kustom
                    </Label>
                    {hasCustomRoute && (
                      <button
                        type="button"
                        onClick={() => updateEndpointData(node.id, { routePath: '' })}
                        className="cursor-pointer rounded-sm text-xs font-medium text-violet-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-violet-300"
                      >
                        Ikuti nama
                      </button>
                    )}
                  </div>
                  <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-background/60 transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
                    <span
                      aria-hidden="true"
                      className="max-w-[160px] shrink-0 select-none truncate border-r border-border bg-secondary/60 px-2.5 py-2 font-mono text-xs text-muted-foreground"
                      title={routePrefixDisplay}
                    >
                      {routePrefixDisplay}
                    </span>
                    <input
                      id="endpoint-route-input"
                      type="text"
                      value={node.data.routePath ?? ''}
                      onChange={(e) =>
                        updateEndpointData(node.id, { routePath: e.target.value })
                      }
                      onBlur={(e) => {
                        const normalized = normalizePageRoutePath(e.target.value);
                        if (normalized !== (node.data.routePath ?? '')) {
                          updateEndpointData(node.id, { routePath: normalized });
                        }
                      }}
                      placeholder={autoSegment}
                      className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                    />
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Isi <code className="font-mono">/</code> untuk memakai path induk, atau{' '}
                    <code className="font-mono">:id</code> untuk detail data (mis.{' '}
                    <code className="font-mono">:id</code>).
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <Label>Jenis Aksi</Label>
              <div className="grid grid-cols-4 gap-1.5">
                {CRUD_OPTIONS.map((opt) => {
                  const active = node.data.crud.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleCrud(opt.value)}
                      className={cn(
                        'flex cursor-pointer flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        active
                          ? 'border-foreground/70 bg-secondary text-foreground'
                          : 'border-border bg-background/50 text-muted-foreground hover:border-ring hover:text-foreground',
                      )}
                    >
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
                        {active && (
                          <span
                            aria-hidden="true"
                            className={cn('h-1.5 w-1.5 shrink-0 rounded-full', opt.dotClass)}
                          />
                        )}
                        <span>{opt.label}</span>
                      </span>
                      <span className="text-[11px] text-muted-foreground">{opt.techLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {hasReadCrud && (
              <div className="space-y-3 border-t border-border/70 pt-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <Label
                      htmlFor="endpoint-pagination-switch"
                      className="cursor-pointer text-[13px] font-medium text-foreground"
                    >
                      Aktifkan Pagination (Strict)
                    </Label>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Membatasi jumlah data per permintaan dengan validasi ketat Zod agar server
                      aman dari beban berlebih.
                    </p>
                  </div>
                  <Switch
                    id="endpoint-pagination-switch"
                    checked={Boolean(activePagination)}
                    onCheckedChange={(checked) =>
                      updateEndpointData(node.id, {
                        pagination: checked
                          ? createDefaultEndpointPagination('offset')
                          : undefined,
                      })
                    }
                  />
                </div>

                {activePagination && (
                  <div className="space-y-2.5">
                    <div>
                      <Label htmlFor="endpoint-pagination-style" className="mb-1 text-xs">
                        Mode Pagination
                      </Label>
                      <Select
                        id="endpoint-pagination-style"
                        value={activePagination.style}
                        onChange={(e) =>
                          updatePagination({
                            style: e.target.value as EndpointPaginationStyle,
                          })
                        }
                        className="h-9 bg-background/60 px-2.5 text-sm"
                      >
                        <option value="offset">Halaman (Offset: ?page & ?limit)</option>
                        <option value="cursor">Cursor (Infinite Scroll: ?cursor & ?limit)</option>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <Label htmlFor="endpoint-pagination-default" className="mb-1 text-xs">
                          Data per halaman (Default)
                        </Label>
                        <Input
                          id="endpoint-pagination-default"
                          type="number"
                          min={1}
                          max={activePagination.maxLimit}
                          value={activePagination.defaultLimit}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val) && val >= 1) {
                              updatePagination({ defaultLimit: val });
                            }
                          }}
                          className="h-9 bg-background/60 px-2.5 font-mono text-sm"
                        />
                      </div>
                      <div>
                        <Label htmlFor="endpoint-pagination-max" className="mb-1 text-xs">
                          Batas maksimal (Max Limit)
                        </Label>
                        <Input
                          id="endpoint-pagination-max"
                          type="number"
                          min={1}
                          max={MAX_PAGINATION_HARD_CAP}
                          value={activePagination.maxLimit}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val) && val >= 1) {
                              updatePagination({ maxLimit: val });
                            }
                          }}
                          className="h-9 bg-background/60 px-2.5 font-mono text-sm"
                        />
                      </div>
                    </div>

                    <p className="rounded-lg bg-secondary/65 px-2.5 py-2 text-xs leading-relaxed text-muted-foreground">
                      {activePagination.style === 'offset'
                        ? `Query: ?page (>= 1) & ?limit (1-${activePagination.maxLimit}, default ${activePagination.defaultLimit}). Nilai melebihi batas ditolak 400.`
                        : `Query: ?cursor & ?limit (1-${activePagination.maxLimit}, default ${activePagination.defaultLimit}). Nilai melebihi batas ditolak 400.`}
                    </p>
                  </div>
                )}
              </div>
            )}
          </InspectorCard>

          <InspectorCard>
            <div>
              <Label htmlFor="endpoint-desc">Langkah Kerja</Label>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Ceritakan alur kerjanya dengan bahasa biasa.
              </p>
            </div>
            <ParamTokenTextarea
              ref={descRef}
              id="endpoint-desc"
              value={node.data.description}
              onChange={(next) => updateEndpointData(node.id, { description: next })}
              params={params}
              placeholder="Mis. Verifikasi {nik} dan {password} di body JSON, atau cari data memakai ?cari..."
            />

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {params.length === 0 ? (
                <>
                  <span className="text-xs text-muted-foreground">
                    Perlu field Body JSON, ID, atau filter?
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={goToParamsTab}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Atur Input & Payload</span>
                  </Button>
                </>
              ) : (
                <>
                  <span className="text-xs text-muted-foreground">Sisipkan:</span>
                  {params.map((item) => {
                    const isBody = item.in === 'body';
                    const isPath = item.in === 'path';
                    const token = formatParamToken(item.in, item.name);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => insertParamTokenIntoDesc(item.in, item.name)}
                        title={`Sisipkan ${token} ke Langkah Kerja`}
                        className={cn(
                          'inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 font-mono text-xs font-medium transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/10',
                          isBody
                            ? 'border-emerald-300/80 bg-emerald-500/8 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-200'
                            : isPath
                              ? 'border-sky-300/80 bg-sky-500/8 text-sky-900 dark:border-sky-700 dark:bg-sky-500/15 dark:text-sky-200'
                              : 'border-dashed border-violet-300/80 bg-violet-500/8 text-violet-900 dark:border-violet-700 dark:bg-violet-500/15 dark:text-violet-200',
                        )}
                      >
                        <span className="font-sans text-[10px] font-semibold uppercase tracking-wide opacity-75">
                          {isBody ? 'Body' : isPath ? 'ID' : 'Query'}
                        </span>
                        <span>{token}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={goToParamsTab}
                    className="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Ubah
                  </button>
                </>
              )}
            </div>
          </InspectorCard>
        </>
      )}

      {activeTab === 'params' && (
        <>
          {unsafeUrlParams.length > 0 && (
            <div
              role="alert"
              className="space-y-2 rounded-xl border border-red-500/45 bg-red-500/10 p-3 text-xs leading-relaxed text-red-950 dark:text-red-100"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    Data sensitif atau payload tulis terdeteksi di URL
                  </p>
                  <p className="mt-0.5 opacity-90">
                    Input{' '}
                    <span className="font-mono font-semibold">
                      {unsafeUrlParams.map((p) => formatParamToken(p.in, p.name)).join(', ')}
                    </span>{' '}
                    bisa bocor ke riwayat browser dan log server jika dikirim lewat alamat URL.
                    Kirim lewat <strong>Body (JSON)</strong>.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="xs"
                variant="secondary"
                onClick={moveUnsafeParamsToBody}
                className="border-red-500/40 bg-background text-red-700 hover:bg-red-500/10 dark:text-red-300"
              >
                Pindah ke Body (JSON)
              </Button>
            </div>
          )}

          <InspectorCard>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Gunakan <strong>Body (JSON)</strong> untuk login, daftar akun, data pribadi/sensitif
              (<code className="font-mono">username</code>, <code className="font-mono">password</code>,{' '}
              <code className="font-mono">email</code>, <code className="font-mono">no_hp</code>,{' '}
              <code className="font-mono">nik</code>/<code className="font-mono">ktp</code>,{' '}
              <code className="font-mono">alamat</code>, <code className="font-mono">tanggal_lahir</code>,{' '}
              <code className="font-mono">token</code>, <code className="font-mono">otp</code>,{' '}
              <code className="font-mono">rekening</code>), dan semua aksi simpan. Gunakan{' '}
              <strong>Path</strong> hanya untuk ID data (<code className="font-mono">/produk/42</code>)
              dan <strong>Query</strong> hanya untuk filter/pencarian/pagination non-sensitif (
              <code className="font-mono">?cari=kopi</code>).
            </p>

            <form onSubmit={handleAddParamSubmit} className="space-y-2">
              <div
                role="group"
                aria-label="Jenis input baru"
                className="grid grid-cols-3 gap-0.5 rounded-[9px] bg-muted p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={newParamIn === 'body'}
                  onClick={() => setNewParamIn('body')}
                  className={cn(
                    'cursor-pointer rounded-[7px] px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    newParamIn === 'body'
                      ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.10)] dark:bg-[#3a3a3c]'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Body ({'{JSON}'})
                </button>
                <button
                  type="button"
                  aria-pressed={newParamIn === 'path'}
                  onClick={() => setNewParamIn('path')}
                  className={cn(
                    'cursor-pointer rounded-[7px] px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    newParamIn === 'path'
                      ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.10)] dark:bg-[#3a3a3c]'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Path (:id)
                </button>
                <button
                  type="button"
                  aria-pressed={newParamIn === 'query'}
                  onClick={() => setNewParamIn('query')}
                  className={cn(
                    'cursor-pointer rounded-[7px] px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    newParamIn === 'query'
                      ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.10)] dark:bg-[#3a3a3c]'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Query (?cari)
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <Input
                  ref={newParamInputRef}
                  value={newParamName}
                  onChange={(e) => setNewParamName(e.target.value)}
                  aria-label="Nama input baru"
                  placeholder={
                    newParamIn === 'body'
                      ? 'mis. nik, password, nama'
                      : newParamIn === 'path'
                        ? 'mis. id'
                        : 'mis. cari'
                  }
                  className="h-9 min-w-0 flex-1 bg-background/60 px-2.5 font-mono text-xs"
                />

                <Button type="submit" size="sm" variant="secondary" className="h-9 shrink-0 px-2.5">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tambah</span>
                </Button>
              </div>
            </form>
          </InspectorCard>

          <InspectorCard>
            {params.length === 0 ? (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Belum ada input. Tambah di atas atau pilih contoh umum:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PARAM_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        addParam({
                          name: preset.name,
                          in: preset.in,
                          type: preset.type,
                          required: preset.required,
                          example: preset.example,
                        })
                      }
                      className="cursor-pointer rounded-md border border-border bg-secondary/45 px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-ring hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {bodyParams.length > 0 &&
                  renderParamList(
                    'Body JSON (Payload Aman)',
                    'Dikirim di dalam request body application/json, bukan di URL.',
                    bodyParams,
                  )}
                {pathParams.length > 0 &&
                  renderParamList(
                    'ID di Alamat Web (Path)',
                    'Selalu wajib diisi, misalnya /produk/42.',
                    pathParams,
                  )}
                {queryParams.length > 0 &&
                  renderParamList(
                    'Filter & Pencarian (Query)',
                    'Hanya untuk data non-sensitif pada aksi Read (cari, filter, urutan, halaman).',
                    queryParams,
                  )}
                <p className="text-xs text-muted-foreground">
                  Input yang dibuat di sini bisa langsung disisipkan di tab Cara Kerja.
                </p>
              </div>
            )}
          </InspectorCard>
        </>
      )}

      {activeTab === 'access' && (
        <>
          <InspectorCard>
            <div>
              <Label htmlFor="endpoint-context" className="mb-1.5">
                Masuk ke grup server
              </Label>
              <Select
                id="endpoint-context"
                value={node.data.boundedContextId ?? ''}
                onChange={(e) =>
                  updateEndpointData(node.id, {
                    boundedContextId: e.target.value || null,
                  })
                }
              >
                <option value="">Berdiri sendiri</option>
                {contexts.map((ctx) => (
                  <option key={ctx.id} value={ctx.id}>
                    {ctx.data.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-2.5 border-t border-border/70 pt-4">
              <AccessControlEditor
                label="Siapa yang boleh memakai proses ini?"
                value={node.data.access}
                roles={project.prd.roles}
                onChange={(access) => updateEndpointData(node.id, { access })}
              />
              {descendantEndpointCount > 0 && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Perubahan akses otomatis diterapkan ke {descendantEndpointCount} sub-proses di
                  bawahnya.
                </p>
              )}
              {isManualAccessOverride && accessSource && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-secondary/45 px-3 py-2 text-xs">
                  <span className="min-w-0 truncate text-muted-foreground">
                    Diatur manual (berbeda dari {accessSource.label})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateEndpointData(node.id, {
                        access: cloneAccessControl(accessSource.access),
                      })
                    }
                    className="shrink-0 cursor-pointer rounded-sm font-medium text-violet-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-violet-300"
                  >
                    Ikuti induk
                  </button>
                </div>
              )}
            </div>
          </InspectorCard>

          <InspectorCard>
            <div>
              <Label htmlFor="endpoint-validation" className="mb-1.5">
                Syarat sebelum diproses
              </Label>
              <Textarea
                id="endpoint-validation"
                rows={3}
                value={node.data.validationRules}
                onChange={(e) => updateEndpointData(node.id, { validationRules: e.target.value })}
                placeholder="Mis. Stok barang harus cukup, jumlah minimal 1"
                className="min-h-[76px]"
              />
            </div>

            <div>
              <Label htmlFor="endpoint-expected" className="mb-1.5">
                Hasil setelah selesai
              </Label>
              <Textarea
                id="endpoint-expected"
                rows={3}
                value={node.data.expectedResult}
                onChange={(e) => updateEndpointData(node.id, { expectedResult: e.target.value })}
                placeholder="Mis. Nota muncul dan stok barang otomatis berkurang"
                className="min-h-[76px]"
              />
            </div>

            <p className="flex items-start gap-2 border-t border-border/70 pt-3 text-xs leading-relaxed text-muted-foreground">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>
                Perintah AI untuk proses ini otomatis menyertakan pemeriksaan keamanan dasar (OWASP).
              </span>
            </p>
          </InspectorCard>
        </>
      )}
    </InspectorLayout>
  );
}
